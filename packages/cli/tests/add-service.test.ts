import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs-extra';
import { promises as nativeFs } from 'node:fs';
import os from 'os';
import path from 'path';
import ts from 'typescript';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { MemoryFileSystemAdapter } from 'brutx-shared-vue/fs';
import { CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../src/lib/constants.js';
import type { BrutalistConfig, RegistryItem } from '../src/lib/types.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import { FileTransaction } from '../src/lib/file-transaction.js';
import { ProjectContext, writeComponentFiles } from '../src/api.js';
import { ComponentMutationEngine } from '../src/lib/services/component-mutation-engine.js';
import { diagnose } from '../src/lib/services/diagnostic-service.js';
import { initializeProjectFiles } from '../src/lib/services/init-service.js';
import { getBaselineRelativePath, readManifest, updateInstalledComponents } from '../src/lib/manifest.js';
import {
    ensureUtilsFile,
    resolveComponents,
} from '../src/lib/services/add-service.js';

const config: BrutalistConfig = {
    $schema: SCHEMA_URL,
    $version: CURRENT_CONFIG_VERSION,
    style: 'brutalism',
    tailwind: {
        config: '',
        css: 'src/index.css',
    },
    aliases: {
        components: '@/widgets',
        utils: '@/shared/cn',
        composables: '@/hooks',
    },
};

const badgeFiles = [
    {
        path: 'components/ui/badge/Badge.vue',
        content: "import { cn } from '@/lib/utils'\n",
        type: 'registry:ui',
    },
];

const badgeItem = {
    name: 'badge',
    type: 'registry:ui',
    title: 'Badge',
    description: 'Badge component',
    dependencies: [],
    registryDependencies: [],
    examples: [],
    tailwind: {},
    cssVars: {},
    files: badgeFiles,
    integrity: computeRegistryIntegrity(badgeFiles),
} as RegistryItem;

async function createTmpProject(): Promise<string> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-add-service-'));
    await fs.ensureDir(path.join(tmpDir, 'src'));
    await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
        compilerOptions: {
            baseUrl: '.',
            paths: { '@/*': ['./src/*'] },
        },
    });
    return tmpDir;
}

describe('add service', () => {
    let tmpDir: string;
    let context: ProjectContext;

    beforeEach(async () => {
        tmpDir = await createTmpProject();
        context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: config });
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await fs.remove(tmpDir);
    });

    it.each(['direct', 'plan'] as const)('rejects different contents delivered to hard-linked component files through %s', async operation => {
        const item = {
            ...badgeItem,
            files: [
                ...badgeItem.files,
                { ...badgeItem.files[0]!, path: 'components/ui/badge/Other.vue', content: 'export const other = 1;' },
            ],
        };
        const [first, second] = await Promise.all(item.files.map(file => context.resolveTargetPath(file.path)));
        await fs.outputFile(first, 'original');
        await fs.link(first, second);
        if (operation === 'direct') {
            const attempt = writeComponentFiles(context, [item], { overwrite: true });
            try {
                await expect(attempt).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
            } finally {
                const result = await attempt.catch(() => undefined);
                await result?.rollback();
            }
        } else {
            const source = 'https://registry.example.com';
            vi.spyOn(context.registry, 'resolve').mockResolvedValue({
                items: [item], registryDependencies: [], npmDependencies: [], missingComponents: [],
                hitSources: new Map([[item.name, source]]),
                itemSnapshots: new Map([[item.name, { source, item }]]),
            });
            const engine = new ComponentMutationEngine(context);
            await expect(engine.planInstall({ components: [item.name], overwrite: true })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        }
        expect(await fs.readFile(first, 'utf8')).toBe('original');
        expect(await fs.readFile(second, 'utf8')).toBe('original');
        expect(await context.createTransaction().hasProjectWriteLock()).toBe(false);
    });

    it('rechecks the directory of a new merge target after obtaining the project lock', async () => {
        const file = await context.resolveTargetPath(badgeItem.files[0]!.path);
        const link = path.dirname(file);
        const first = path.join(tmpDir, 'first');
        const second = path.join(tmpDir, 'second');
        await Promise.all([fs.ensureDir(path.dirname(link)), fs.ensureDir(first), fs.ensureDir(second)]);
        await fs.symlink(first, link, 'junction');
        const transaction = context.createTransaction();
        const lock = transaction.lockProjectWrites.bind(transaction);
        vi.spyOn(transaction, 'lockProjectWrites').mockImplementationOnce(async () => {
            await fs.unlink(link);
            await fs.symlink(second, link, 'junction');
            await lock();
        });

        try {
            await expect(writeComponentFiles(context, [badgeItem], { transaction, merge: true })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
            expect(await fs.readdir(first)).toEqual([]);
            expect(await fs.readdir(second)).toEqual([]);
        } finally {
            await transaction.rollback();
        }
    });

    it('creates the utility helper at the configured alias', async () => {
        const result = await ensureUtilsFile(tmpDir, config);

        expect(result).toEqual({
            path: path.join(tmpDir, 'src', 'shared', 'cn.ts'),
            created: true,
        });
        expect(await fs.readFile(result.path, 'utf-8')).toContain('export function cn');
    });

    it.each([
        { project: 'js', alias: '@/shared/cn', filename: 'cn.js', importFile: 'cn.js' },
        { project: 'js', alias: '@/shared/cn.js', filename: 'cn.js', importFile: 'cn.js' },
        { project: 'js', alias: '@/shared/cn.mjs', filename: 'cn.mjs', importFile: 'cn.mjs' },
        { project: 'js', alias: '@/shared/cn.cjs', filename: 'cn.cjs', importFile: 'cn.cjs' },
        { project: 'js', alias: '@/shared/cn.mts', filename: 'cn.mts', importFile: 'cn.mjs' },
        { project: 'ts', alias: '@/shared/cn', filename: 'cn.ts', importFile: 'cn.js' },
    ])('resolves imports of $alias in a $project project through install and update', async ({ project, alias, filename, importFile }) => {
        const aliases = { ...config.aliases, utils: alias };
        if (project === 'js') await fs.rename(path.join(tmpDir, 'tsconfig.json'), path.join(tmpDir, 'jsconfig.json'));
        await fs.writeJson(path.join(tmpDir, 'package.json'), { type: 'module' });
        const initialized = await initializeProjectFiles({
            cwd: tmpDir,
            projectType: 'vite-vue-src',
            settings: { aliases, tailwind: config.tailwind },
        });
        const context = await ProjectContext.load(tmpDir);
        const files = [{
            path: 'components/ui/badge/index.ts',
            content: [
                "export { cn } from '@/lib/utils.js';",
                "export { cn as relativeCn } from '../../../lib/utils.js';",
            ].join('\n'),
            type: 'registry:ui' as const,
        }];
        const item = { ...badgeItem, dependencies: [], files, integrity: computeRegistryIntegrity(files) };
        const source = 'https://registry.example.com';
        const registryResolution = vi.spyOn(context.registry, 'resolve').mockResolvedValue({
            items: [item], npmDependencies: [], registryDependencies: [], missingComponents: [],
            hitSources: new Map([[item.name, source]]), itemSnapshots: new Map([[item.name, { item, source }]]),
        });
        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: [item.name] });
        await engine.execute(plan, { skipDependencies: true });

        const utilityPath = path.join(tmpDir, 'src/shared', filename);
        expect(initialized.utilsPath).toBe(utilityPath);
        expect(plan.ensureUtils).toBe(false);
        const importer = path.join(tmpDir, 'src/widgets/ui/badge/index.ts');
        const installedContents = await fs.readFile(importer, 'utf8');
        const expectedSpecifiers = [`@/shared/${importFile}`, `../../../shared/${importFile}`];
        const importSpecifiers = (contents: string) => [...contents.matchAll(/from '([^']+)'/g)].map(match => match[1]);
        expect(importSpecifiers(installedContents)).toEqual(expectedSpecifiers);

        const updatedFiles = [{ ...files[0], content: `${files[0].content}\nexport const badgeUpdated = true;\n` }];
        const updatedItem = { ...item, files: updatedFiles, integrity: computeRegistryIntegrity(updatedFiles) };
        vi.spyOn(context.registry, 'fetchItemWithMeta').mockResolvedValue({ item: updatedItem, source });
        registryResolution.mockResolvedValue({
            items: [updatedItem], npmDependencies: [], registryDependencies: [], missingComponents: [],
            hitSources: new Map([[item.name, source]]), itemSnapshots: new Map([[item.name, { item: updatedItem, source }]]),
        });
        const update = await engine.planUpdate({ components: [item.name], overwrite: true });
        await engine.execute(update, { skipDependencies: true });
        expect(await context.resolveProjectUtilityFile()).toEqual({ path: utilityPath, exists: true });
        const diagnostic = await diagnose({ context, ruleIds: ['structure.utils-file', 'structure.utils-cn'] });
        expect(diagnostic.checks.map(check => check.status)).toEqual(['pass', 'pass']);
        expect(await fs.readdir(path.dirname(utilityPath))).toEqual([filename]);
        const contents = await fs.readFile(importer, 'utf8');
        expect(contents).toContain('export const badgeUpdated = true;');
        expect(importSpecifiers(contents)).toEqual(expectedSpecifiers);
        for (const specifier of expectedSpecifiers) {
            const resolved = ts.resolveModuleName(specifier, importer, {
                allowJs: true,
                baseUrl: tmpDir,
                paths: { '@/*': ['./src/*'] },
                module: ts.ModuleKind.NodeNext,
                moduleResolution: ts.ModuleResolutionKind.NodeNext,
            }, ts.sys, undefined, undefined, ts.ModuleKind.ESNext).resolvedModule;
            expect(resolved?.resolvedFileName).toBe(utilityPath);
        }
    });

    it('creates a shared JavaScript utility through the public helper', async () => {
        await fs.rename(path.join(tmpDir, 'tsconfig.json'), path.join(tmpDir, 'jsconfig.json'));
        await fs.writeJson(path.join(tmpDir, 'package.json'), { type: 'commonjs' });
        const result = await ensureUtilsFile(tmpDir, { ...config, sharedBase: '@/foundation' });

        expect(result).toEqual({ path: path.join(tmpDir, 'src/foundation/utils.js'), created: true });
        const contents = await fs.readFile(result.path, 'utf8');
        expect(contents).toContain('module.exports.cn = cn;');
        expect(contents).toContain('module.exports.FOCUS_RING_CLASSES = FOCUS_RING_CLASSES;');
    });

    it('adopts a utility created after the context first resolves its path', async () => {
        const javaScriptUtility = path.join(tmpDir, 'src/shared/cn.js');
        expect(await context.resolveUtilsFilePath()).toBe(path.join(tmpDir, 'src/shared/cn.ts'));
        await fs.outputFile(javaScriptUtility, 'export const cn = () => "existing";\n');

        expect(await ensureUtilsFile(context)).toEqual({ path: javaScriptUtility, created: false });
        expect(await fs.readdir(path.dirname(javaScriptUtility))).toEqual(['cn.js']);
    });

    it('resolves components and deduplicates npm dependencies', async () => {
        const cardFiles = [{
            path: 'components/ui/card/Card.vue',
            content: '<template><div /></template>',
            type: 'registry:ui',
        }];
        const cardItem = {
            ...badgeItem,
            name: 'card',
            files: cardFiles,
            integrity: computeRegistryIntegrity(cardFiles),
            dependencies: ['clsx', 'reka-ui'],
        } as RegistryItem;

        const client = new RegistryClient({
            sources: ['https://registry.example.com'],
            httpFetcher: async (url: string) => {
                if (url.endsWith('badge.json')) {
                    return new Response(JSON.stringify({ ...badgeItem, dependencies: ['clsx'] }), { status: 200 });
                }
                if (url.endsWith('card.json')) {
                    return new Response(JSON.stringify(cardItem), { status: 200 });
                }
                return new Response('Not Found', { status: 404 });
            },
        });

        const result = await resolveComponents(['badge', 'card'], undefined, true, undefined, client);

        expect(result.items.map(i => i.name)).toEqual(['badge', 'card']);
        expect(result.dependencies).toEqual(['clsx', 'reka-ui']);
        expect(result.registrySources['badge']).toBe('https://registry.example.com');
        expect(result.registrySources['card']).toBe('https://registry.example.com');
    });

    it('resolves registry component paths through configured aliases', async () => {
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: config });
        const resolved = await context.resolveTargetPath('components/ui/badge/Badge.vue');

        expect(resolved).toBe(path.join(tmpDir, 'src', 'widgets', 'ui', 'badge', 'Badge.vue'));
    });

    it('classifies unsafe resolved component paths', async () => {
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: config });
        await expect(context.resolveTargetPath('../outside.ts'))
            .rejects
            .toMatchObject({
                code: 'PATH_UNSAFE',
                exitCode: 2,
            });
    });

    it('writes component files and rewrites internal aliases', async () => {
        const onProgress = vi.fn();

        const result = await writeComponentFiles(context, [badgeItem], {
            callbacks: { onProgress },
        });
        await result.transaction?.commit();

        const targetPath = path.join(tmpDir, 'src', 'widgets', 'ui', 'badge', 'Badge.vue');
        expect(result.added).toEqual(['badge']);
        expect(result.filesWritten).toEqual([targetPath]);
        expect(result.filesByComponent.badge).toEqual([targetPath]);
        expect(await fs.readFile(targetPath, 'utf-8')).toContain("from '@/shared/cn'");
        expect(onProgress).toHaveBeenCalledWith({ item: badgeItem, index: 0, total: 1 });
    });

    it('skips existing files without overwrite', async () => {
        const targetPath = path.join(tmpDir, 'src', 'widgets', 'ui', 'badge', 'Badge.vue');
        await fs.ensureDir(path.dirname(targetPath));
        await fs.writeFile(targetPath, 'existing', 'utf-8');
        const onSkipFile = vi.fn();

        const result = await writeComponentFiles(context, [badgeItem], {
            callbacks: { onSkipFile },
        });
        await result.transaction?.commit();

        expect(result.added).toEqual([]);
        expect(result.skipped).toEqual(['badge']);
        expect(await fs.readFile(targetPath, 'utf-8')).toBe('existing');
        expect(onSkipFile).toHaveBeenCalledWith({ item: badgeItem, filePath: 'components/ui/badge/Badge.vue' });
    });

    it('reports dry-run writes without touching the filesystem', async () => {
        const onDryRunFile = vi.fn();

        const result = await writeComponentFiles(context, [badgeItem], {
            dryRun: true,
            callbacks: { onDryRunFile },
        });

        const targetPath = path.join(tmpDir, 'src', 'widgets', 'ui', 'badge', 'Badge.vue');
        expect(result.added).toEqual(['badge']);
        expect(result.filesWritten).toEqual([targetPath]);
        // dry-run 分支的返回结构与正常模式一致：filesByComponent 同样填充
        expect(result.filesByComponent.badge).toEqual([targetPath]);
        expect(await fs.pathExists(targetPath)).toBe(false);
        expect(await fs.pathExists(path.join(tmpDir, '.brutx-write.lock'))).toBe(false);
        expect(onDryRunFile).toHaveBeenCalledWith({ item: badgeItem, targetPath });
    });

    it('rolls back written files when a later write fails', async () => {
        const badgePath = path.join(tmpDir, 'src', 'widgets', 'ui', 'badge', 'Badge.vue');
        const helperPath = path.join(tmpDir, 'src', 'hooks', 'useBadge.ts');
        await fs.ensureDir(path.dirname(badgePath));
        await fs.writeFile(badgePath, 'existing badge', 'utf-8');

        const itemWithFailingHelper = {
            ...badgeItem,
            files: [
                ...badgeItem.files,
                {
                    path: 'composables/useBadge.ts',
                    content: 'export function useBadge() {}\n',
                    type: 'registry:component',
                },
            ],
        } as RegistryItem;

        const tx = new FileTransaction(undefined, tmpDir);
        const originalWriteFile = tx.writeFile.bind(tx);
        const writeFile = vi.spyOn(tx, 'writeFile').mockImplementation(async (file, content) => {
            if (file === helperPath && content === 'export function useBadge() {}\n') {
                throw new Error('simulated write failure');
            }
            return originalWriteFile(file, content);
        });

        await expect(writeComponentFiles(context, [itemWithFailingHelper], { overwrite: true, transaction: tx }))
            .rejects
            .toMatchObject({
                message: 'simulated write failure',
                rollbackCount: 1,
                rollbackFailures: 0,
            });

        expect(writeFile).toHaveBeenCalled();
        expect(await fs.readFile(badgePath, 'utf-8')).toBe('existing badge');
        expect(await fs.pathExists(helperPath)).toBe(false);
    });

    it('manually rolls back newly written files via rollback() after success', async () => {
        const result = await writeComponentFiles(context, [badgeItem]);

        const targetPath = path.join(tmpDir, 'src', 'widgets', 'ui', 'badge', 'Badge.vue');
        expect(await fs.pathExists(targetPath)).toBe(true);

        const { rollbackFailures } = await result.rollback();

        expect(rollbackFailures).toBe(0);
        expect(await fs.pathExists(targetPath)).toBe(false);
    });

    it('serializes writes from different adapters backed by the same storage', async () => {
        const storage = new MemoryFileSystemAdapter();
        const cwd = path.resolve('/virtual-brutx-project');
        await storage.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        const firstContext = await ProjectContext.load(cwd, { configOverride: config, fs: storage });
        const contention = Promise.withResolvers<void>();
        const contenderFs = new Proxy(storage, { get(target, key) {
            if (key === 'readFile') return async (...args: Parameters<typeof target.readFile>) => {
                const content = await target.readFile(...args);
                if (args[0].endsWith('.project')) contention.resolve();
                return content;
            };
            const value = Reflect.get(target, key);
            return typeof value === 'function' ? value.bind(target) : value;
        } });
        const secondContext = await ProjectContext.load(cwd, { configOverride: config, fs: contenderFs });
        const first = await writeComponentFiles(firstContext, [badgeItem]);
        const [targetPath] = first.filesWritten;
        const content = '<template>second write</template>';
        const updated = { ...badgeItem, files: [{ ...badgeItem.files[0], content }] };
        const pending = writeComponentFiles(secondContext, [updated], { overwrite: true });

        try {
            await Promise.race([
                contention.promise,
                pending.then(() => { throw new Error('the second write ran before the first transaction closed'); }),
            ]);
            expect(await storage.readFile(targetPath)).toContain('cn');
        } finally {
            await first.rollback();
            await (await pending).transaction?.commit();
        }

        expect(await storage.readFile(targetPath)).toBe(content);
    });

    it.each(['commit', 'rollback'] as const)('can %s the first component written to a new project', async (action) => {
        const cwd = path.join(tmpDir, 'new-project');
        const project = await ProjectContext.load(cwd, { configOverride: config });

        const written = await writeComponentFiles(project, [badgeItem]);
        expect(await fs.readFile(written.filesWritten[0], 'utf8')).toContain('cn');
        await written.transaction?.[action]();
        expect(await fs.pathExists(cwd)).toBe(action === 'commit');
    });

    it('creates the utility file after an overlapping component rollback', async () => {
        const storage = new MemoryFileSystemAdapter();
        const cwd = path.resolve('/virtual-brutx-project');
        await storage.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        const project = await ProjectContext.load(cwd, { fs: storage, configOverride: {
            ...config, aliases: { ...config.aliases, utils: '@/widgets/ui/badge/utils' },
        } });
        const first = await writeComponentFiles(project, [badgeItem]);
        const contention = Promise.withResolvers<void>();
        const readFile = storage.readFile.bind(storage);
        vi.spyOn(storage, 'readFile').mockImplementation(async (file, encoding) => {
            const content = await readFile(file, encoding);
            if (file.endsWith('.project')) contention.resolve();
            return content;
        });
        const pending = ensureUtilsFile(project);
        try {
            await Promise.race([contention.promise, pending.then(() => { throw new Error('the utility write ran before rollback'); })]);
        } finally {
            await first.rollback();
        }
        const helper = await pending;
        expect(helper.created).toBe(true);
        expect(await storage.readFile(helper.path)).toContain('export function cn');
    });

    it('waits before adopting a utility file written by an unfinished transaction', async () => {
        const storage = new MemoryFileSystemAdapter();
        const cwd = path.resolve('/virtual-brutx-project');
        await storage.writeJson(path.join(cwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        const project = await ProjectContext.load(cwd, { fs: storage, configOverride: config });
        const original = project.createTransaction();
        await ensureUtilsFile(project, undefined, undefined, original);
        const attempt = Promise.withResolvers<void>();
        const lock = project.createTransaction.bind(project);
        vi.spyOn(project, 'createTransaction').mockImplementation(() => {
            const transaction = lock();
            const prepare = transaction.prepareProjectWrites.bind(transaction);
            vi.spyOn(transaction, 'prepareProjectWrites').mockImplementation(() => {
                attempt.resolve();
                return prepare();
            });
            return transaction;
        });
        const pending = ensureUtilsFile(project);
        try {
            await Promise.race([attempt.promise, pending.then(() => { throw new Error('adopted an unfinished write'); })]);
        } finally {
            await original.rollback();
        }
        const result = await pending;
        expect(result.created).toBe(true);
        expect(await storage.readFile(result.path)).toContain('export function cn');
    });

    it('rejects a transaction scoped to another project', async () => {
        const cwd = path.join(tmpDir, 'child');
        await fs.ensureDir(cwd);
        const child = await ProjectContext.load(cwd, { configOverride: config });
        await expect(writeComponentFiles(child, [badgeItem], { transaction: context.createTransaction() }))
            .rejects.toThrow('Pass a transaction created by the project context');
        expect(await fs.readdir(cwd)).toEqual([]);
    });

    it('rejects an overlapping batch without aborting the original batch', async () => {
        const tx = context.createTransaction();
        const started = Promise.withResolvers<void>();
        const resume = Promise.withResolvers<void>();
        const write = tx.writeFile.bind(tx);
        vi.spyOn(tx, 'writeFile').mockImplementation(async (...args) => {
            started.resolve();
            await resume.promise;
            return await write(...args);
        });
        const first = writeComponentFiles(context, [badgeItem], { transaction: tx });
        await started.promise;
        try {
            await expect(writeComponentFiles(context, [badgeItem], { transaction: tx })).rejects.toThrow('Complete the current write batch');
            await expect(tx.rollback()).rejects.toThrow('Complete the current write batch');
        } finally {
            resume.resolve();
        }
        const result = await first;
        await tx.commit();
        expect(await fs.readFile(result.filesWritten[0], 'utf8')).toContain('cn');
    });

    it('rolls back when a write callback throws a non-coercible value', async () => {
        const thrown: object = Object.create(null);
        const target = await context.resolveTargetPath(badgeItem.files[0].path);
        await expect(writeComponentFiles(context, [badgeItem, badgeItem], {
            callbacks: { onProgress: ({ index }) => { if (index > 0) throw thrown; } },
        })).rejects.toMatchObject({ cause: thrown, rollbackFailures: 0 });
        expect(await fs.pathExists(target)).toBe(false);
        expect(await fs.pathExists(path.join(tmpDir, '.brutx-write.lock'))).toBe(false);
    });

    it('allows the caller to finish a failed automatic rollback before starting another write', async () => {
        const targetPath = await context.resolveTargetPath(badgeItem.files[0].path);
        await fs.outputFile(targetPath, 'original source');
        const realTarget = await fs.realpath(targetPath);
        const open = nativeFs.open.bind(nativeFs);
        const writeSpy = vi.spyOn(nativeFs, 'open').mockImplementation(async (...args) => {
            if (args[0] === realTarget && args[1] === 'r+') throw new Error('file is busy');
            return open(...args);
        });

        const originalError = Object.freeze(new Error('batch failed'));
        const failure = await writeComponentFiles(context, [badgeItem, badgeItem], {
            overwrite: true,
            callbacks: { onProgress: ({ index }) => { if (index > 0) throw originalError; } },
        }).catch(error => error);

        writeSpy.mockRestore();
        expect(failure).toMatchObject({ message: 'batch failed', cause: originalError, rollbackFailures: 1 });
        await expect(failure.transaction.rollback()).resolves.toEqual([]);
        expect(await fs.readFile(targetPath, 'utf8')).toBe('original source');
        expect(await fs.pathExists(path.join(tmpDir, '.brutx-write.lock'))).toBe(false);
    });

    it('coordinates overlapping component writes from nested projects', async () => {
        const app = path.join(tmpDir, 'packages', 'app');
        await fs.outputJson(path.join(app, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'] } } });
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./packages/app/src/*'] } } });
        const parent = await ProjectContext.loadUninitialized(tmpDir, { configOverride: config });
        const child = await ProjectContext.loadUninitialized(app, { configOverride: config });
        const target = await parent.resolveTargetPath(badgeFiles[0].path);
        expect(await child.resolveTargetPath(badgeFiles[0].path)).toBe(target);

        const pending = await writeComponentFiles(parent, [badgeItem], { overwrite: true });
        try {
            await expect(writeComponentFiles(child, [badgeItem], { overwrite: true })).rejects.toThrow(/within the scope/);
            expect(await fs.pathExists(target)).toBe(true);
        } finally {
            await expect(pending.rollback()).resolves.toEqual({ rollbackFailures: 0 });
        }
        const next = await writeComponentFiles(child, [badgeItem], { overwrite: true });
        await next.transaction?.commit();
        expect(await fs.pathExists(target)).toBe(true);
    });

    it('rollback() restores overwritten files and is a no-op for empty snapshots', async () => {
        // 覆盖已有文件：回滚应恢复原内容
        const targetPath = path.join(tmpDir, 'src', 'widgets', 'ui', 'badge', 'Badge.vue');
        await fs.ensureDir(path.dirname(targetPath));
        await fs.writeFile(targetPath, 'original content', 'utf-8');

        const result = await writeComponentFiles(context, [badgeItem], { overwrite: true });
        expect(await fs.readFile(targetPath, 'utf-8')).not.toBe('original content');

        const { rollbackFailures } = await result.rollback();
        expect(rollbackFailures).toBe(0);
        expect(await fs.readFile(targetPath, 'utf-8')).toBe('original content');

        // 空快照（全 skip，未写任何文件）：rollback 为安全 no-op
        const skipped = await writeComponentFiles(context, [badgeItem]);
        expect(skipped.added).toEqual([]);
        const noop = await skipped.rollback();
        expect(noop.rollbackFailures).toBe(0);
    });

    it('keeps conflict markers and their manifest records in the same write transaction', async () => {
        const registryPath = badgeItem.files[0].path;
        const filePath = await context.resolveTargetPath(registryPath);
        const relativePath = context.toRelativePosixPath(filePath);
        const baselinePath = getBaselineRelativePath(badgeItem.name, relativePath);
        const example = [
            '<!--',
            '<<<<<<< LOCAL',
            'Example local text',
            '=======',
            'Example upstream text',
            '>>>>>>> REMOTE',
            '-->',
        ].join('\n');
        const base = `<template><span>Base</span></template>\n\n${example}\n`;
        const local = base.replace('Base', 'Local');
        const upstream = base.replace('Base', 'Upstream');
        const baseFiles = [{ ...badgeItem.files[0], content: base }];
        const remoteFiles = [{ ...badgeItem.files[0], content: upstream }];
        const remote = { ...badgeItem, files: remoteFiles, integrity: computeRegistryIntegrity(remoteFiles) };
        const secondaryRegistryPath = 'components/ui/secondary-badge/Badge.vue';
        const secondaryPath = await context.resolveTargetPath(secondaryRegistryPath);
        const secondaryRelativePath = context.toRelativePosixPath(secondaryPath);
        const secondary = { ...remote, name: 'secondary-badge', files: [{ ...remoteFiles[0], path: secondaryRegistryPath }] };
        const secondaryBaselinePath = getBaselineRelativePath(secondary.name, secondaryRelativePath);
        const entries = await Promise.all([
            { item: remote, files: baseFiles, filePath, relativePath, baselinePath },
            {
                item: secondary,
                files: [{ ...baseFiles[0], path: secondaryRegistryPath }],
                filePath: secondaryPath,
                relativePath: secondaryRelativePath,
                baselinePath: secondaryBaselinePath,
            },
        ].map(async (entry) => {
            await fs.outputFile(entry.filePath, local);
            await fs.outputFile(path.join(tmpDir, entry.baselinePath), base);
            return {
                item: { ...entry.item, files: entry.files, integrity: computeRegistryIntegrity(entry.files) },
                registrySource: 'official',
                version: '0.11.4',
                files: [entry.filePath],
                baselines: { [entry.relativePath]: entry.baselinePath },
            };
        }));
        await updateInstalledComponents(tmpDir, entries, {}, context.fs);
        const manifestBefore = await readManifest(tmpDir, context.fs);
        const tty = Object.getOwnPropertyDescriptor(process.stdout, 'isTTY');
        Object.defineProperty(process.stdout, 'isTTY', { configurable: true, value: true });
        vi.stubEnv('CI', 'false');
        try {
            const dryRun = await writeComponentFiles(context, [remote], { merge: true, dryRun: true });
            expect(dryRun.filesWritten).toEqual([filePath]);
            expect(await fs.readFile(filePath, 'utf8')).toBe(local);
            expect(await readManifest(tmpDir, context.fs)).toEqual(manifestBefore);

            await expect(writeComponentFiles(context, [remote, secondary], {
                merge: true,
                callbacks: { onProgress: ({ index }) => { if (index > 0) throw new Error('batch failed'); } },
            })).rejects.toMatchObject({ message: 'batch failed', rollbackCount: 1, rollbackFailures: 0 });
            expect(await fs.readFile(filePath, 'utf8')).toBe(local);
            expect(await readManifest(tmpDir, context.fs)).toEqual(manifestBefore);

            const result = await writeComponentFiles(context, [remote, secondary, remote], { merge: true });
            const marked = await fs.readFile(filePath, 'utf8');
            expect(result.filesWritten).toEqual([filePath, secondaryPath]);
            expect(marked).toContain('<<<<<<< LOCAL');
            expect(await fs.readFile(secondaryPath, 'utf8')).toBe(marked);
            const manifestAfter = await readManifest(tmpDir, context.fs);
            expect(manifestAfter?.components.badge.mergeConflicts?.[relativePath]).toEqual({ kind: 'markers', upstream });
            expect(manifestAfter?.components[secondary.name].mergeConflicts?.[secondaryRelativePath]).toEqual({ kind: 'markers', upstream });
            await result.transaction?.commit();

            vi.stubEnv('CI', 'true');
            await expect(writeComponentFiles(context, [remote], { merge: true }))
                .rejects.toMatchObject({ code: 'MERGE_CONFLICT_CI_BLOCKED' });
            expect(await fs.readFile(filePath, 'utf8')).toBe(marked);
            expect((await readManifest(tmpDir, context.fs))?.components.badge.mergeConflicts?.[relativePath])
                .toEqual({ kind: 'markers', upstream });

            const incomplete = marked.replace('>>>>>>> REMOTE\n', '');
            await fs.writeFile(filePath, incomplete);
            await expect(writeComponentFiles(context, [remote], { merge: true }))
                .rejects.toMatchObject({ code: 'MERGE_CONFLICT_CI_BLOCKED' });
            expect(await fs.readFile(filePath, 'utf8')).toBe(incomplete);

            const resolved = upstream.replace('Upstream', 'Resolved');
            await fs.writeFile(filePath, resolved);
            const retry = await writeComponentFiles(context, [remote], { merge: true });
            await retry.transaction?.commit();
            expect(await fs.readFile(filePath, 'utf8')).toBe(resolved);
            const manifestAfterRetry = await readManifest(tmpDir, context.fs);
            expect(manifestAfterRetry?.components.badge.mergeConflicts).toBeUndefined();
            expect(manifestAfterRetry?.components[secondary.name].mergeConflicts?.[secondaryRelativePath])
                .toEqual({ kind: 'markers', upstream });
        } finally {
            vi.unstubAllEnvs();
            if (tty) Object.defineProperty(process.stdout, 'isTTY', tty);
            else Reflect.deleteProperty(process.stdout, 'isTTY');
        }
    });

    describe('sharedBase', () => {
        const sharedBaseConfig: BrutalistConfig = {
            ...config,
            sharedBase: '@/widgets/brutx/shared',
        };

        it('resolves composables to sharedBase/hooks/', async () => {
            const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: sharedBaseConfig });
            const resolved = await context.resolveTargetPath('composables/useLocale.ts');
            expect(resolved).toBe(path.join(tmpDir, 'src', 'widgets', 'brutx', 'shared', 'hooks', 'useLocale.ts'));
        });

        it('installs the shared utility entry and its sibling directory at distinct paths', async () => {
            const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: sharedBaseConfig });
            const shared = path.join(tmpDir, 'src', 'widgets', 'brutx', 'shared');
            expect(await context.resolveTargetPath('lib/utils.ts')).toBe(path.join(shared, 'utils.ts'));
            expect(await context.resolveTargetPath('lib/utils/utils.ts')).toBe(path.join(shared, 'lib', 'utils', 'utils.ts'));
        });

        it('resolves lib/{name} to sharedBase/lib/{name}', async () => {
            const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: sharedBaseConfig });
            const resolved = await context.resolveTargetPath('lib/env.ts');
            expect(resolved).toBe(path.join(tmpDir, 'src', 'widgets', 'brutx', 'shared', 'lib', 'env.ts'));
        });

        it('creates utils file at sharedBase path', async () => {
            const result = await ensureUtilsFile(tmpDir, sharedBaseConfig);
            expect(result.path).toBe(path.join(tmpDir, 'src', 'widgets', 'brutx', 'shared', 'utils.ts'));
            expect(result.created).toBe(true);
            expect(await fs.readFile(result.path, 'utf-8')).toContain('export function cn');
        });

        it('keeps locales at original path even with sharedBase', async () => {
            const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: sharedBaseConfig });
            const resolved = await context.resolveTargetPath('locales/zh-CN.ts');
            expect(resolved).toBe(path.join(tmpDir, 'src', 'locales', 'zh-CN.ts'));
        });

        it('keeps directives at original path even with sharedBase', async () => {
            const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: sharedBaseConfig });
            const resolved = await context.resolveTargetPath('directives/ripple.ts');
            expect(resolved).toBe(path.join(tmpDir, 'src', 'directives', 'ripple.ts'));
        });
    });
});
