import { CURRENT_CONFIG_VERSION } from '../src/lib/constants.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import type { BrutalistConfig, RegistryItem } from '../src/lib/types.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import { readManifest, updateInstalledComponents } from '../src/lib/manifest.js';
import {
    countComponentFiles,
    findFilesReferencedByInstalledComponents,
    prepareRemoveComponents,
    removeComponents,
} from '../src/lib/services/remove-service.js';
import { ProjectContext } from '../src/lib/project-context.js';
import type { FileTransaction } from '../src/lib/file-transaction.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import type { BufferEncoding } from '../src/lib/fs/file-system-adapter.js';

const defaultConfig: BrutalistConfig = {
    $schema: 'https://example.com/schema.json',
    $version: CURRENT_CONFIG_VERSION,
    style: 'brutalism',
    tailwind: { config: 'tailwind.config.js', css: 'src/index.css' },
    aliases: {
        components: '@/components',
        utils: '@/lib/utils',
        composables: '@/composables',
    },
};

function makeRegistryItem(name: string, registryDependencies: string[] = []): RegistryItem {
    return {
        name,
        type: 'registry:ui',
        title: name,
        description: `${name} component`,
        category: 'action',
        examples: [],
        dependencies: [],
        registryDependencies,
        files: [],
        tailwind: {},
        cssVars: {},
        integrity: `sha256-${name}`,
    };
}

async function createTmpProject(): Promise<string> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-remove-service-'));
    await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
        compilerOptions: {
            baseUrl: '.',
            paths: { '@/*': ['./src/*'] },
        },
    });
    return tmpDir;
}

async function writeComponent(
    cwd: string,
    componentName: string,
    files: Record<string, string>
): Promise<string[]> {
    const componentDir = path.join(cwd, 'src', 'components', componentName);
    await fs.ensureDir(componentDir);

    const writtenFiles: string[] = [];
    for (const [fileName, content] of Object.entries(files)) {
        const filePath = path.join(componentDir, fileName);
        await fs.writeFile(filePath, content, 'utf-8');
        writtenFiles.push(filePath);
    }

    return writtenFiles;
}

async function seedProject(cwd: string): Promise<{ buttonFiles: string[]; cardFiles: string[]; orphanFile: string }> {
    const buttonFiles = await writeComponent(cwd, 'button', {
        'Button.vue': "import { useButton } from '@/composables/useButton';\n<template><button /></template>",
        'button-variants.ts': 'export const buttonVariants = {};',
    });
    const cardFiles = await writeComponent(cwd, 'card', {
        'Card.vue': '<template><div /></template>',
    });
    const orphanFile = path.join(cwd, 'src', 'composables', 'useButton.ts');
    await fs.ensureDir(path.dirname(orphanFile));
    await fs.writeFile(orphanFile, 'export function useButton() {}', 'utf-8');

    await updateInstalledComponents(cwd, [
        {
            item: makeRegistryItem('button'),
            registrySource: 'https://example.test/registry',
            files: [...buttonFiles, orphanFile],
        },
        {
            item: makeRegistryItem('card', ['button']),
            registrySource: 'https://example.test/registry',
            files: cardFiles,
        },
    ]);

    return { buttonFiles, cardFiles, orphanFile };
}

function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
        resolve = done;
    });
    return { promise, resolve };
}

class DeferredRemovalFailureFileSystemAdapter extends MemoryFileSystemAdapter {
    readonly failure = new Error('injected removal failure');
    readonly failedRemovalStarted = deferred();
    readonly pendingRemovalStarted = deferred();
    readonly allowFailure = deferred();
    readonly allowPendingRemoval = deferred();
    pendingRemovalFinished = false;
    rollbackStartedWhilePending = false;
    private failedRemovalStartedOnce = false;
    private pendingRemovalStartedOnce = false;

    constructor(
        private readonly failedPath: string,
        private readonly pendingPath: string,
    ) {
        super();
    }

    override async remove(targetPath: string, options = {}): Promise<void> {
        const resolvedPath = path.resolve(targetPath);

        if (resolvedPath === this.failedPath && !this.failedRemovalStartedOnce) {
            this.failedRemovalStartedOnce = true;
            this.failedRemovalStarted.resolve();
            await this.allowFailure.promise;
            throw this.failure;
        }

        if (resolvedPath === this.pendingPath && !this.pendingRemovalStartedOnce) {
            this.pendingRemovalStartedOnce = true;
            this.pendingRemovalStarted.resolve();
            await this.allowPendingRemoval.promise;
            try {
                await super.remove(targetPath, options);
            } finally {
                this.pendingRemovalFinished = true;
            }
            return;
        }

        if (
            (resolvedPath === this.failedPath || resolvedPath === this.pendingPath) &&
            !this.pendingRemovalFinished
        ) {
            this.rollbackStartedWhilePending = true;
        }

        await super.remove(targetPath, options);
    }
}

class RollbackFailureFileSystemAdapter extends MemoryFileSystemAdapter {
    readonly failure = new Error('injected removal failure');
    private removalFailed = false;
    private rollbackFailed = false;

    constructor(private readonly failedPath: string) {
        super();
    }

    override async remove(targetPath: string, options = {}): Promise<void> {
        if (path.resolve(targetPath) === this.failedPath && !this.removalFailed) {
            this.removalFailed = true;
            throw this.failure;
        }

        await super.remove(targetPath, options);
    }

    override async readFile(filePath: string, encoding?: BufferEncoding): Promise<string> {
        if (this.removalFailed && !this.rollbackFailed && path.resolve(path.dirname(filePath)) === this.failedPath) {
            this.rollbackFailed = true;
            throw new Error('injected rollback failure');
        }
        return super.readFile(filePath, encoding);
    }
}

class ConcurrentSuccessfulRemovalFileSystemAdapter extends MemoryFileSystemAdapter {
    readonly allRemovalsStarted = deferred();
    readonly allowRemovals = deferred();
    private readonly startedPaths = new Set<string>();

    constructor(private readonly componentPaths: string[]) {
        super();
    }

    override async remove(targetPath: string, options = {}): Promise<void> {
        const resolvedPath = path.resolve(targetPath);
        if (this.componentPaths.includes(resolvedPath) && !this.startedPaths.has(resolvedPath)) {
            this.startedPaths.add(resolvedPath);
            if (this.startedPaths.size === this.componentPaths.length) {
                this.allRemovalsStarted.resolve();
            }
            await this.allowRemovals.promise;
        }

        await super.remove(targetPath, options);
    }
}

async function createMemoryProject(
    fsAdapter: MemoryFileSystemAdapter,
    componentNames: string[],
    orphanNames: string[] = [],
): Promise<{
    context: ProjectContext;
    cwd: string;
    componentFiles: Map<string, string>;
    orphanFiles: Map<string, string>;
}> {
    const cwd = path.join(os.tmpdir(), 'brutx-remove-service-memory');
    await fsAdapter.writeFile(path.join(cwd, 'tsconfig.json'), JSON.stringify({
        compilerOptions: {
            baseUrl: '.',
            paths: { '@/*': ['./src/*'] },
        },
    }));

    const componentFiles = new Map<string, string>();
    const manifestEntries = [];
    for (const componentName of componentNames) {
        const filePath = path.join(cwd, 'src', 'components', componentName, `${componentName}.vue`);
        await fsAdapter.writeFile(filePath, `<template>${componentName}</template>`);
        componentFiles.set(componentName, filePath);
        manifestEntries.push({
            item: makeRegistryItem(componentName),
            registrySource: 'https://example.test/registry',
            files: [filePath],
        });
    }

    await updateInstalledComponents(cwd, manifestEntries, {}, fsAdapter);

    const orphanFiles = new Map<string, string>();
    for (const orphanName of orphanNames) {
        const filePath = path.join(cwd, 'src', 'composables', `${orphanName}.ts`);
        await fsAdapter.writeFile(filePath, `export const ${orphanName} = true;`);
        orphanFiles.set(orphanName, filePath);
    }

    const context = await ProjectContext.loadUninitialized(cwd, {
        fs: fsAdapter,
        configOverride: defaultConfig,
    });
    return { context, cwd, componentFiles, orphanFiles };
}

async function waitForCurrentTurn(): Promise<void> {
    await new Promise<void>((resolve) => setImmediate(resolve));
}

describe('remove service', () => {
    let tmpDir: string;

    beforeEach(async () => {
        vi.clearAllMocks();
        tmpDir = await createTmpProject();
        vi.spyOn(RegistryClient.prototype, 'fetchItem').mockImplementation(async (name: string) => {
            if (name === 'card') return makeRegistryItem('card', ['button']);
            if (name === 'button') return makeRegistryItem('button');
            throw new Error(`Unknown component: ${name}`);
        });
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await fs.remove(tmpDir);
    });

    it('prepares installed, missing, dependent, and orphaned component state', async () => {
        const { orphanFile } = await seedProject(tmpDir);
        const manifest = await readManifest(tmpDir);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const removal = await prepareRemoveComponents(
            context,
            ['button', 'missing'],
            manifest
        );

        expect(removal.toRemove).toEqual(['button']);
        expect(removal.notFound).toEqual(['missing']);
        expect(removal.remaining).toEqual(['card']);
        expect(removal.dependents.get('button')).toEqual(['card']);
        expect(removal.orphanedFiles).toEqual([orphanFile]);
    });

    it('resolves references from planned file contents and unchanged installed files', async () => {
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
            compilerOptions: { paths: { '@/*': ['./src/*'], '@shared/*': ['./src/shared/*'] } },
        });
        const [oldImporter] = await writeComponent(tmpDir, 'card', {
            'index.ts': "import '@/shared/retired';",
        });
        const [unchangedImporter] = await writeComponent(tmpDir, 'button', {
            'keep.ts': "export * from '../../shared/unchanged';",
        });
        const newImporter = path.join(path.dirname(oldImporter), 'projected.ts');
        const candidates = ['retired', 'relative', 'alias', 'unchanged'].map(file => path.join(tmpDir, 'src/shared', `${file}.ts`));
        await Promise.all(candidates.map(file => fs.outputFile(file, 'export {};')));
        const registrySource = 'https://example.test/registry';
        await updateInstalledComponents(tmpDir, [
            { item: makeRegistryItem('card'), registrySource, files: [oldImporter] },
            { item: makeRegistryItem('button'), registrySource, files: [unchangedImporter] },
        ]);
        const manifest = (await readManifest(tmpDir))!;
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const referenced = await findFilesReferencedByInstalledComponents(context, manifest, candidates, new Set(['card']), new Map([
            [newImporter, { componentName: 'card', content: "export * from '../../shared/relative.js';\nimport '@shared/alias';" }],
        ]));

        expect(referenced).toEqual(new Set(candidates.slice(1)));
    });

    it('keeps shared files used by handwritten sources and removes unreferenced files', async () => {
        const { buttonFiles, cardFiles, orphanFile } = await seedProject(tmpDir);
        const directory = path.dirname(orphanFile);
        const candidates = ['hash', 'custom', 'relative', 'external', 'escape'].map(name => path.join(directory, `${name}.ts`));
        await Promise.all(candidates.map(file => fs.outputFile(file, 'export {};')));
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
            compilerOptions: { paths: {
                '@/*': ['./src/*'],
                '#/*': ['./missing/*', './src/*'],
                'project-hooks/*': ['./src/composables/*'],
                'composables/escape': ['../outside/escape'],
            } },
        });
        await fs.writeFile(path.join(tmpDir, 'src/main.ts'), [
            "import '#/composables/hash?raw';",
            "import './composables/relative.js';",
            "import 'composables/external';",
            "import 'composables/escape';",
        ].join('\n'));
        await fs.writeFile(cardFiles[0], '<script setup>\nimport "project-hooks/custom";\n</script>');
        await updateInstalledComponents(tmpDir, [{
            item: makeRegistryItem('button'), registrySource: 'https://example.test/registry', files: [...buttonFiles, orphanFile, ...candidates],
        }]);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const preview = await prepareRemoveComponents(context, ['button']);
        expect(new Set(preview.orphanedFiles)).toEqual(new Set([orphanFile, ...candidates.slice(3)]));
        expect(preview.dependents.get('button')).toEqual(['card']);

        const result = await removeComponents(context, preview.toRemove, preview.orphanedFiles, {
            confirmation: preview.confirmation, removeOrphaned: true,
        });
        expect(result).toEqual({ totalRemoved: buttonFiles.length, orphanedRemoved: 3 });
        for (const file of candidates.slice(0, 3)) expect(await fs.pathExists(file)).toBe(true);
        for (const file of [...buttonFiles, orphanFile, ...candidates.slice(3)]) expect(await fs.pathExists(file)).toBe(false);
    });

    it('keeps a registered helper referenced by a project file in the removed component directory', async () => {
        const { buttonFiles, orphanFile } = await seedProject(tmpDir);
        const [customFile] = await writeComponent(tmpDir, 'button', {
            'custom.ts': "export * from '../../composables/useButton.js';",
        });
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const preview = await prepareRemoveComponents(context, ['button']);
        expect(preview.orphanedFiles).toEqual([]);

        const result = await removeComponents(context, preview.toRemove, [orphanFile], { removeOrphaned: true });
        expect(result).toEqual({ totalRemoved: buttonFiles.length, orphanedRemoved: 0 });
        expect(await fs.pathExists(customFile)).toBe(true);
        expect(await fs.pathExists(orphanFile)).toBe(true);
    });

    it('keeps resources reached from project CSS and a retained Vue file across component directories', async () => {
        const [button, unusedInside] = await writeComponent(tmpDir, 'button', {
            'Button.vue': '<template><div /></template><style>div { background: url(./unused.svg) }</style>',
            'unused.svg': '<svg/>',
        });
        const [card] = await writeComponent(tmpDir, 'card', {
            'Card.vue': '<template><div /></template><style src="../button/theme.css?inline"></style>',
        });
        const theme = path.join(path.dirname(button), 'theme.css');
        const styledIcon = path.join(path.dirname(button), 'icons/theme.svg');
        const sharedIcon = path.join(tmpDir, 'src/assets/shared icon.svg');
        const unused = path.join(tmpDir, 'src/assets/unused.svg');
        await fs.outputFile(theme, '.theme { background: url(icons/theme.svg#symbol) }');
        for (const icon of [styledIcon, sharedIcon, unused]) await fs.outputFile(icon, '<svg/>');
        await fs.outputFile(path.join(tmpDir, 'src/index.css'), '.page { background: url("./assets/shared%20icon.svg?raw#symbol") }');
        await updateInstalledComponents(tmpDir, [
            { item: makeRegistryItem('button'), registrySource: 'https://example.test/registry', files: [button, theme, styledIcon, sharedIcon, unusedInside, unused] },
            { item: makeRegistryItem('card'), registrySource: 'https://example.test/registry', files: [card] },
        ]);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const preview = await prepareRemoveComponents(context, ['button']);
        expect(preview.orphanedFiles).toEqual([unused]);
        expect(await countComponentFiles(context, 'button', preview.confirmation.retainedPaths)).toBe(2);
        expect(await removeComponents(context, preview.toRemove, preview.orphanedFiles, {
            confirmation: preview.confirmation, removeOrphaned: true,
        })).toEqual({ totalRemoved: 2, orphanedRemoved: 1 });
        for (const file of [theme, styledIcon, sharedIcon, card]) expect(await fs.pathExists(file)).toBe(true);
        for (const file of [button, unusedInside, unused]) expect(await fs.pathExists(file)).toBe(false);
        expect(await context.getInstalledComponentNames()).toEqual(['card']);
    });

    it('resolves assets by reference kind and importer path', async () => {
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
            compilerOptions: { baseUrl: './src', paths: { '@/*': ['./*'] } },
        });
        const paths = [
            'src/one/theme.css', 'src/one/theme.css.ts', 'src/two/theme.css',
            'src/one/kit/icon.svg', 'src/two/kit/icon.svg', 'src/kit/icon.svg', 'src/one/bare.css',
            'src/one/already%20escaped.svg', 'src/one/already escaped.svg', 'src/one/missing.css.ts',
        ].map(file => path.join(tmpDir, file));
        for (const file of paths) await fs.outputFile(file, '');
        await fs.outputFile(path.join(tmpDir, 'src/one/One.vue'), [
            '<script setup>import "./theme.css"; import "kit/icon.svg";</script>',
            '<template><img src="./already%2520escaped.svg" /></template>',
            '<style src="./theme.css"></style>',
            '<style src="./missing.css"></style>',
            '<style src="bare.css"></style>',
            '<style>.icon { background: url(kit/icon.svg) }</style>',
        ].join('\n'));
        await fs.outputFile(path.join(tmpDir, 'src/two/Two.vue'), '<style>.icon { background: url(kit/icon.svg) }</style>');
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const referenced = await findFilesReferencedByInstalledComponents(context, null, paths, new Set());
        expect(referenced).toEqual(new Set([paths[0], paths[3], paths[4], paths[5], paths[7]]));
    });

    it.each([
        { name: 'bare CSS URL with a competing tsconfig mapping', url: 'assets/icon.svg', kept: ['src/assets/icon.svg'], orphaned: ['shadow/assets/icon.svg'] },
        { name: 'bare CSS URL with only a tsconfig match', url: 'theme/icon.svg', kept: ['shadow/theme/icon.svg'], orphaned: ['src/other/icon.svg'] },
        { name: 'root URL with a possible public copy', url: '/src/assets/icon.svg', kept: ['src/assets/icon.svg', 'public/src/assets/icon.svg'], orphaned: ['src/other/icon.svg'] },
        { name: 'root URL with only a public copy', url: '/icons/icon.svg', kept: ['public/icons/icon.svg'], orphaned: ['src/other/icon.svg'] },
        { name: 'CSS URL through a project symlink', url: './current/icon.svg', kept: ['src/assets/icon.svg'], orphaned: ['src/other/icon.svg'], linked: true },
    ])('keeps the files used by a $name', async ({ url, kept, orphaned, linked }) => {
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./src/*'], '*': ['./shadow/*'] } } });
        const [button] = await writeComponent(tmpDir, 'button', { 'Button.vue': '<template><div /></template>' });
        const keptPaths = kept.map(file => path.join(tmpDir, file));
        const orphanedPaths = orphaned.map(file => path.join(tmpDir, file));
        for (const asset of [...keptPaths, ...orphanedPaths]) await fs.outputFile(asset, '<svg/>');
        if (linked) {
            await fs.symlink(path.join(tmpDir, 'src/assets'), path.join(tmpDir, 'src/current'), process.platform === 'win32' ? 'junction' : 'dir');
        }
        await fs.outputFile(path.join(tmpDir, 'src/index.css'), `.page { background: url("${url}?raw#mark") }`);
        await updateInstalledComponents(tmpDir, [{
            item: makeRegistryItem('button'), registrySource: 'https://example.test/registry', files: [button, ...keptPaths, ...orphanedPaths],
        }]);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const preview = await prepareRemoveComponents(context, ['button']);
        expect(preview.orphanedFiles).toEqual(orphanedPaths);
        expect(await removeComponents(context, preview.toRemove, preview.orphanedFiles, {
            confirmation: preview.confirmation, removeOrphaned: true,
        })).toEqual({ totalRemoved: 1, orphanedRemoved: 1 });
        for (const asset of keptPaths) expect(await fs.pathExists(asset)).toBe(true);
        for (const asset of orphanedPaths) expect(await fs.pathExists(asset)).toBe(false);
    });

    it('reports every owning component of a shared relative importer', async () => {
        const [button] = await writeComponent(tmpDir, 'button', { 'Button.vue': '<template><div /></template>' });
        const importer = path.join(tmpDir, 'src/components/shared.ts');
        await fs.outputFile(importer, 'export { default } from "./button/Button.vue";');
        await updateInstalledComponents(tmpDir, [
            { item: makeRegistryItem('button'), registrySource: 'https://example.test/registry', files: [button] },
            { item: makeRegistryItem('card'), registrySource: 'https://example.test/registry', files: [importer] },
            { item: makeRegistryItem('badge'), registrySource: 'https://example.test/registry', files: [importer] },
        ]);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const preview = await prepareRemoveComponents(context, ['button']);
        expect(preview.dependents.get('button')).toEqual(['badge', 'card']);
        expect(await countComponentFiles(context, 'button', preview.confirmation.retainedPaths)).toBe(1);
    });

    it('resolves bare imports under an inherited baseUrl after trying paths targets', async () => {
        const { buttonFiles, cardFiles, orphanFile } = await seedProject(tmpDir);
        const shadowedFile = path.join(path.dirname(orphanFile), 'shadowed.ts');
        await fs.outputFile(shadowedFile, 'export {};');
        await fs.outputFile(path.join(tmpDir, 'src/overrides/shadowed.ts'), 'export {};');
        await fs.outputJson(path.join(tmpDir, 'configs/base.json'), {
            compilerOptions: { baseUrl: '../src', paths: {
                '@/*': ['./*'],
                'composables/useButton': ['./missing/useButton', './also-missing/useButton'],
                'composables/shadowed': ['./missing/shadowed', './overrides/shadowed'],
            } },
        });
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), { extends: './configs/base.json' });
        await fs.writeFile(cardFiles[0], '<script setup>\nimport "composables/useButton";\nimport "composables/shadowed";\nimport "reka-ui";\n</script>');
        await updateInstalledComponents(tmpDir, [{
            item: makeRegistryItem('button'), registrySource: 'https://example.test/registry', files: [...buttonFiles, orphanFile, shadowedFile],
        }]);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const preview = await prepareRemoveComponents(context, ['button']);
        expect(preview.orphanedFiles).toEqual([shadowedFile]);

        const result = await removeComponents(context, preview.toRemove, preview.orphanedFiles, {
            confirmation: preview.confirmation, removeOrphaned: true,
        });
        expect(result.orphanedRemoved).toBe(1);
        expect(await fs.pathExists(orphanFile)).toBe(true);
        expect(await fs.pathExists(shadowedFile)).toBe(false);
    });

    it('protects a new import when the extended tsconfig changes after remove preview', async () => {
        const { buttonFiles, orphanFile } = await seedProject(tmpDir);
        const baseConfigPath = path.join(tmpDir, 'configs/base.json');
        const writeBaseConfig = (paths: Record<string, string[]>) => fs.outputJson(baseConfigPath, { compilerOptions: { paths } });
        const paths = { '@/*': ['../src/*'] };
        await writeBaseConfig(paths);
        await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), { extends: './configs/base.json' });
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const preview = await prepareRemoveComponents(context, ['button']);
        expect(preview.orphanedFiles).toEqual([orphanFile]);

        await writeBaseConfig({ ...paths, '#/*': ['../src/*'] });
        await fs.writeFile(path.join(tmpDir, 'src/main.ts'), 'import "#/composables/useButton";');
        const result = await removeComponents(context, preview.toRemove, preview.orphanedFiles, {
            confirmation: preview.confirmation, removeOrphaned: true,
        });
        expect(result).toEqual({ totalRemoved: buttonFiles.length, orphanedRemoved: 0 });
        expect(await fs.pathExists(orphanFile)).toBe(true);
    });

    it('waits for the project write lock before checking new ownership and removing anything', async () => {
        const fsAdapter = new MemoryFileSystemAdapter();
        const { context, cwd, componentFiles, orphanFiles } = await createMemoryProject(fsAdapter, ['alpha', 'beta'], ['shared']);
        const alpha = componentFiles.get('alpha')!;
        const beta = componentFiles.get('beta')!;
        const shared = orphanFiles.get('shared')!;
        const existingWriter = context.createTransaction();
        await existingWriter.lockProjectWrites();

        const removal = removeComponents(context, ['alpha'], [shared]);
        const registrySource = 'https://example.test/registry';
        let presentWhileLocked: boolean;
        try {
            await waitForCurrentTurn();
            presentWhileLocked = await fsAdapter.pathExists(alpha);
            await updateInstalledComponents(cwd, [{
                item: makeRegistryItem('beta'), registrySource, files: [beta, alpha, shared],
            }], { transaction: existingWriter }, fsAdapter);
        } finally {
            await existingWriter.commit();
        }

        expect(await removal).toEqual({ totalRemoved: 0, orphanedRemoved: 0 });
        expect(presentWhileLocked).toBe(true);
        expect(await fsAdapter.pathExists(alpha)).toBe(true);
        expect(await fsAdapter.pathExists(shared)).toBe(true);
        expect(Object.keys((await readManifest(cwd, fsAdapter))!.components)).toEqual(['beta']);
    });

    it.each(['card', 'manual'])('keeps a previewed orphan when %s adds an AST reference', async (component) => {
        const { orphanFile } = await seedProject(tmpDir);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const preview = await prepareRemoveComponents(context, ['button']);
        expect(preview.orphanedFiles).toEqual([orphanFile]);
        await writeComponent(tmpDir, component, { 'keep.ts': "export * from '../../composables/useButton.js';" });
        const unconfirmed = path.join(path.dirname(orphanFile), 'unconfirmed.ts');
        await fs.writeFile(unconfirmed, 'export {};');

        const result = await removeComponents(context, preview.toRemove, [...preview.orphanedFiles, unconfirmed], {
            removeOrphaned: true,
            confirmation: preview.confirmation,
        });

        expect(result).toEqual({ totalRemoved: 2, orphanedRemoved: 0 });
        expect(await fs.pathExists(orphanFile)).toBe(true);
        expect(await fs.pathExists(unconfirmed)).toBe(true);
    });

    it('keeps files excluded from the preview after a remaining component releases their ownership', async () => {
        const { cardFiles } = await seedProject(tmpDir);
        const [sharedFile] = await writeComponent(tmpDir, 'button', { 'shared.ts': 'export {};' });
        const registrySource = 'https://example.test/registry';
        const item = makeRegistryItem('card', ['button']);
        await updateInstalledComponents(tmpDir, [{ item, registrySource, files: [...cardFiles, sharedFile] }]);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const preview = await prepareRemoveComponents(context, ['button']);
        await updateInstalledComponents(tmpDir, [{ item, registrySource, files: cardFiles }]);

        const result = await removeComponents(context, preview.toRemove, [], {
            removeOrphaned: false,
            confirmation: preview.confirmation,
        });

        expect(result).toEqual({ totalRemoved: 2, orphanedRemoved: 0 });
        expect(await fs.pathExists(sharedFile)).toBe(true);
    });

    it.each(['pending paths before preview', 'conflict paths after preview'] as const)(
        'preserves another component’s %s when removing the last installed owner',
        async scenario => {
            const { buttonFiles: [main, variants], cardFiles, orphanFile: shared } = await seedProject(tmpDir);
            const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
            const pending = [main, shared].map(file => context.toRelativePosixPath(file));
            const recordConflict = () => updateInstalledComponents(tmpDir, [{
                item: makeRegistryItem('card'),
                registrySource: 'https://example.test/registry',
                files: cardFiles,
                ...(scenario === 'pending paths before preview' ? { pendingFiles: pending } : {
                    mergeConflicts: Object.fromEntries(pending.map(file => [file, { kind: 'markers' as const }])),
                }),
            }]);
            if (scenario === 'pending paths before preview') await recordConflict();

            const original = 'user edits and unresolved changes';
            await fs.writeFile(main, original);
            await fs.writeFile(shared, original);
            const preview = await prepareRemoveComponents(context, ['button']);
            const alreadyPending = scenario === 'pending paths before preview';
            expect(await countComponentFiles(context, 'button')).toBe(alreadyPending ? 1 : 2);
            expect(preview.orphanedFiles).toEqual(alreadyPending ? [] : [shared]);
            if (!alreadyPending) await recordConflict();

            const result = await removeComponents(context, preview.toRemove, preview.orphanedFiles, {
                confirmation: preview.confirmation, removeOrphaned: true,
            });
            expect(result).toEqual({ totalRemoved: 1, orphanedRemoved: 0 });
            expect(await fs.readFile(main, 'utf-8')).toBe(original);
            expect(await fs.readFile(shared, 'utf-8')).toBe(original);
            expect(await fs.pathExists(variants)).toBe(false);
            expect((await readManifest(tmpDir))?.components.button).toBeUndefined();
        },
    );

    it('keeps files when the registered component directory gains a file during confirmation', async () => {
        const [installedFile] = await writeComponent(tmpDir, 'button', { 'Button.vue': '<template>btn</template>' });
        await updateInstalledComponents(tmpDir, [{
            item: makeRegistryItem('button'), registrySource: 'https://example.test/registry', files: [installedFile],
        }]);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const preview = await prepareRemoveComponents(context, ['button']);
        const [newFile] = await writeComponent(tmpDir, 'button', { 'local.ts': 'export {};' });

        await expect(removeComponents(context, preview.toRemove, preview.orphanedFiles, {
            removeOrphaned: true,
            confirmation: preview.confirmation,
        })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });

        expect(await fs.pathExists(installedFile)).toBe(true);
        expect(await fs.pathExists(newFile)).toBe(true);
    });

    it('cannot remove unregistered component and helper paths when called directly', async () => {
        const [file] = await writeComponent(tmpDir, 'button', { 'Button.vue': '<template>keep</template>' });
        const helper = path.join(tmpDir, 'src/composables/useButton.ts');
        await fs.outputFile(helper, 'export const keep = true;');
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        await expect(removeComponents(context, ['button'], [helper])).resolves.toEqual({
            totalRemoved: 0, orphanedRemoved: 0,
        });
        expect(await fs.readFile(file, 'utf-8')).toBe('<template>keep</template>');
        expect(await fs.readFile(helper, 'utf-8')).toBe('export const keep = true;');
    });

    it('waits for concurrent component removals to settle before rolling back', async () => {
        const cwd = path.join(os.tmpdir(), 'brutx-remove-service-memory');
        const failedPath = path.join(cwd, 'src', 'components', 'alpha');
        const pendingPath = path.join(cwd, 'src', 'components', 'beta');
        const fsAdapter = new DeferredRemovalFailureFileSystemAdapter(failedPath, pendingPath);
        const { context, componentFiles } = await createMemoryProject(fsAdapter, ['alpha', 'beta']);

        let settledWhilePending = false;
        const removalOutcome = removeComponents(
            context,
            ['alpha', 'beta'],
            [],
            { removeOrphaned: false },
        ).then(
            () => ({ error: null }),
            (error: unknown) => ({ error }),
        );
        void removalOutcome.then(() => {
            settledWhilePending = true;
        });

        await Promise.all([
            fsAdapter.failedRemovalStarted.promise,
            fsAdapter.pendingRemovalStarted.promise,
        ]);
        fsAdapter.allowFailure.resolve();
        await waitForCurrentTurn();

        const rolledBackWhilePending = fsAdapter.rollbackStartedWhilePending;
        const completedWhilePending = settledWhilePending;
        fsAdapter.allowPendingRemoval.resolve();

        const { error } = await removalOutcome;
        expect(rolledBackWhilePending).toBe(false);
        expect(completedWhilePending).toBe(false);
        expect(error).toHaveProperty('cause', fsAdapter.failure);
        expect(error).toHaveProperty('rollbackFailures', []);
        expect(await fsAdapter.readFile(componentFiles.get('alpha')!, 'utf-8')).toBe('<template>alpha</template>');
        expect(await fsAdapter.readFile(componentFiles.get('beta')!, 'utf-8')).toBe('<template>beta</template>');
    });

    it('waits for concurrent orphan removals to settle before rolling back', async () => {
        const cwd = path.join(os.tmpdir(), 'brutx-remove-service-memory');
        const failedPath = path.join(cwd, 'src', 'composables', 'orphan-alpha.ts');
        const pendingPath = path.join(cwd, 'src', 'composables', 'orphan-beta.ts');
        const fsAdapter = new DeferredRemovalFailureFileSystemAdapter(failedPath, pendingPath);
        const { context, componentFiles, orphanFiles } = await createMemoryProject(
            fsAdapter,
            ['alpha'],
            ['orphan-alpha', 'orphan-beta'],
        );
        await updateInstalledComponents(cwd, [{
            item: makeRegistryItem('alpha'),
            registrySource: 'https://example.test/registry',
            files: [componentFiles.get('alpha')!, ...orphanFiles.values()],
        }], {}, fsAdapter);

        let settledWhilePending = false;
        const removalOutcome = removeComponents(
            context,
            ['alpha'],
            [...orphanFiles.values()],
            { removeOrphaned: true },
        ).then(
            () => ({ error: null }),
            (error: unknown) => ({ error }),
        );
        void removalOutcome.then(() => {
            settledWhilePending = true;
        });

        await Promise.all([
            fsAdapter.failedRemovalStarted.promise,
            fsAdapter.pendingRemovalStarted.promise,
        ]);
        fsAdapter.allowFailure.resolve();
        await waitForCurrentTurn();

        const rolledBackWhilePending = fsAdapter.rollbackStartedWhilePending;
        const completedWhilePending = settledWhilePending;
        fsAdapter.allowPendingRemoval.resolve();

        const { error } = await removalOutcome;
        expect(rolledBackWhilePending).toBe(false);
        expect(completedWhilePending).toBe(false);
        expect(error).toHaveProperty('cause', fsAdapter.failure);
        expect(error).toHaveProperty('rollbackFailures', []);
        expect(await fsAdapter.readFile(componentFiles.get('alpha')!, 'utf-8')).toBe('<template>alpha</template>');
        expect(await fsAdapter.readFile(orphanFiles.get('orphan-alpha')!, 'utf-8')).toBe('export const orphan-alpha = true;');
        expect(await fsAdapter.readFile(orphanFiles.get('orphan-beta')!, 'utf-8')).toBe('export const orphan-beta = true;');
    });

    it('removes multiple components successfully in one batch', async () => {
        const cwd = path.join(os.tmpdir(), 'brutx-remove-service-memory');
        const componentPaths = ['alpha', 'beta'].map((name) => path.join(cwd, 'src', 'components', name));
        const fsAdapter = new ConcurrentSuccessfulRemovalFileSystemAdapter(componentPaths);
        const { context, cwd: projectCwd, componentFiles } = await createMemoryProject(fsAdapter, ['alpha', 'beta']);

        const removal = removeComponents(
            context,
            ['alpha', 'beta'],
            [],
            { removeOrphaned: false },
        );
        await fsAdapter.allRemovalsStarted.promise;
        fsAdapter.allowRemovals.resolve();
        const result = await removal;

        expect(result).toEqual({ totalRemoved: 2, orphanedRemoved: 0 });
        expect(await fsAdapter.pathExists(path.dirname(componentFiles.get('alpha')!))).toBe(false);
        expect(await fsAdapter.pathExists(path.dirname(componentFiles.get('beta')!))).toBe(false);
        expect((await readManifest(projectCwd, fsAdapter))?.components).toEqual({});
    });

    it('preserves the original removal error and rollback failure paths', async () => {
        const cwd = path.join(os.tmpdir(), 'brutx-remove-service-memory');
        const componentPath = path.join(cwd, 'src', 'components', 'alpha');
        const fsAdapter = new RollbackFailureFileSystemAdapter(componentPath);
        const { context, componentFiles } = await createMemoryProject(fsAdapter, ['alpha']);

        const error = await removeComponents(
            context,
            ['alpha'],
            [],
            { removeOrphaned: false },
        ).then(
            () => null,
            (caught: unknown) => caught,
        );

        expect(error).toHaveProperty('cause', fsAdapter.failure);
        expect(error).toHaveProperty('rollbackFailures', [componentPath]);
        expect(await fsAdapter.pathExists(componentFiles.get('alpha')!)).toBe(true);
        const { transaction } = error as { transaction: FileTransaction };
        expect(await transaction.rollback()).toEqual([]);
        expect(await transaction.hasProjectWriteLock()).toBe(false);
    });

    it.each(['commit cleanup', 'restore', 'rollback cleanup'] as const)('preserves the cause and recovery handle when %s fails', async phase => {
        const adapter = new MemoryFileSystemAdapter();
        const { context, cwd, componentFiles } = await createMemoryProject(adapter, ['alpha']);
        const file = componentFiles.get('alpha')!;
        const originalRemove = adapter.remove.bind(adapter);
        const cleanupError = new Error('injected cleanup failure');
        const callbackError = Object.freeze(new Error('consumer stopped'));
        let injected = false;
        const committed = phase === 'commit cleanup';
        const restoreFailed = phase === 'restore';
        if (restoreFailed) {
            const originalRename = adapter.rename.bind(adapter);
            vi.spyOn(adapter, 'rename').mockImplementation(async (from, to) => {
                if (!injected && to === path.dirname(file)) {
                    injected = true;
                    throw new Error('injected restore failure');
                }
                await originalRename(from, to);
            });
        } else {
            vi.spyOn(adapter, 'remove').mockImplementation(async (file, options) => {
                if (!injected && path.basename(file).startsWith('brutx-tx-')) {
                    injected = true;
                    throw cleanupError;
                }
                await originalRemove(file, options);
            });
        }
        const removal = removeComponents(context, ['alpha'], [], {
            removeOrphaned: true,
            onRemoveComponent: () => {
                if (!committed) throw callbackError;
            },
        });

        await expect(removal).rejects.toMatchObject(committed ? { committed, cause: cleanupError } : {
            committed,
            cause: callbackError,
            rollbackFailures: restoreFailed ? [path.dirname(file)] : [],
            rollbackError: restoreFailed ? undefined : cleanupError,
        });
        const failure: unknown = await removal.catch((error: unknown) => error);
        const { transaction } = failure as { transaction: FileTransaction };
        expect((failure as Error).cause).toBe(committed ? cleanupError : callbackError);
        expect(await transaction.hasProjectWriteLock()).toBe(true);
        expect(await adapter.pathExists(file)).toBe(!committed && !restoreFailed);
        expect(Boolean((await readManifest(cwd, adapter))?.components.alpha)).toBe(!committed);
        if (committed) await transaction.commit();
        else expect(await transaction.rollback()).toEqual([]);
        expect(await transaction.hasProjectWriteLock()).toBe(false);
        expect(await adapter.pathExists(file)).toBe(!committed);
    });

    it('removes component files and keeps orphaned files when requested', async () => {
        const { orphanFile } = await seedProject(tmpDir);
        const componentDir = path.join(tmpDir, 'src', 'components', 'button');
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const result = await removeComponents(
            context,
            ['button'],
            [orphanFile],
            { removeOrphaned: false }
        );

        expect(result).toEqual({ totalRemoved: 2, orphanedRemoved: 0 });
        expect(await fs.pathExists(componentDir)).toBe(false);
        expect(await fs.pathExists(orphanFile)).toBe(true);

        const manifest = await readManifest(tmpDir);
        expect(manifest?.components.button).toBeUndefined();
        expect(manifest?.components.card).toBeDefined();
    });

    it('removes orphaned files when requested', async () => {
        const { orphanFile } = await seedProject(tmpDir);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const result = await removeComponents(
            context,
            ['button'],
            [orphanFile],
            { removeOrphaned: true }
        );

        expect(result).toEqual({ totalRemoved: 2, orphanedRemoved: 1 });
        expect(await fs.pathExists(orphanFile)).toBe(false);
    });
});
