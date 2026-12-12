import { describe, it, expect, beforeEach, vi } from 'vitest';
import * as disk from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'path';
import { computeRegistryIntegrity } from 'brutx-shared-vue';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { ProjectContext } from '../src/lib/project-context.js';
import { ComponentMutationEngine } from '../src/lib/services/component-mutation-engine.js';
import { initializeProjectFiles } from '../src/lib/services/init-service.js';
import type { BrutalistConfig, RegistryItem, RegistryItemSnapshot } from '../src/lib/types.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import type { ResolveComponentOptions } from '../src/lib/registry-types.js';
import { BaselineProvider } from '../src/lib/merge/baseline-provider.js';
import { diffComponent } from '../src/lib/services/diff-service.js';
import { CliError } from '../src/lib/error.js';
import type { FileTransaction } from '../src/lib/file-transaction.js';
import { OperationCancelled, withOperationCancellation } from '../src/lib/operation-cancellation.js';
import { CURRENT_CONFIG_VERSION, DEFAULT_REGISTRY_URL } from '../src/lib/constants.js';
import { getBaselineRelativePath, getInstalledSnapshotPath, getManifestPath, readManifest, removeInstalledComponents, updateInstalledComponents } from '../src/lib/manifest.js';
import { DiagnosticEngine } from '../src/lib/diagnostics/engine.js';
import type { DiagnosticRule } from '../src/lib/diagnostics/types.js';
import { integrityHashDriftRule, integrityManifestFilesRule } from '../src/lib/diagnostics/rules/integrity-rules.js';
import { prepareRemoveComponents, removeComponents } from '../src/lib/services/remove-service.js';

describe('ComponentMutationEngine (VFS Zero-IO)', () => {
    let fs: MemoryFileSystemAdapter;
    const projectCwd = process.platform === 'win32' ? 'C:/workspace/test-app' : '/workspace/test-app';

    const sampleConfig: BrutalistConfig = {
        $schema: 'https://brutx.dev/schema.json',
        $version: CURRENT_CONFIG_VERSION,
        style: 'brutalism',
        tailwind: {
            config: 'tailwind.config.js',
            css: 'src/assets/main.css',
            baseColor: 'slate',
            cssVariables: true,
        },
        aliases: {
            components: '@/components',
            utils: '@/lib/utils',
            composables: '@/composables',
        },
    };

    const buttonFiles = [
        {
            path: 'components/ui/button/Button.vue',
            content: "<template><button class=\"btn\">Button</button></template>\n",
            type: 'registry:ui' as const,
        },
    ];

    const buttonItem: RegistryItem = {
        name: 'button',
        type: 'registry:ui',
        title: 'Button',
        description: 'Button component',
        dependencies: ['clsx', 'tailwind-merge'],
        registryDependencies: [],
        examples: [],
        tailwind: {},
        cssVars: {},
        files: buttonFiles,
        integrity: computeRegistryIntegrity(buttonFiles),
    };

    function makeComponentItem(name: string, files: RegistryItem['files']): RegistryItem {
        return {
            ...buttonItem,
            name,
            title: name,
            description: `${name} component`,
            dependencies: [],
            files,
            integrity: computeRegistryIntegrity(files),
        };
    }

    function setupMockRegistry(context: ProjectContext, items: RegistryItem[] = [buttonItem]) {
        const source = 'https://registry.example.com';
        const graphClient = new RegistryClient({
            sources: [source],
            httpFetcher: async url => {
                const item = items.find(item => url.endsWith(`/${item.name}.json`));
                return item ? Response.json(item) : new Response(null, { status: 404 });
            },
        });
        const mockClient = {
            resolve: vi.fn((components: string[], options?: ResolveComponentOptions) => {
                if (options?.rootSnapshots) return graphClient.resolve(components, options);
                return Promise.resolve({
                    items,
                    npmDependencies: ['clsx', 'tailwind-merge'],
                    registryDependencies: [],
                    missingComponents: [],
                    hitSources: new Map(items.map(i => [i.name, source])),
                    itemSnapshots: new Map(items.map(item => [item.name, { item, source }])),
                });
            }),
            fetchItem: vi.fn().mockImplementation(async (name: string) => {
                const found = items.find(i => i.name === name);
                if (found) return found;
                return buttonItem;
            }),
            fetchItemWithMeta: vi.fn().mockImplementation(async (name: string) => ({
                item: items.find(i => i.name === name) ?? buttonItem,
                source: 'https://registry.example.com',
            })),
        } as unknown as RegistryClient;

        vi.spyOn(context, 'getRegistryClient').mockReturnValue(mockClient);
        return mockClient;
    }

    beforeEach(async () => {
        fs = new MemoryFileSystemAdapter({
            [path.join(projectCwd, 'package.json')]: JSON.stringify({
                name: 'test-app',
                dependencies: { vue: '^3.5.0' },
            }),
            [path.join(projectCwd, 'pnpm-lock.yaml')]: '',
            [path.join(projectCwd, 'tsconfig.json')]: JSON.stringify({
                compilerOptions: {
                    baseUrl: '.',
                    paths: { '@/*': ['./src/*'] },
                },
            }),
            [path.join(projectCwd, 'components.json')]: JSON.stringify(sampleConfig),
            [path.join(projectCwd, 'src/assets/main.css')]: '@import "tailwindcss";\n',
        });
    });

    it.each(['install', 'update'] as const)('checks the destination of a redirected component before %s', async operation => {
        const context = await ProjectContext.load(projectCwd, { fs });
        const file = { path: 'components/ui/button/index.ts', type: 'registry:ui' as const, content: 'export const button = 1;' };
        const items = [makeComponentItem('button', [file])];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { components: ['button'], overwrite: true };
        const target = await context.resolveTargetPath(file.path);
        const initial = path.join(projectCwd, 'src/initial.ts');
        const redirected = path.join(projectCwd, 'src/redirected.ts');
        await fs.writeFile(initial, 'export const button = 0;');
        await fs.symlink(initial, target);
        if (operation === 'update') {
            await engine.execute(await engine.planInstall(options), { skipDependencies: true });
            items[0] = makeComponentItem('button', [{ ...file, content: 'export const button = 2;' }]);
        }
        const plan = operation === 'install' ? await engine.planInstall(options) : await engine.planUpdate(options);
        const before = await readManifest(projectCwd, fs);
        const previousContent = await fs.readFile(initial);
        await fs.writeFile(redirected, previousContent);
        await fs.remove(target);
        await fs.symlink(redirected, target);

        await expect(engine.execute(plan, { skipDependencies: true })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        expect(await readManifest(projectCwd, fs)).toEqual(before);
        expect(await fs.readFile(redirected)).toBe(previousContent);
        expect(await fs.readFile(initial)).toBe(previousContent);
    });

    it.each(['install', 'update'] as const)('revalidates the projected utility file before %s', async operation => {
        const context = await ProjectContext.load(projectCwd, { fs });
        const file = {
            path: 'components/ui/button/index.ts', type: 'registry:ui' as const,
            content: "export { cn } from '@/lib/utils.js';\n",
        };
        const items = [makeComponentItem('button', [file])];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { components: ['button'], overwrite: true };
        const utils = await context.resolveUtilsFilePath();
        const installed = await context.resolveTargetPath(file.path);
        if (operation === 'update') {
            await engine.execute(await engine.planInstall(options), { skipDependencies: true });
            items[0] = makeComponentItem('button', [{ ...file, content: file.content + 'export const ready = true;\n' }]);
        }
        const plan = operation === 'install' ? await engine.planInstall(options) : await engine.planUpdate(options);
        const previous = await readManifest(projectCwd, fs);
        if (operation === 'update') await fs.remove(utils);
        const replacement = path.join(projectCwd, 'src/lib/utils.cjs');
        await fs.writeFile(replacement, 'module.exports = {};');

        await expect(engine.execute(plan, { skipDependencies: true })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        expect(await readManifest(projectCwd, fs)).toEqual(previous);
        expect(await fs.readFile(replacement)).toBe('module.exports = {};');
        expect(await fs.pathExists(utils)).toBe(false);
        if (operation === 'update') expect(await fs.readFile(installed)).toBe(file.content);
        else expect(await fs.pathExists(installed)).toBe(false);
        expect(await context.createTransaction().hasProjectWriteLock()).toBe(false);
    });

    it.each([
        ['install', 'component aliases'],
        ['update', 'component aliases'],
        ['install', 'TypeScript paths'],
        ['update', 'TypeScript paths'],
        ['install', 'an import alias targeting the same path'],
        ['update', 'an import alias targeting the same path'],
    ] as const)('rejects a stale %s plan after changing %s', async (operation, change) => {
        const context = await ProjectContext.load(projectCwd, { fs });
        const file = {
            path: 'components/ui/button/index.ts', type: 'registry:ui' as const,
            content: "export { cn } from '@/lib/utils.js';\n",
        };
        const items = [makeComponentItem('button', [file])];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { components: ['button'], overwrite: true };
        if (operation === 'update') {
            await engine.execute(await engine.planInstall(options), { skipDependencies: true });
            items[0] = makeComponentItem('button', [{ ...file, content: file.content + 'export const ready = true;\n' }]);
        }
        const plan = operation === 'install' ? await engine.planInstall(options) : await engine.planUpdate(options);
        const previous = await readManifest(projectCwd, fs);
        const oldTarget = await context.resolveTargetPath(file.path);
        if (change === 'component aliases') {
            await initializeProjectFiles({
                cwd: projectCwd, fs, projectType: 'vite-vue-src', existingConfig: sampleConfig,
                settings: {
                    tailwind: sampleConfig.tailwind,
                    aliases: { ...sampleConfig.aliases, components: '@/next/components' },
                },
            });
        } else {
            const paths = change === 'TypeScript paths'
                ? { '@/*': ['./next/*'] }
                : { '@/*': ['./src/*'], '@/lib/utils': ['./src/lib/utils.ts'] };
            await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), { compilerOptions: { paths } });
        }
        const current = await ProjectContext.load(projectCwd, { fs });
        const currentTarget = await current.resolveTargetPath(file.path);

        await expect(engine.execute(plan, { skipDependencies: true })).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
        expect(await readManifest(projectCwd, fs)).toEqual(previous);
        if (operation === 'update') expect(await fs.readFile(oldTarget)).toBe(file.content);
        else expect(await fs.pathExists(oldTarget)).toBe(false);
        if (currentTarget !== oldTarget) expect(await fs.pathExists(currentTarget)).toBe(false);
        expect(await context.createTransaction().hasProjectWriteLock()).toBe(false);
    });

    it.each([false, true])('accepts registry changes with configOverride=%s', async override => {
        const context = await ProjectContext.load(projectCwd, { fs, configOverride: override ? sampleConfig : undefined });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });
        const aliases = override ? { ...sampleConfig.aliases, components: '@/other/components', utils: '@/other/utils' } : sampleConfig.aliases;
        await fs.writeJson(path.join(projectCwd, 'components.json'), {
            ...sampleConfig, aliases, registries: ['https://new-registry.example.com'],
        });

        expect((await engine.execute(plan, { skipDependencies: true })).succeeded).toEqual(['button']);
        expect(await fs.pathExists(await context.resolveTargetPath(buttonFiles[0].path))).toBe(true);
    });

    it('uses the installed relative imports for diff, baseline recovery and update', async () => {
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), {});
        const context = await ProjectContext.loadUninitialized(projectCwd, {
            fs,
            configOverride: {
                ...sampleConfig,
                aliases: { components: 'src/kit', utils: 'src/lib/utils', composables: 'src/hooks' },
            },
        });
        const registryPath = 'components/ui/button/index.ts';
        const source = {
            path: registryPath, type: 'registry:ui' as const,
            content: "export { helper } from '@/lib/utils/helper.js';\n",
        };
        const helper = {
            path: 'lib/utils/helper.ts', type: 'registry:lib' as const,
            content: 'export const helper = true;\n',
        };
        const original = makeComponentItem('button', [source, helper]);
        const items = [original];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        const installedPath = 'src/kit/ui/button/index.ts';
        const installedSource = "export { helper } from '../../../lib/utils/helper.js';\n";

        const plan = await engine.planInstall({ components: ['button'] });
        expect((await engine.execute(plan, options)).succeeded).toEqual(['button']);
        expect(await fs.readFile(path.join(projectCwd, installedPath), 'utf-8')).toBe(installedSource);
        expect(await fs.readFile(path.join(projectCwd, 'src/lib/utils/helper.ts'), 'utf-8')).toBe(helper.content);
        expect((await diffComponent(context, 'button')).status).toBe('up-to-date');

        const entry = (await readManifest(projectCwd, fs))!.components.button;
        expect(entry.baselineProjections?.[installedPath]).toEqual({
            registryPath, imports: { '@/lib/utils/helper.js': '../../../lib/utils/helper.js' },
        });
        await fs.remove(path.join(projectCwd, entry.baselines![installedPath]));
        const provider = new BaselineProvider({ fs });
        const recovered = await provider.getComponentBaseline(context, 'button');
        expect(recovered.status).toBe('ready');
        expect(recovered.files.get(installedPath)).toBe(installedSource);

        items[0] = makeComponentItem('button', [{ ...source, content: `${source.content}export const current = true;\n` }, helper]);
        const update = await engine.planUpdate({ components: ['button'], overwrite: true });
        expect((await engine.execute(update, options)).succeeded).toEqual(['button']);
        expect(await fs.readFile(path.join(projectCwd, installedPath), 'utf-8'))
            .toBe(`${installedSource}export const current = true;\n`);
    });

    it('releases shared files on update and deletes only the unmodified file of the last owner', async () => {
        const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
        const badge = { ...buttonFiles[0], path: 'components/ui/badge/Badge.vue' };
        const lib = {
            path: 'lib/native-form-reset.ts',
            content: 'import { reset } from "@/composables/useReset";\nexport { reset };\n',
            type: 'registry:lib' as const,
        };
        const hook = { path: 'composables/useReset.ts', content: 'export const reset = () => {};\n', type: 'registry:hook' as const };
        const items = [makeComponentItem('card', [card, lib, hook]), makeComponentItem('badge', [badge, lib, hook])];
        const context = await ProjectContext.loadUninitialized(projectCwd, {
            fs,
            configOverride: { ...sampleConfig, sharedBase: '@/foundation' },
        });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        const install = await engine.planInstall({ components: ['card', 'badge'] });
        const libPath = await context.resolveTargetPath(lib.path);
        const hookPath = await context.resolveTargetPath(hook.path);
        expect((await engine.execute(install, options)).filesWritten.filter(file => file === libPath)).toHaveLength(1);
        const libRelative = context.toRelativePosixPath(libPath);
        const hookRelative = context.toRelativePosixPath(hookPath);
        const projectedLib = await fs.readFile(libPath, 'utf-8');
        expect(projectedLib).toContain('@/foundation/hooks/useReset');

        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        const manifest = (await readManifest(projectCwd, fs))!;
        manifest.components.badge.files = manifest.components.badge.files.map(file => file.replaceAll('/', '\\'));
        await fs.writeJson(manifestPath, manifest);
        expect((await diffComponent(context, 'badge')).files).toEqual(expect.arrayContaining([
            { path: lib.path, status: 'unchanged' },
            { path: hook.path, status: 'unchanged' },
        ]));

        items[0] = makeComponentItem('card', [card]);
        const first = await engine.execute(await engine.planUpdate({ components: ['card'] }), options);
        expect(first.filesDeleted).toEqual([]);
        expect(await fs.readFile(libPath, 'utf-8')).toBe(projectedLib);
        const afterFirst = (await readManifest(projectCwd, fs))!;
        expect(afterFirst.components.card.files).not.toContain(libRelative);
        expect(afterFirst.components.card.files).not.toContain(hookRelative);

        const customHook = 'export const reset = () => "local";\n';
        await fs.writeFile(hookPath, customHook);
        expect((await diffComponent(context, 'badge')).files).toContainEqual(expect.objectContaining({
            path: hook.path,
            status: 'modified',
        }));
        items[1] = makeComponentItem('badge', [badge]);
        const last = await engine.execute(await engine.planUpdate({ components: ['badge'] }), options);
        expect(last.filesDeleted).toEqual([libPath]);
        expect(await fs.pathExists(libPath)).toBe(false);
        expect(await fs.readFile(hookPath, 'utf-8')).toBe(customHook);
        const afterLast = (await readManifest(projectCwd, fs))!;
        expect(afterLast.components.badge.files).not.toContain(hookRelative);
    });

    it('keeps retired resources referenced by project CSS and by styles written in the same update', async () => {
        const [button] = buttonFiles;
        const icon = { ...button, path: 'assets/shared icon.svg', content: '<svg/>' };
        const otherIcon = { ...icon, path: 'assets/theme.svg' };
        const plannedIcon = { ...icon, path: 'assets/planned.svg' };
        const lateIcon = { ...icon, path: 'assets/late.svg' };
        const unused = { ...icon, path: 'assets/unused.svg' };
        const theme = { ...button, path: 'assets/theme.css', content: '.theme { background: url(theme.svg#icon) }' };
        const items = [makeComponentItem('button', [button, icon, otherIcon, plannedIcon, lateIcon, unused, theme])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['button'] }), options);
        const [iconPath, otherIconPath, plannedIconPath, lateIconPath, unusedPath, themePath] = await Promise.all(
            [icon, otherIcon, plannedIcon, lateIcon, unused, theme].map(file => context.resolveTargetPath(file.path)),
        );
        await fs.writeFile(path.join(path.dirname(iconPath), 'project.css'), '.page { background: url("./shared%20icon.svg?raw#icon") }');
        items[0] = makeComponentItem('button', [{
            ...button,
            content: `${button.content}<style src="@/assets/theme.css"></style>`,
        }, {
            ...theme, path: 'assets/planned.pcss', content: '.new { background: url(planned.svg) }',
        }]);

        const update = await engine.planUpdate({ components: ['button'] });
        expect(new Set(update.files.filter(file => file.action === 'delete').map(file => file.filePath))).toEqual(new Set([unusedPath, lateIconPath]));
        await fs.writeFile(path.join(path.dirname(iconPath), 'late.css'), '.page { background: url(late.svg) }');
        expect((await engine.execute(update, options)).filesDeleted).toEqual([unusedPath]);
        for (const file of [iconPath, themePath, otherIconPath, plannedIconPath, lateIconPath]) expect(await fs.pathExists(file)).toBe(true);
        expect(await fs.pathExists(unusedPath)).toBe(false);
    });

    it.each([['card', 'badge'], ['badge', 'card']])('resolves ownership for the whole update batch (%s then %s)', async (first, second) => {
        const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
        const badge = { ...buttonFiles[0], path: 'components/ui/badge/Badge.vue' };
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = true;\n' };
        const items = [makeComponentItem('card', [card, shared]), makeComponentItem('badge', [badge])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card', 'badge'] }), options);
        const sharedPath = await context.resolveTargetPath(shared.path);
        const relativePath = context.toRelativePosixPath(sharedPath);
        items[0] = makeComponentItem('card', [card]);
        items[1] = makeComponentItem('badge', [badge, shared]);

        const result = await engine.execute(await engine.planUpdate({ components: [first, second] }), options);

        expect(result.filesDeleted).toEqual([]);
        expect(await fs.readFile(sharedPath, 'utf-8')).toBe(shared.content);
        const manifest = (await readManifest(projectCwd, fs))!;
        expect(manifest.components.card.files).not.toContain(relativePath);
        expect(manifest.components.badge.files).toContain(relativePath);

        items[0] = makeComponentItem('card', [card, shared]);
        await engine.execute(await engine.planUpdate({ components: ['card'] }), options);
        items[0] = makeComponentItem('card', [card]);
        items[1] = makeComponentItem('badge', [badge]);
        const retirement = await engine.execute(await engine.planUpdate({ components: [first, second] }), options);
        expect(retirement.filesDeleted).toEqual([sharedPath]);
        expect(await fs.pathExists(sharedPath)).toBe(false);
    });

    it.each([['alpha', 'beta', 'registry'], ['beta', 'alpha', 'registry'], ['alpha', 'beta', 'local']])(
        'preserves a file imported by a merged component (%s then %s, %s import)',
        async (first, second, importSource) => {
            const alpha = { ...buttonFiles[0], path: 'components/ui/alpha/Alpha.vue' };
            const beta = {
                ...buttonFiles[0],
                path: 'components/ui/beta/Beta.vue',
                content: '<script setup>\nconst label = "before";\n</script>\n<template>{{ label }}</template>\n',
            };
            const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = true;\n' };
            const items = [makeComponentItem('alpha', [alpha, shared]), makeComponentItem('beta', [beta])];
            const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
            setupMockRegistry(context, items);
            const engine = new ComponentMutationEngine(context);
            const options = { skipDependencies: true };
            await engine.execute(await engine.planInstall({ components: ['alpha', 'beta'] }), options);
            const sharedPath = await context.resolveTargetPath(shared.path);
            const betaPath = await context.resolveTargetPath(beta.path);
            const addSharedImport = (content: string) => content.replace(
                'const label = "before";', 'import { shared } from "@/lib/shared";\nconst label = shared;',
            );
            const nextBetaContent = beta.content.replace('{{ label }}', '<small>{{ label }}</small>');
            if (importSource === 'local') await fs.writeFile(betaPath, addSharedImport(beta.content));
            const betaUpdate = { ...beta, content: importSource === 'local' ? nextBetaContent : addSharedImport(nextBetaContent) };
            items[0] = makeComponentItem('alpha', [alpha]);
            items[1] = makeComponentItem('beta', [betaUpdate]);

            const update = await engine.planUpdate({ components: [first, second] });
            const result = await engine.execute(update, options);

            expect(result.filesDeleted).toEqual([]);
            expect(await fs.readFile(betaPath, 'utf-8')).toBe(addSharedImport(nextBetaContent));
            expect(await fs.readFile(sharedPath, 'utf-8')).toBe(shared.content);
            const manifest = (await readManifest(projectCwd, fs))!;
            expect(manifest.components.alpha.files).not.toContain(context.toRelativePosixPath(sharedPath));
            expect(manifest.components.beta.files).not.toContain(context.toRelativePosixPath(sharedPath));
        },
    );

    it('rejects a force update when its source file changes after planning', async () => {
        const items = [buttonItem];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const executeOptions = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['button'] }), executeOptions);

        const target = await context.resolveTargetPath(buttonFiles[0].path);
        items[0] = makeComponentItem('button', [{ ...buttonFiles[0], content: '<template>upstream</template>' }]);
        const plan = await engine.planUpdate({ components: ['button'], overwrite: true });
        expect((await engine.execute(plan, { dryRun: true })).succeeded).toEqual(['button']);

        const edit = '<template>local edit</template>';
        await fs.writeFile(target, edit);
        await expect(engine.execute(plan, executeOptions)).rejects.toThrow('changed during merge planning');
        expect(await fs.readFile(target, 'utf-8')).toBe(edit);
        expect((await readManifest(projectCwd, fs))?.components.button.integrity).toBe(buttonItem.integrity);
    });

    it('keeps a file registered by another component after update planning', async () => {
        const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = true;\n' };
        const items = [makeComponentItem('card', [card, shared])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card'] }), options);
        const sharedPath = await context.resolveTargetPath(shared.path);
        items[0] = makeComponentItem('card', [card]);
        const update = await engine.planUpdate({ components: ['card'] });
        expect(update.files).toContainEqual(expect.objectContaining({ filePath: sharedPath, action: 'delete' }));

        await updateInstalledComponents(projectCwd, [{
            item: makeComponentItem('badge', [shared]),
            registrySource: 'https://registry.example.com',
            files: [sharedPath],
        }], {}, fs);
        const result = await engine.execute(update, options);

        expect(result.filesDeleted).toEqual([]);
        expect(result.stats.deletedFiles).toBe(0);
        expect(await fs.readFile(sharedPath, 'utf-8')).toBe(shared.content);
        const manifest = (await readManifest(projectCwd, fs))!;
        expect(manifest.components.card.files).not.toContain(context.toRelativePosixPath(sharedPath));
        expect(manifest.components.badge.files).toContain(context.toRelativePosixPath(sharedPath));
    });

    it('preserves a shared import whose owning component has a legacy manifest entry', async () => {
        const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
        const badge = {
            ...buttonFiles[0],
            path: 'components/ui/badge/Badge.vue',
            content: '<script setup>\nimport { shared } from "@/lib/shared";\n</script>\n<template>{{ shared }}</template>\n',
        };
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = true;\n' };
        const items = [makeComponentItem('card', [card, shared]), makeComponentItem('badge', [badge, shared])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card', 'badge'] }), options);
        const sharedPath = await context.resolveTargetPath(shared.path);
        const sharedRelative = context.toRelativePosixPath(sharedPath);
        const legacyManifest = (await readManifest(projectCwd, fs))!;
        legacyManifest.components.badge.files = legacyManifest.components.badge.files.filter(file => file !== sharedRelative);
        delete legacyManifest.components.badge.baselines;
        await fs.writeJson(path.join(projectCwd, '.brutx/manifest.json'), legacyManifest);

        const removal = await prepareRemoveComponents(context, ['card'], legacyManifest, false);
        expect(removal.orphanedFiles).not.toContain(sharedPath);
        items[0] = makeComponentItem('card', [card]);
        const update = await engine.planUpdate({ components: ['card'] });
        const result = await engine.execute(update, options);

        expect(result.filesDeleted).toEqual([]);
        expect(await fs.readFile(sharedPath, 'utf-8')).toBe(shared.content);
        expect((await readManifest(projectCwd, fs))?.components.card.files).not.toContain(sharedRelative);
    });

    it.each(['before planning', 'before execution'])('keeps a shared file imported by handwritten code %s', async timing => {
        const baseConfigPath = path.join(projectCwd, 'tsconfig.base.json');
        const paths = { '@/*': ['./src/*'] };
        await fs.writeJson(baseConfigPath, { compilerOptions: { paths } });
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), { extends: './tsconfig.base.json' });
        const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = true;\n' };
        const unused = { ...shared, path: 'lib/unused.ts' };
        const items = [makeComponentItem('card', [card, shared, unused])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card'] }), options);
        if (timing === 'before planning') {
            await fs.writeJson(baseConfigPath, { compilerOptions: { baseUrl: './src', paths: { '@/*': ['./*'] } } });
            await fs.writeFile(path.join(projectCwd, 'src/main.ts'), 'import "lib/shared";');
        }

        items[0] = makeComponentItem('card', [card]);
        const plan = await engine.planUpdate({ components: ['card'] });
        if (timing === 'before execution') {
            await fs.writeJson(baseConfigPath, { compilerOptions: { paths: { ...paths, '#/*': ['./src/*'] } } });
            await fs.writeFile(path.join(projectCwd, 'src/main.ts'), 'import "#/lib/shared";');
        }
        const result = await engine.execute(plan, options);
        expect(result.filesDeleted).toEqual([await context.resolveTargetPath(unused.path)]);
        expect(await fs.readFile(await context.resolveTargetPath(shared.path), 'utf-8')).toBe(shared.content);
    });

    it('records an existing identical file when adding another owner and preserves it during removal', async () => {
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = true;\n' };
        const card = makeComponentItem('card', [shared]);
        const badge = makeComponentItem('badge', [shared]);
        const items = [card];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card'] }), options);
        items[0] = badge;
        const installation = await engine.execute(await engine.planInstall({ components: ['badge'] }), options);
        expect(installation.filesWritten).toEqual([]);
        const sharedPath = await context.resolveTargetPath(shared.path);
        const relativePath = context.toRelativePosixPath(sharedPath);
        const manifest = (await readManifest(projectCwd, fs))!;
        expect(manifest.components.badge.files).toEqual([relativePath]);

        const removal = await prepareRemoveComponents(context, ['card'], manifest, false);
        expect(removal.orphanedFiles).toEqual([]);
        await removeComponents(context, removal.toRemove, removal.orphanedFiles);
        expect(await fs.pathExists(sharedPath)).toBe(true);
        const finalRemoval = await prepareRemoveComponents(context, ['badge'], null, false);
        expect(finalRemoval.orphanedFiles).toEqual([sharedPath]);
        await removeComponents(context, finalRemoval.toRemove, finalRemoval.orphanedFiles);
        expect(await fs.pathExists(sharedPath)).toBe(false);
    });

    it('restores the last accepted shared contents after another owner updates and is removed', async () => {
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = "original";\n' };
        const items = [makeComponentItem('card', [shared]), makeComponentItem('badge', [shared])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const execute = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card', 'badge'] }), execute);
        const installedPath = await context.resolveTargetPath(shared.path);
        const relativePath = context.toRelativePosixPath(installedPath);
        const saved = getInstalledSnapshotPath(projectCwd, relativePath);
        const replacement = 'export const shared = "applied by badge";\n';
        items[1] = makeComponentItem('badge', [{ ...shared, content: replacement }]);
        await engine.execute(await engine.planUpdate({ components: ['badge'], overwrite: true }), execute);

        let manifest = (await readManifest(projectCwd, fs))!;
        expect(manifest.components.card.installedFiles?.[relativePath]).toBe('snapshot');
        expect(manifest.components.badge.installedFiles?.[relativePath]).toBe('baseline');
        expect(await fs.readFile(saved, 'utf-8')).toBe(replacement);
        const doctor = new DiagnosticEngine();
        const diagnose = { context, ruleIds: ['integrity.hash-drift'], offline: true };
        expect((await doctor.diagnose(diagnose)).checks.map(check => check.status)).toEqual(['pass', 'pass']);

        await fs.writeFile(installedPath, 'export const shared = "drift";\n');
        const preview = await doctor.previewRepair(diagnose);
        expect(preview.fileDiffs).toHaveLength(1);
        expect(preview.fileDiffs[0].newContent).toBe(replacement);
        expect((await doctor.repair(diagnose)).freshReport.hasWarnings).toBe(false);
        const badgeRemoval = await prepareRemoveComponents(context, ['badge'], manifest, false);
        await removeComponents(context, badgeRemoval.toRemove, badgeRemoval.orphanedFiles);

        await fs.remove(installedPath);
        const missing = await doctor.repair({ ...diagnose, ruleIds: ['integrity.manifest-files'] });
        expect(missing.freshReport.hasErrors).toBe(false);
        expect(await fs.readFile(installedPath, 'utf-8')).toBe(replacement);
        manifest = (await readManifest(projectCwd, fs))!;
        const cardRemoval = await prepareRemoveComponents(context, ['card'], manifest, false);
        await removeComponents(context, cardRemoval.toRemove, cardRemoval.orphanedFiles);
        expect(await fs.pathExists(saved)).toBe(false);
    });

    it('keeps the previously installed shared file when an owner advances only its merge baseline', async () => {
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = "installed";\n' };
        const sibling = { ...shared, path: 'components/ui/badge/companion.ts' };
        const items = [makeComponentItem('card', [shared]), makeComponentItem('badge', [shared])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const execute = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card', 'badge'] }), execute);
        const installed = await context.resolveTargetPath(shared.path);
        const relative = context.toRelativePosixPath(installed);
        await fs.remove(installed);

        const upstream = 'export const shared = "upstream";\n';
        items[1] = makeComponentItem('badge', [{ ...shared, content: upstream }, sibling]);
        await engine.execute(await engine.planUpdate({ components: ['badge'], conflictStrategy: 'ours' }), execute);

        const manifest = (await readManifest(projectCwd, fs))!;
        const badge = manifest.components.badge;
        expect(badge.installedFiles?.[relative]).toBe('snapshot');
        expect(await fs.readFile(path.join(projectCwd, badge.baselines![relative]), 'utf-8')).toBe(upstream);
        expect(await fs.pathExists(installed)).toBe(false);
        await removeComponents(context, ['card']);
        const repair = await new DiagnosticEngine([integrityManifestFilesRule]).repair({ context, offline: true });
        expect(repair.freshReport.hasErrors).toBe(false);
        expect(await fs.readFile(installed, 'utf-8')).toBe(shared.content);
    });

    it('rolls back a partial installation and leaves unrecorded installed content untouched', async () => {
        const main = { ...buttonFiles[0], path: 'components/ui/card/main.ts', content: 'export const main = "installed";\n' };
        const companion = { ...main, path: 'components/ui/card/companion.ts' };
        const items = [makeComponentItem('card', [main])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const execute = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card'] }), execute);
        const installed = await context.resolveTargetPath(main.path);
        const added = await context.resolveTargetPath(companion.path);
        const manifestPath = getManifestPath(projectCwd);
        const legacy = (await readManifest(projectCwd, fs))!;
        delete legacy.components.card.installedFiles;
        await fs.writeJson(manifestPath, legacy);

        items[0] = makeComponentItem('card', [{ ...main, content: 'export const main = "upstream";\n' }, companion]);
        const plan = await engine.planInstall({ components: ['card'] });
        const writeJson = fs.writeJson.bind(fs);
        const failingWrite = vi.spyOn(fs, 'writeJson').mockImplementation(async (file, content, options) => {
            if (path.basename(file) === path.basename(manifestPath)) throw new Error('Test manifest write failure');
            await writeJson(file, content, options);
        });
        await expect(engine.execute(plan, execute)).rejects.toThrow('Test manifest write failure');
        expect(await readManifest(projectCwd, fs)).toEqual(legacy);
        expect(await fs.pathExists(added)).toBe(false);

        failingWrite.mockRestore();
        await engine.execute(plan, execute);
        const recorded = (await readManifest(projectCwd, fs))!.components.card;
        expect(recorded.installedFiles).toEqual({
            [context.toRelativePosixPath(installed)]: 'unavailable',
            [context.toRelativePosixPath(added)]: 'baseline',
        });
        expect(await fs.readFile(installed, 'utf-8')).toBe(main.content);
        await fs.remove(installed);
        const repair = await new DiagnosticEngine([integrityManifestFilesRule]).repair({ context, offline: true });
        expect(repair.freshReport.hasErrors).toBe(true);
        expect(await fs.pathExists(installed)).toBe(false);
    });

    it('keeps an unresolved merge file and restores the manual resolution after update accepts it', async () => {
        const original = { ...buttonFiles[0], path: 'components/ui/card/card.ts', content: 'export const label = "original";\n' };
        const items = [makeComponentItem('card', [original])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const execute = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['card'] }), execute);
        const target = await context.resolveTargetPath(original.path);
        await fs.writeFile(target, 'export const label = "local";\n');
        items[0] = makeComponentItem('card', [{ ...original, content: 'export const label = "upstream";\n' }]);
        const update = { components: ['card'], conflictStrategy: 'markers' as const };
        const conflict = await engine.execute(await engine.planUpdate(update), execute);
        expect(conflict.conflicts).toHaveLength(1);
        const before = await fs.readFile(target, 'utf-8');
        const doctor = new DiagnosticEngine();
        const diagnose = { context, ruleIds: ['integrity.hash-drift'], offline: true };
        const unresolvedRepair = await doctor.repair(diagnose);
        expect(unresolvedRepair.failed[0].message).toContain('pending merge conflict');
        expect(await fs.readFile(target, 'utf-8')).toBe(before);

        const resolved = 'export const label = "manual resolution";\n';
        await fs.writeFile(target, resolved);
        expect((await engine.execute(await engine.planUpdate(update), execute)).conflicts).toEqual([]);
        await fs.writeFile(target, 'export const label = "later edit";\n');
        const repaired = await doctor.repair(diagnose);
        expect(repaired.freshReport.hasWarnings).toBe(false);
        expect(await fs.readFile(target, 'utf-8')).toBe(resolved);
    });

    it.each(['source edit', 'owner removal', 'write failure'])('preserves other files and supports retry after %s', async scenario => {
        const original = { ...buttonFiles[0], path: 'components/ui/card/card.ts', content: 'export const card = true;\n' };
        const other = { ...original, path: 'components/ui/card/secondary.ts' };
        const items = [makeComponentItem('card', [original, other])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        await engine.execute(await engine.planInstall({ components: ['card'] }), { skipDependencies: true });
        const first = await context.resolveTargetPath(original.path);
        const second = await context.resolveTargetPath(other.path);
        const drift = 'export const card = false;\n';
        const userContent = 'export const card = "edited after planning";\n';
        await fs.writeFile(first, drift);
        await fs.writeFile(second, drift);
        const raceRule: DiagnosticRule = {
            id: 'integrity.test-race',
            name: 'Simulate a project change during planning',
            category: 'integrity',
            check: async () => ({ ruleId: 'integrity.test-race', name: 'Test race', status: 'warn', fixId: 'race' }),
            planFix: async () => {
                if (scenario === 'source edit') await fs.writeFile(second, userContent);
                if (scenario === 'owner removal') await removeComponents(context, ['card']);
                return { status: 'skipped', reason: 'Project change completed' };
            },
        };
        const originalWrite = fs.writeFile.bind(fs);
        if (scenario === 'write failure') {
            vi.spyOn(fs, 'writeFile').mockImplementation(async (file, content, encoding) => {
                if (file === second && content === original.content) throw new Error('Test write failure');
                await originalWrite(file, content, encoding);
            });
        }
        const repair = await new DiagnosticEngine([integrityHashDriftRule, raceRule]).repair({ context });
        expect(repair.failed.some(result => result.message?.includes(context.toRelativePosixPath(second)))).toBe(true);
        if (scenario === 'owner removal') {
            expect(await fs.pathExists(first)).toBe(false);
            expect(await fs.pathExists(second)).toBe(false);
            return;
        }
        expect(await fs.readFile(first, 'utf-8')).toBe(original.content);
        expect(await fs.readFile(second, 'utf-8')).toBe(scenario === 'source edit' ? userContent : drift);
        vi.restoreAllMocks();

        const retry = await new DiagnosticEngine([integrityHashDriftRule, integrityManifestFilesRule]).repair({ context });
        expect(retry.preview?.fileDiffs.map(file => file.filePath)).toEqual([context.toRelativePosixPath(second)]);
        expect(retry.freshReport.hasWarnings).toBe(false);
        expect(await fs.readFile(second, 'utf-8')).toBe(original.content);
    });

    it('keeps locally owned and shared files outside a partial add', async () => {
        const shared = { ...buttonFiles[0], path: 'lib/shared.ts', content: 'export const shared = true;\n' };
        const custom = { ...buttonFiles[0], path: 'components/ui/badge/custom.ts' };
        const helper = { ...buttonFiles[0], path: 'components/ui/badge/helper.ts' };
        const card = makeComponentItem('card', [shared]);
        const badge = makeComponentItem('badge', [{ ...shared, content: 'export const shared = false;\n' }, custom, helper]);
        const items = [card];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        const customPath = await context.resolveTargetPath(custom.path);
        const sharedPath = await context.resolveTargetPath(shared.path);
        const helperPath = await context.resolveTargetPath(helper.path);
        await fs.ensureDir(path.dirname(customPath));
        await fs.writeFile(customPath, 'export const custom = true;\n');
        await engine.execute(await engine.planInstall({ components: ['card'] }), options);
        items[0] = badge;

        const installation = await engine.execute(await engine.planInstall({ components: ['badge'] }), options);

        const relative = (file: string) => context.toRelativePosixPath(file);
        expect(installation.succeeded).toEqual([]);
        expect(installation.partial).toEqual([{ component: 'badge', pendingFiles: [relative(sharedPath), relative(customPath)] }]);
        const manifest = (await readManifest(projectCwd, fs))!;
        expect(manifest.components.card.files).toEqual([relative(sharedPath)]);
        expect(manifest.components.badge.files).toEqual([relative(helperPath)]);
        expect(manifest.components.badge.installedFiles).toEqual({ [relative(helperPath)]: 'baseline' });
        expect(Object.keys(manifest.components.badge.baselines ?? {})).toEqual([relative(helperPath)]);

        const removal = await prepareRemoveComponents(context, ['badge'], manifest, false);
        expect(removal.orphanedFiles).toEqual([]);
        await removeComponents(context, removal.toRemove, removal.orphanedFiles);
        expect(await fs.pathExists(helperPath)).toBe(false);
        expect(await fs.readFile(sharedPath, 'utf-8')).toBe(shared.content);
        expect(await fs.readFile(customPath, 'utf-8')).toBe('export const custom = true;\n');
    });

    it.each(['merge', 'overwrite'] as const)('rejects different deliveries to the same add target with %s', async mode => {
        const shared = { path: 'types/shared.ts', type: 'registry:lib' as const, content: 'export const left = true;\n' };
        const button = makeComponentItem('button', [...buttonFiles, shared]);
        const card = makeComponentItem('card', [{ ...shared, content: 'export const right = true;\n' }]);
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context, [button, card]);
        const engine = new ComponentMutationEngine(context);
        const write = vi.spyOn(fs, 'writeFile');

        await expect(engine.planInstall({ components: ['button', 'card'], [mode]: true })).rejects.toMatchObject({
            code: 'ACTION_CONFLICT',
            message: expect.stringContaining('src/types/shared.ts'),
        });
        expect(write).not.toHaveBeenCalled();
        expect(await readManifest(projectCwd, fs)).toBeNull();
    });

    it.each(['merge', 'overwrite'] as const)('writes a matching add target once and registers both owners with %s', async mode => {
        const shared = { path: 'types/shared.ts', type: 'registry:lib' as const, content: 'export const shared = true;\n' };
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context, [makeComponentItem('button', [shared]), makeComponentItem('card', [shared])]);
        const engine = new ComponentMutationEngine(context);
        const target = await context.resolveTargetPath(shared.path);
        const relative = context.toRelativePosixPath(target);
        const write = vi.spyOn(fs, 'writeFile');

        const plan = await engine.planInstall({ components: ['button', 'card'], [mode]: true });
        const preview = await engine.execute(plan, { dryRun: true });
        expect(preview.succeeded).toEqual(['button', 'card']);
        expect(preview.filesWritten).toEqual([target]);
        expect(write).not.toHaveBeenCalled();

        const result = await engine.execute(plan);
        expect(result.succeeded).toEqual(preview.succeeded);
        expect(result.filesWritten).toEqual(preview.filesWritten);
        expect(write.mock.calls.filter(([file]) => file === target)).toHaveLength(1);
        const manifest = (await readManifest(projectCwd, fs))!;
        for (const name of result.succeeded) {
            expect(manifest.components[name].files).toEqual([relative]);
            expect(manifest.components[name].installedFiles).toEqual({ [relative]: 'baseline' });
        }
    });

    it.each([['button', 'card'], ['card', 'button']])(
        'adds the files accepted by the merge of %s and %s',
        async (first, second) => {
            const shared = { path: 'types/shared.ts', type: 'registry:lib' as const, content: 'export const shared = "installed";\n' };
            const cardFile = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
            const button = makeComponentItem('button', [...buttonFiles, shared]);
            const card = makeComponentItem('card', [cardFile, { ...shared, content: 'export const shared = "upstream";\n' }]);
            const items = [button];
            const context = await ProjectContext.load(projectCwd, { fs });
            setupMockRegistry(context, items);
            const engine = new ComponentMutationEngine(context);
            await engine.execute(await engine.planInstall({ components: ['button'] }));
            items.splice(0, items.length, ...[first, second].map(name => name === 'button' ? button : card));
            const target = await context.resolveTargetPath(shared.path);
            const cardPath = await context.resolveTargetPath(cardFile.path);
            const relative = context.toRelativePosixPath(target);
            const plan = await engine.planInstall({ components: [first, second], merge: true });

            const preview = await engine.execute(plan, { dryRun: true });
            expect(preview.filesWritten).toEqual([cardPath]);
            expect(preview.skipped).toEqual(['button']);
            expect(preview.partial).toEqual([{ component: 'card', pendingFiles: [relative] }]);
            expect(await fs.pathExists(cardPath)).toBe(false);

            const result = await engine.execute(plan);
            expect(result.filesWritten).toEqual(preview.filesWritten);
            expect(result.partial).toEqual(preview.partial);
            expect(await fs.readFile(target, 'utf-8')).toBe(shared.content);
            const manifest = (await readManifest(projectCwd, fs))!;
            expect(manifest.components.button.files).toContain(relative);
            expect(manifest.components.card.files).toEqual([context.toRelativePosixPath(cardPath)]);
        },
    );

    it.each([['button', 'card'], ['card', 'button']])(
        'shares the effective merge result between %s and %s',
        async (first, second) => {
            const source = (left: boolean, right: boolean) => `export const left = ${left};\n\nexport const right = ${right};\n`;
            const file = { path: 'types/shared.ts', type: 'registry:lib' as const, content: source(false, false) };
            const items = [first, second].map(name => makeComponentItem(name, [file]));
            const context = await ProjectContext.load(projectCwd, { fs });
            setupMockRegistry(context, items);
            const engine = new ComponentMutationEngine(context);
            await engine.execute(await engine.planInstall({ components: [first, second] }));
            const target = await context.resolveTargetPath(file.path);
            const merged = source(true, true);
            await fs.writeFile(target, merged);
            items.splice(0, items.length, ...[first, second].map(name =>
                makeComponentItem(name, [{ ...file, content: source(name === 'button', name === 'card') }]),
            ));

            const plan = await engine.planInstall({ components: [first, second], merge: true });
            const preview = await engine.execute(plan, { dryRun: true });
            expect(preview.succeeded).toEqual([first, second]);
            expect(preview.filesWritten).toEqual([target]);
            const result = await engine.execute(plan);
            expect(result.succeeded).toEqual(preview.succeeded);
            expect(result.filesWritten).toEqual(preview.filesWritten);
            expect(await fs.readFile(target, 'utf-8')).toBe(merged);
            const relative = context.toRelativePosixPath(target);
            const manifest = (await readManifest(projectCwd, fs))!;
            for (const item of items) {
                expect(manifest.components[item.name].files).toEqual([relative]);
                expect(manifest.components[item.name].pendingFiles).toBeUndefined();
            }
        },
    );

    it.each(['without a shared package', 'with a shared package'])(
        'plans dependencies only for registered files in a mixed add %s',
        async scenario => {
            const sharedPackage = 'fixture-shared';
            const skippedPackage = 'fixture-skipped';
            const packages = scenario === 'with a shared package' ? [sharedPackage] : [];
            const button = { ...buttonItem, dependencies: [skippedPackage, ...packages] };
            const cardFile = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
            const card = { ...makeComponentItem('card', [cardFile]), dependencies: packages };
            const context = await ProjectContext.load(projectCwd, { fs });
            setupMockRegistry(context, [button, card]);
            const engine = new ComponentMutationEngine(context);
            const buttonPath = await context.resolveTargetPath(buttonFiles[0].path);
            const local = '<template>Project-owned button</template>\n';
            await fs.ensureDir(path.dirname(buttonPath));
            await fs.writeFile(buttonPath, local);
            const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
            const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockImplementation(async ({ args }) => {
                if (args.includes(skippedPackage)) throw new Error('skipped component package cannot install');
            });

            try {
                const plan = await engine.planInstall({ components: ['button', 'card'] });
                const preview = await engine.execute(plan, { dryRun: true });
                expect(preview.skipped).toEqual(['button']);
                expect(preview.succeeded).toEqual(['card']);
                expect(preview.dependencies.packages).toEqual(packages);
                expect(preview.dependencies.plannedCommands ?? []).toEqual(
                    packages.map(dependency => expect.stringContaining(dependency)),
                );
                expect(install).not.toHaveBeenCalled();

                const result = await engine.execute(plan);
                expect(result.skipped).toEqual(preview.skipped);
                expect(result.succeeded).toEqual(preview.succeeded);
                expect(result.dependencies).toEqual({ status: packages.length ? 'installed' : 'skipped', packages });
                expect(install.mock.calls.map(([spec]) => spec.args)).toEqual(packages.map(dependency => ['add', '--', dependency]));
                expect(await fs.readFile(buttonPath, 'utf-8')).toBe(local);
                const manifest = (await readManifest(projectCwd, fs))!;
                expect(Object.keys(manifest.components)).toEqual(['card']);
                expect(manifest.components.card.pendingNpmDependencies).toBeUndefined();
            } finally {
                install.mockRestore();
            }
        },
    );

    it('retries a registered dependency while preserving the skipped component’s declaration', async () => {
        const dependency = 'fixture-pending';
        const upstreamOnly = 'fixture-upstream';
        const button = { ...buttonItem, dependencies: [dependency] };
        const items = [button];
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall')
            .mockRejectedValueOnce(new Error('package manager failed'))
            .mockResolvedValue(undefined);
        try {
            const initial = await engine.execute(await engine.planInstall({ components: ['button'] }));
            expect(initial.dependencies.status).toBe('failed');
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies).toEqual([dependency]);

            const buttonPath = await context.resolveTargetPath(buttonFiles[0].path);
            const local = '<template>Local button</template>\n';
            await fs.writeFile(buttonPath, local);
            const remote = { ...buttonFiles[0], content: '<template>New upstream button</template>\n' };
            items[0] = { ...makeComponentItem('button', [remote]), dependencies: [upstreamOnly] };
            const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
            items.push({ ...makeComponentItem('card', [card]), dependencies: [dependency] });
            install.mockClear();

            const plan = await engine.planInstall({ components: ['button', 'card'] });
            const preview = await engine.execute(plan, { dryRun: true });
            expect(preview.dependencies.packages).toEqual([dependency]);
            expect(preview.dependencies.plannedCommands).toEqual([expect.stringContaining(dependency)]);
            const result = await engine.execute(plan);
            expect(result.dependencies).toEqual({ status: 'installed', packages: [dependency] });
            expect(install.mock.calls.map(([spec]) => spec.args)).toEqual([['add', '--', dependency]]);
            expect(await fs.readFile(buttonPath, 'utf-8')).toBe(local);
            const manifest = (await readManifest(projectCwd, fs))!;
            expect(manifest.components.button.dependencies).toEqual([dependency]);
            expect(manifest.components.button.pendingNpmDependencies).toBeUndefined();
            expect(manifest.components.card.dependencies).toEqual([dependency]);
        } finally {
            install.mockRestore();
        }
    });

    it('keeps a completed dependency out of preview and execution when its registered component is skipped', async () => {
        const installed = 'fixture-installed';
        const added = 'fixture-added';
        const items = [{ ...buttonItem, dependencies: [installed] }];
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall')
            .mockResolvedValueOnce(undefined)
            .mockImplementation(async ({ args }) => {
                if (args.includes(installed)) throw new Error('completed dependency cannot be reinstalled');
            });
        try {
            const initial = await engine.execute(await engine.planInstall({ components: ['button'] }));
            expect(initial.dependencies.status).toBe('installed');
            const before = (await readManifest(projectCwd, fs))!.components.button;
            const buttonPath = await context.resolveTargetPath(buttonFiles[0].path);
            await fs.writeFile(buttonPath, '<template>Local button</template>\n');
            const remote = { ...buttonFiles[0], content: '<template>New upstream button</template>\n' };
            items[0] = makeComponentItem('button', [remote]);
            const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
            items.push({ ...makeComponentItem('card', [card]), dependencies: [added] });
            install.mockClear();

            const plan = await engine.planInstall({ components: ['button', 'card'] });
            const preview = await engine.execute(plan, { dryRun: true });
            expect(preview.skipped).toEqual(['button']);
            expect(preview.dependencies.packages).toEqual([added]);
            expect(preview.dependencies.plannedCommands).toEqual([expect.stringMatching(/fixture-added$/)]);
            expect(await readManifest(projectCwd, fs)).toMatchObject({ components: { button: before } });

            const result = await engine.execute(plan);
            expect(result.dependencies).toEqual({ status: 'installed', packages: [added] });
            expect(install.mock.calls.map(([spec]) => spec.args)).toEqual([['add', '--', added]]);
            const manifest = (await readManifest(projectCwd, fs))!;
            expect(manifest.components.button).toEqual(before);
            expect(manifest.components.card.pendingNpmDependencies).toBeUndefined();
        } finally {
            install.mockRestore();
        }
    });

    it('uses the recorded project path after a partial add', async () => {
        const original = { ...buttonFiles[0], content: 'export const upstream = 1;\nexport const local = false;\n' };
        const newer = { ...original, content: 'export const upstream = 2;\nexport const local = false;\n' };
        const helper = { ...original, path: 'components/ui/button/helper.ts' };
        const items = [makeComponentItem('button', [original])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        const install = async () => engine.execute(await engine.planInstall({ components: ['button'] }), options);
        await install();

        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        const manifest = await fs.readJson(manifestPath);
        const entry = manifest.components.button;
        const [recorded] = entry.files as string[];
        const file = path.join(projectCwd, recorded);
        const flatBaseline = getBaselineRelativePath('button', path.posix.basename(recorded));
        await fs.writeFile(path.join(projectCwd, flatBaseline), original.content);
        await fs.remove(path.join(projectCwd, entry.baselines[recorded]));
        entry.baselines[recorded] = flatBaseline;
        await fs.writeJson(manifestPath, manifest);
        await fs.writeFile(file, 'export const upstream = 1;\nexport const local = true;\n');
        items[0] = makeComponentItem('button', [newer, helper]);

        const partial = await install();
        expect(partial.partial).toEqual([{ component: 'button', pendingFiles: [recorded] }]);
        expect((await context.getInstalledComponentInfos()).find(info => info.name === 'button')?.pendingFiles).toEqual([recorded]);
        expect(await fs.readFile(path.join(projectCwd, flatBaseline), 'utf-8')).toBe(original.content);

        const updated = await engine.execute(await engine.planUpdate({ components: ['button'] }), options);
        expect(updated.conflicts).toEqual([]);
        expect(await fs.readFile(file, 'utf-8')).toBe('export const upstream = 2;\nexport const local = true;\n');
        expect((await readManifest(projectCwd, fs))?.components.button.pendingFiles).toBeUndefined();
    });

    it('rolls back a recovered baseline if the manifest write fails during execution', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        await engine.execute(await engine.planInstall({ components: ['button'] }), { skipDependencies: true });
        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        const manifest = (await readManifest(projectCwd, fs))!;
        const entry = manifest.components.button;
        const sourcePath = path.join(projectCwd, entry.files[0]);
        const source = await fs.readFile(sourcePath, 'utf-8');
        const baselinePath = path.join(projectCwd, entry.baselines![entry.files[0]]);
        await fs.remove(path.join(projectCwd, '.brutx/baselines/button'));
        delete entry.baselines;
        await fs.writeJson(manifestPath, manifest);
        const manifestBefore = await fs.readFile(manifestPath, 'utf-8');

        const plan = await engine.planInstall({ components: ['button'], merge: true });

        expect(plan.baselineRecoveries).toHaveLength(1);
        expect(await fs.pathExists(baselinePath)).toBe(false);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(manifestBefore);
        const failure = vi.spyOn(fs, 'writeJson').mockImplementationOnce(async () => {
            expect(await fs.pathExists(baselinePath)).toBe(true);
            throw new Error('manifest write failed');
        });
        await expect(engine.execute(plan, { skipDependencies: true })).rejects.toThrow(/rollback completed.*manifest write failed/);
        failure.mockRestore();

        expect(await fs.pathExists(path.join(projectCwd, '.brutx/baselines/button'))).toBe(false);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(manifestBefore);
        expect(await fs.readFile(sourcePath, 'utf-8')).toBe(source);
        await engine.execute(plan, { skipDependencies: true });
        expect(await fs.readFile(baselinePath, 'utf-8')).toBe(source);
    });

    it('rejects an earlier merge and recovery plan before overwriting a newer installation', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const original = makeComponentItem('button', buttonFiles);
        const later = (label: string) => makeComponentItem('button', buttonFiles.map(file => ({
            ...file, content: file.content.replace('Button</button>', `${label}</button>`),
        })));
        const items = [original];
        const registry = setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        await engine.execute(await engine.planInstall({ components: ['button'] }), { skipDependencies: true });
        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        const entry = (await readManifest(projectCwd, fs))!.components.button;
        const baselinePath = path.join(projectCwd, entry.baselines![entry.files[0]]);
        await fs.remove(baselinePath);
        vi.mocked(registry.fetchItem).mockResolvedValueOnce(original);
        items[0] = later('two');
        const stalePlan = await engine.planInstall({ components: ['button'], merge: true });
        expect(stalePlan.baselineRecoveries).toHaveLength(1);
        expect(stalePlan.files.some(file => file.action === 'merge')).toBe(true);

        const current = later('three');
        const version = '3.0.0';
        const specifier = `button@${version}`;
        const registrySnapshots = new Map([[specifier, { item: current, source: entry.registrySource, version }]]);
        vi.mocked(registry.fetchItem).mockResolvedValueOnce(original);
        await engine.execute(await engine.planUpdate({ components: [specifier], registrySnapshots }), { skipDependencies: true });
        const manifestBefore = await fs.readFile(manifestPath, 'utf-8');
        const progress = vi.fn();
        expect(await fs.readFile(baselinePath, 'utf-8')).toBe(current.files[0].content);

        await expect(engine.execute(stalePlan, { dryRun: true })).rejects.toThrow('changed during merge planning');
        await expect(engine.execute(stalePlan, {
            skipDependencies: true,
            callbacks: { onProgress: progress },
        })).rejects.toThrow('changed during merge planning');

        expect(progress).not.toHaveBeenCalled();
        expect(await fs.readFile(path.join(projectCwd, entry.files[0]), 'utf-8')).toBe(current.files[0].content);
        expect(await fs.readFile(baselinePath, 'utf-8')).toBe(current.files[0].content);
        expect(await fs.readFile(manifestPath, 'utf-8')).toBe(manifestBefore);
    });

    it('planInstall should calculate execution plan purely in memory without disk side-effects', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({
            components: ['button'],
        });

        expect(plan.items).toHaveLength(1);
        expect(plan.items[0].name).toBe('button');
        expect(plan.npmDependencies).toEqual(['clsx', 'tailwind-merge']);
        expect(plan.ensureUtils).toBe(true);
        expect(plan.files).toHaveLength(1);
        expect(plan.files[0].action).toBe('create');

        // 验证 Plan 阶段零副作用
        const expectedFilePath = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        expect(await fs.pathExists(expectedFilePath)).toBe(false);
        const expectedUtilsPath = path.join(projectCwd, 'src/lib/utils.ts');
        expect(await fs.pathExists(expectedUtilsPath)).toBe(false);
    });

    it('writes the selected tag and its dependency from the same registry source', async () => {
        const source = 'https://raw.githubusercontent.com/org/repo/main/registry';
        const tagSource = source.replace('/main/', '/v1.2.0/');
        const dependency = makeComponentItem('badge', [{
            ...buttonFiles[0],
            path: 'components/ui/badge/Badge.vue',
        }]);
        const pinnedButton = {
            ...makeComponentItem('button', [{ ...buttonFiles[0], content: '<template>Pinned</template>\n' }]),
            registryDependencies: ['badge'],
        };
        const fetcher = vi.fn(async (url: string) => {
            if (url === `${tagSource}/button.json`) return Response.json(pinnedButton);
            if (url === `${tagSource}/badge.json`) return Response.json(dependency);
            if (url === `${source}/button.json`) return Response.json(buttonItem);
            return new Response(null, { status: 404 });
        });
        const registryClient = new RegistryClient({ sources: [source], fsAdapter: fs, httpFetcher: fetcher });
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs, registryClient });
        const engine = new ComponentMutationEngine(context);

        const plan = await engine.planInstall({ components: ['button@1.2.0'], useCache: false });
        expect(plan.items.map(item => item.name)).toEqual(['badge', 'button']);
        expect(plan.itemSnapshots.get('button')).toMatchObject({ source: tagSource, baseSource: source, version: '1.2.0' });
        expect(plan.itemSnapshots.get('badge')).toMatchObject({ source: tagSource, baseSource: source, version: '1.2.0' });
        await engine.execute(plan, { skipDependencies: true });

        const expectedFile = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        expect(await fs.readFile(expectedFile, 'utf-8')).toBe(pinnedButton.files[0].content);
        const manifest = await readManifest(projectCwd, fs);
        const sourceFields = { registrySource: tagSource, registryBaseSource: source, version: '1.2.0' };
        expect(manifest?.components.button).toMatchObject(sourceFields);
        expect(manifest?.components.badge).toMatchObject(sourceFields);
        expect(fetcher.mock.calls.map(([url]) => url).filter(url => url.endsWith('/button.json'))).toEqual([`${tagSource}/button.json`]);
    });

    it('recovers a missing baseline from the installed tag during a cross-version update', async () => {
        const source = 'https://raw.githubusercontent.com/org/repo/main/registry';
        const tagSource = source.replace('/main/', '/v1.2.0/');
        const fetcher = vi.fn(async (url: string) => url === `${tagSource}/button.json`
            ? Response.json(buttonItem)
            : new Response(null, { status: 404 }));
        const registryClient = new RegistryClient({ sources: [source], fsAdapter: fs, httpFetcher: fetcher });
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs, registryClient });
        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button@1.2.0'], useCache: false });
        await engine.execute(plan, { skipDependencies: true });
        const manifest = await readManifest(projectCwd, fs);
        const baseline = Object.values(manifest?.components.button.baselines ?? {})[0];
        await fs.remove(path.join(projectCwd, baseline));

        fetcher.mockClear();
        const recovered = await new BaselineProvider({ fs }).getComponentBaseline(context, 'button', {
            registrySource: source,
            useCache: false,
        });

        expect(recovered).toMatchObject({ status: 'ready', registrySource: tagSource });
        expect(fetcher.mock.calls.map(([url]) => url).filter(url => url.endsWith('/button.json')))
            .toEqual([`${tagSource}/button.json`]);
    });

    it.each(['official', 'local', 'fixed-release', 'fixed-release-bare'])('tracks the actual source for a %s registry', async (kind) => {
        const fixedRelease = DEFAULT_REGISTRY_URL.replace('/latest/download', '/download/v1.2.0');
        const localRegistry = path.join(projectCwd, 'registry');
        const source = kind === 'local' ? localRegistry : kind === 'official' ? DEFAULT_REGISTRY_URL : fixedRelease;
        const fetcher = vi.fn(async (url: string) => url === `${source}/button.json`
            ? Response.json(buttonItem)
            : new Response(null, { status: 404 }));
        if (kind === 'local') {
            await fs.ensureDir(localRegistry);
            await fs.writeJson(path.join(localRegistry, 'button.json'), buttonItem);
        }
        const registryClient = new RegistryClient({ sources: [source], fsAdapter: fs, httpFetcher: fetcher });
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs, registryClient });
        const engine = new ComponentMutationEngine(context);
        const specifier = kind === 'fixed-release-bare' ? 'button' : 'button@1.2.0';
        const plan = await engine.planInstall({ components: [specifier], useCache: false });
        await engine.execute(plan, { skipDependencies: true });

        const installed = (await readManifest(projectCwd, fs))?.components.button;
        expect(installed?.registrySource).toBe(source);
        expect(installed?.version).toBe(kind === 'fixed-release' ? '1.2.0' : kind === 'fixed-release-bare' ? 'v1.2.0' : 'latest');
        expect(installed?.registryBaseSource).toBeUndefined();
        if (kind === 'local') expect(fetcher).not.toHaveBeenCalled();
    });

    it('execute should atomically commit component files, utils file, and manifest', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });

        const result = await engine.execute(plan, { skipDependencies: true });

        expect(result.succeeded).toEqual(['button']);
        expect(result.manifestUpdated).toBe(true);

        const expectedFilePath = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        expect(await fs.pathExists(expectedFilePath)).toBe(true);

        const expectedUtilsPath = path.join(projectCwd, 'src/lib/utils.ts');
        expect(await fs.pathExists(expectedUtilsPath)).toBe(true);

        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        expect(await fs.pathExists(manifestPath)).toBe(true);
        const manifest = await fs.readJson(manifestPath);
        expect(manifest.components.button).toBeDefined();
        expect(manifest.components.button.installedFiles).toEqual(
            Object.fromEntries(manifest.components.button.files.map((file: string) => [file, 'baseline'])),
        );
    });

    it('execute with dryRun should not write any files to disk or update manifest', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });

        const result = await engine.execute(plan, { dryRun: true });

        expect(result.succeeded).toEqual(['button']);
        expect(result.manifestUpdated).toBe(false);

        const expectedFilePath = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        expect(await fs.pathExists(expectedFilePath)).toBe(false);
        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        expect(await fs.pathExists(manifestPath)).toBe(false);
    });

    it('previews the same add outcome for repeat, registry-only and partial installs', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const registry = setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        const source = 'https://registry.example.com';

        async function compare(item: RegistryItem, version: string) {
            vi.mocked(registry.resolve).mockResolvedValueOnce({
                items: [item],
                npmDependencies: [],
                registryDependencies: [],
                missingComponents: [],
                hitSources: new Map([[item.name, source]]),
                itemSnapshots: new Map([[item.name, { item, source, version }]]),
            });
            const plan = await engine.planInstall({ components: [`button@${version}`] });
            const manifest = await fs.pathExists(manifestPath) ? await fs.readFile(manifestPath, 'utf-8') : undefined;
            const preview = await engine.execute(plan, { dryRun: true });
            const afterPreview = await fs.pathExists(manifestPath) ? await fs.readFile(manifestPath, 'utf-8') : undefined;
            expect(afterPreview).toEqual(manifest);
            const result = await engine.execute(plan, options);
            expect(preview).toMatchObject({
                succeeded: result.succeeded,
                skipped: result.skipped,
                filesWritten: result.filesWritten,
                stats: result.stats,
                manifestUpdated: false,
            });
            expect(preview.partial).toEqual(result.partial);
            return result;
        }

        expect(await compare(buttonItem, '1.0.0')).toMatchObject({ succeeded: ['button'], manifestUpdated: true });
        expect(await compare(buttonItem, '1.0.0')).toMatchObject({ skipped: ['button'], filesWritten: [], manifestUpdated: false });
        expect(await compare(buttonItem, '2.0.0')).toMatchObject({ succeeded: ['button'], filesWritten: [], manifestUpdated: true });

        const next = { ...buttonFiles[0], content: 'export const next = true;\n' };
        const helper = { ...next, path: 'components/ui/button/helper.ts' };
        const result = await compare(makeComponentItem('button', [next, helper]), '3.0.0');
        expect(result.partial).toEqual([{ component: 'button', pendingFiles: ['src/components/ui/button/Button.vue'] }]);
    });

    it.each([
        { mode: 'add', strategy: 'ours' },
        { mode: 'add', strategy: 'theirs' },
        { mode: 'update', strategy: 'ours' },
        { mode: 'update', strategy: 'theirs' },
    ] as const)('records $mode --$strategy correctly when the old baseline is unavailable', async ({ mode, strategy }) => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const original = makeComponentItem('button', buttonFiles.map(file => ({
            ...file,
            content: `<script setup>import '@/lib/utils'</script>\n${file.content}`,
        })));
        const items = [original];
        const registry = setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const options = { skipDependencies: true };
        await engine.execute(await engine.planInstall({ components: ['button'] }), options);

        const previous = (await readManifest(projectCwd, fs))!.components.button;
        const [relativeFile] = previous.files;
        const originalProjection = previous.baselineProjections?.[relativeFile];
        expect(originalProjection?.imports?.['@/lib/utils']).toBe(sampleConfig.aliases.utils);
        const target = path.join(projectCwd, relativeFile);
        const baseline = path.join(projectCwd, previous.baselines![relativeFile]);
        const localContent = '<template>Local button</template>\n';
        const remote = { ...buttonFiles[0], content: '<template>Remote button</template>\n' };
        const helper = { ...buttonFiles[0], path: 'components/ui/button/helper.ts' };
        const helperPath = await context.resolveTargetPath(helper.path);
        await fs.remove(baseline);
        await fs.writeFile(target, localContent);
        items[0] = makeComponentItem('button', [remote, helper]);
        vi.mocked(registry.fetchItem).mockRejectedValue(new Error('history unavailable'));
        const request = { components: ['button'], conflictStrategy: strategy };
        const plan = mode === 'add' ? await engine.planInstall({ ...request, merge: true }) : await engine.planUpdate(request);
        const acceptRemote = strategy === 'theirs';
        const preview = await engine.execute(plan, { dryRun: true });
        expect(preview.succeeded).toEqual(acceptRemote ? ['button'] : []);
        expect(await fs.readFile(target, 'utf-8')).toBe(localContent);
        expect(await fs.pathExists(baseline)).toBe(false);

        if (mode === 'update' && acceptRemote) {
            const failure = vi.spyOn(fs, 'writeJson').mockImplementationOnce(async () => {
                expect(await fs.readFile(baseline, 'utf-8')).toBe(remote.content);
                throw new Error('manifest write failed');
            });
            await expect(engine.execute(plan, options)).rejects.toThrow(/rollback completed.*manifest write failed/);
            failure.mockRestore();
            expect(await fs.readFile(target, 'utf-8')).toBe(localContent);
            expect(await fs.pathExists(helperPath)).toBe(false);
            expect(await fs.pathExists(baseline)).toBe(false);
            expect((await readManifest(projectCwd, fs))?.components.button).toEqual(previous);
        }

        const result = await engine.execute(plan, options);
        const current = (await readManifest(projectCwd, fs))!.components.button;
        expect(result.succeeded).toEqual(preview.succeeded);
        expect(result.partial).toEqual(preview.partial);
        expect(await fs.pathExists(helperPath)).toBe(true);
        if (acceptRemote) {
            expect(await fs.readFile(target, 'utf-8')).toBe(remote.content);
            expect(await fs.readFile(baseline, 'utf-8')).toBe(remote.content);
            expect(current.pendingFiles).toBeUndefined();
            expect(current.baselineSources).toBeUndefined();
            expect(current.baselineProjections?.[relativeFile]).toEqual({ registryPath: remote.path });
        } else {
            expect(await fs.readFile(target, 'utf-8')).toBe(localContent);
            expect(await fs.pathExists(baseline)).toBe(false);
            expect(current.pendingFiles).toEqual([relativeFile]);
            expect(current.baselineSources?.[relativeFile].integrity).toBe(original.integrity);
            expect(current.baselineProjections?.[relativeFile]).toEqual(originalProjection);
        }
    });

    it('planInstall should respect overwrite: false and skip existing files', async () => {
        const targetFilePath = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        await fs.ensureDir(path.dirname(targetFilePath));
        await fs.writeFile(targetFilePath, '<template><button>Old</button></template>');

        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({
            components: ['button'],
            overwrite: false,
        });

        expect(plan.files[0].action).toBe('skip');

        const preview = await engine.execute(plan, { dryRun: true });
        const result = await engine.execute(plan, { skipDependencies: true });
        expect(result.skipped).toEqual(['button']);
        expect(preview.skipped).toEqual(result.skipped);
        expect(preview.partial).toBeUndefined();
        expect(result.manifestUpdated).toBe(false);
        expect(await fs.readFile(targetFilePath, 'utf-8')).toBe('<template><button>Old</button></template>');
    });

    it('execute should report a complete rollback if an error occurs during file writing', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });

        // 模拟事务写入阶段发生未知错误
        const origWriteFile = fs.writeFile.bind(fs);
        vi.spyOn(fs, 'writeFile').mockImplementation(async (filePath, data, options) => {
            if (String(filePath).includes('Button.vue')) {
                throw new Error('Disk write I/O failure');
            }
            return origWriteFile(filePath, data, options);
        });

        await expect(engine.execute(plan, { skipDependencies: true })).rejects.toThrow('rollback completed');

        // 验证文件、utils 与 manifest 均未残留
        const targetFilePath = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        expect(await fs.pathExists(targetFilePath)).toBe(false);
        const expectedUtilsPath = path.join(projectCwd, 'src/lib/utils.ts');
        expect(await fs.pathExists(expectedUtilsPath)).toBe(false);
        const manifestPath = path.join(projectCwd, '.brutx/manifest.json');
        expect(await fs.pathExists(manifestPath)).toBe(false);
    });

    it.each([
        { stage: 'component-only', skipDependencies: true, cleanupAttempt: 1, installed: false, pending: false },
        { stage: 'before npm installation', skipDependencies: false, cleanupAttempt: 1, installed: false, pending: true },
        { stage: 'after npm installation', skipDependencies: false, cleanupAttempt: 2, installed: true, pending: false },
    ])('preserves committed files when transaction cleanup fails $stage', async ({ skipDependencies, cleanupAttempt, installed, pending }) => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);
        const targetFilePath = await context.resolveTargetPath(buttonFiles[0].path);
        await fs.ensureDir(path.dirname(targetFilePath));
        await fs.writeFile(targetFilePath, '<template>Previous button</template>');
        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'], overwrite: true });
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockReset().mockResolvedValue(undefined);
        const originalRemove = fs.remove.bind(fs);
        const cleanupError = new Error('transaction cleanup failure');
        let cleanups = 0;
        vi.spyOn(fs, 'remove').mockImplementation(async (file, options) => {
            if (path.basename(file).startsWith('brutx-tx-') && ++cleanups === cleanupAttempt) throw cleanupError;
            await originalRemove(file, options);
        });

        try {
            const execution = engine.execute(plan, { skipDependencies });
            await expect(execution).rejects.toThrow(/committed.*cleanup failed/i);
            await expect(execution).rejects.toMatchObject({ committed: true, cause: cleanupError });
            const failure: unknown = await execution.catch((error: unknown) => error);
            const { transaction } = failure as { transaction: FileTransaction };
            expect(await transaction.hasProjectWriteLock()).toBe(true);
            expect(await fs.readFile(targetFilePath)).toBe(buttonFiles[0].content);
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies)
                .toEqual(pending ? buttonItem.dependencies : undefined);
            expect(install).toHaveBeenCalledTimes(installed ? 1 : 0);
            await transaction.commit();
            expect(await transaction.hasProjectWriteLock()).toBe(false);
            if (pending) {
                const retry = await engine.execute(await engine.planUpdate({ components: ['button'] }));
                expect(retry.dependencies.status).toBe('installed');
                expect(retry.filesWritten).toEqual([]);
                expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies).toBeUndefined();
            }
        } finally {
            install.mockRestore();
        }
    });

    it('execute should preserve rollback failure paths and the original CliError cause', async () => {
        const targetFilePath: string = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        const secondTargetFilePath: string = path.join(projectCwd, 'src/components/ui/button/button-helper.ts');
        await fs.ensureDir(path.dirname(targetFilePath));
        await fs.writeFile(targetFilePath, '<template><button>My Button</button></template>\n');
        await fs.writeFile(secondTargetFilePath, 'export const label = "My Button";\n');

        const context: ProjectContext = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);
        const engine: ComponentMutationEngine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'], overwrite: true });
        const failedRollbackPath: string = path.resolve(secondTargetFilePath);
        plan.files.push({
            componentName: 'button',
            filePath: secondTargetFilePath,
            action: 'overwrite',
            sourceContent: 'export const label = "Upstream Button";\n',
            mergedContent: 'export const label = "Upstream Button";\n',
        });
        const originalCopy: typeof fs.copy = fs.copy.bind(fs);
        let shouldFailRollback: boolean = true;
        vi.spyOn(fs, 'copy').mockImplementation(async (source, destination, options) => {
            if (shouldFailRollback && path.resolve(destination) === failedRollbackPath) {
                shouldFailRollback = false;
                throw new Error('injected rollback failure');
            }
            return originalCopy(source, destination, options);
        });

        const underlyingCause: Error = new Error('callback cause');
        const originalError: CliError = new CliError('file callback failed', {
            code: 'WRITE_FAILED',
            exitCode: 7,
            cause: underlyingCause,
        });
        let caughtError: unknown;
        try {
            await engine.execute(plan, {
                skipDependencies: true,
                callbacks: {
                    onFileWritten: (info: { component: string; filePath: string; action: string }): void => {
                        if (info.filePath === secondTargetFilePath) {
                            throw originalError;
                        }
                    },
                },
            });
        } catch (error: unknown) {
            caughtError = error;
        }

        expect(caughtError).toBeInstanceOf(CliError);
        const rollbackError: CliError = caughtError as CliError;
        expect(rollbackError.code).toBe('WRITE_FAILED');
        expect(rollbackError.exitCode).toBe(7);
        expect(rollbackError.message).toContain('rollback was incomplete');
        expect(rollbackError.message).toContain(failedRollbackPath);
        expect(rollbackError.message).toContain('file callback failed');
        expect((rollbackError as Error & { cause?: unknown }).cause).toBe(originalError);
        expect(((rollbackError as Error & { cause?: unknown }).cause as Error & { cause?: unknown }).cause).toBe(underlyingCause);
        expect(rollbackError).toMatchObject({ committed: false, rollbackFailures: [failedRollbackPath] });
        expect(await fs.readFile(targetFilePath, 'utf-8')).toBe('<template><button>My Button</button></template>\n');
        expect(await fs.readFile(secondTargetFilePath, 'utf-8')).toBe('export const label = "Upstream Button";\n');
        expect(await fs.pathExists(failedRollbackPath)).toBe(true);
        const { transaction } = rollbackError as CliError & { transaction: FileTransaction };
        expect(await transaction.rollback()).toEqual([]);
        expect(await transaction.hasProjectWriteLock()).toBe(false);
        expect(await fs.readFile(secondTargetFilePath, 'utf-8')).toBe('export const label = "My Button";\n');
    });

    it('execute should return dependency failure after onDependencyStart throws while retaining committed files', async () => {
        const context: ProjectContext = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);
        const engine: ComponentMutationEngine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });
        const callbackError: Error = new Error('dependency callback failed');

        const result = await engine.execute(plan, {
            callbacks: {
                onDependencyStart: (): void => {
                    throw callbackError;
                },
            },
        });

        expect(result.succeeded).toEqual(['button']);
        expect(result.manifestUpdated).toBe(true);
        expect(result.dependencies).toEqual({
            status: 'failed',
            packages: ['clsx', 'tailwind-merge'],
            error: 'dependency callback failed',
        });
        expect(result.stats.createdFiles).toBe(1);
        expect(await fs.pathExists(path.join(projectCwd, 'src/components/ui/button/Button.vue'))).toBe(true);
        expect(await fs.pathExists(path.join(projectCwd, '.brutx/manifest.json'))).toBe(true);
    });

    it('execute should return dependency failure after topology resolution throws while retaining committed files', async () => {
        const context: ProjectContext = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        vi.spyOn(WorkspaceTopologyEngine, 'resolveTopology').mockRejectedValueOnce(new Error('workspace scan failed'));

        const engine: ComponentMutationEngine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });
        const dependencyStart = vi.fn();

        const result = await engine.execute(plan, {
            callbacks: { onDependencyStart: dependencyStart },
        });

        expect(dependencyStart).toHaveBeenCalledWith(['clsx', 'tailwind-merge']);
        expect(result.succeeded).toEqual(['button']);
        expect(result.manifestUpdated).toBe(true);
        expect(result.dependencies).toEqual({
            status: 'failed',
            packages: ['clsx', 'tailwind-merge'],
            error: 'workspace scan failed',
        });
        expect(result.stats.createdFiles).toBe(1);
        expect(await fs.pathExists(path.join(projectCwd, 'src/components/ui/button/Button.vue'))).toBe(true);
        expect(await fs.pathExists(path.join(projectCwd, '.brutx/manifest.json'))).toBe(true);
    });

    it('execute should include a manual dependency command when installation fails after topology resolution', async () => {
        const context: ProjectContext = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        vi.spyOn(WorkspaceTopologyEngine, 'resolveTopology').mockResolvedValueOnce({
            workspaceRoot: projectCwd,
            packageManager: 'pnpm',
            isMonorepo: false,
            packages: new Map(),
        });
        const manualCommand: string = 'pnpm add clsx tailwind-merge';
        const manualCommandSpy = vi.spyOn(PackageManagerAdapter, 'getManualInstallCommand').mockReturnValueOnce(manualCommand);
        vi.spyOn(PackageManagerAdapter, 'executeInstall').mockRejectedValueOnce(new Error('package manager failed'));

        const engine: ComponentMutationEngine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });
        const result = await engine.execute(plan);

        expect(result.dependencies).toEqual({
            status: 'failed',
            packages: ['clsx', 'tailwind-merge'],
            manualCommand,
            error: 'package manager failed',
        });
        expect(manualCommandSpy).toHaveBeenCalledWith(expect.objectContaining({
            command: 'pnpm', args: ['add', '--', 'clsx', 'tailwind-merge'], cwd: projectCwd,
        }));
        expect(result.succeeded).toEqual(['button']);
        expect(result.manifestUpdated).toBe(true);
        expect(await fs.pathExists(path.join(projectCwd, 'src/components/ui/button/Button.vue'))).toBe(true);
    });

    it('keeps an installed dependency and its dependent unchanged while a required local file is pending', async () => {
        const card = { ...buttonFiles[0], path: 'components/ui/card/Card.vue' };
        const ready = { ...buttonFiles[0], path: 'components/ui/button/ready.ts', content: 'export const ready = true;\n' };
        const items = [makeComponentItem('card', [card]), makeComponentItem('button', [...buttonFiles, ready])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const readyPath = await context.resolveTargetPath(ready.path);
        const local = 'export const myLocalHelper = true;\n';
        await fs.ensureDir(path.dirname(readyPath));
        await fs.writeFile(readyPath, local);
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const executeOptions = { skipDependencies: true };
        const added = await engine.execute(await engine.planInstall({ components: ['card', 'button'] }), executeOptions);
        expect(added.partial).toEqual([{ component: 'button', pendingFiles: [context.toRelativePosixPath(readyPath)] }]);

        items[0] = { ...makeComponentItem('card', [{
            ...card,
            content: "<script setup>import { ready } from '../button/ready'</script>\n<template>{{ ready }}</template>\n",
        }]), registryDependencies: ['button'] };
        const previous = await readManifest(projectCwd, fs);
        await expect(engine.planUpdate({ components: ['card'] })).rejects.toThrow('Required component "button" has unresolved files');
        expect(await readManifest(projectCwd, fs)).toEqual(previous);
        expect(await fs.readFile(readyPath, 'utf-8')).toBe(local);

        const recovered = await engine.execute(await engine.planUpdate({
            components: ['card'], conflictStrategy: 'theirs',
        }), executeOptions);
        expect(recovered.succeeded).toEqual(['button', 'card']);
        expect(await fs.readFile(readyPath, 'utf-8')).toBe(ready.content);
        expect((await readManifest(projectCwd, fs))?.components.button.pendingFiles).toBeUndefined();
    });

    it.each([false, true])('retains retry state after a dependency status write fails (partial installation: %s)', async partial => {
        const workspaceRoot = path.dirname(projectCwd);
        const callerRoot = path.join(workspaceRoot, 'caller');
        const workspaceConfig = path.join(workspaceRoot, 'pnpm-workspace.yaml');
        await fs.writeFile(workspaceConfig, 'packages: [test-app, caller]\n');
        await fs.writeJson(path.join(callerRoot, 'package.json'), { name: 'caller' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const topology = await WorkspaceTopologyEngine.resolveTopology(workspaceRoot, fs, { fresh: true });
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const targets = [
            { packageRoot: projectCwd, packageName: 'test-app' },
            { packageRoot: callerRoot, packageName: 'caller' },
        ];
        const components = ['button'];
        const componentPath = await context.resolveTargetPath(buttonFiles[0].path);
        const manifestPath = getManifestPath(projectCwd);
        const packagePath = path.join(projectCwd, 'package.json');
        let failStatusWrite = false;
        let failCallerInstall = partial;
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockReset().mockImplementation(async ({ cwd }) => {
            if (cwd === callerRoot && failCallerInstall) throw new Error('caller install failed');
            if (cwd === projectCwd) {
                const data = await fs.readJson<{ dependencies: Record<string, string> }>(packagePath);
                Object.assign(data.dependencies, { clsx: '2.1.1', 'tailwind-merge': '2.6.0' });
                await fs.writeJson(packagePath, data);
            }
            failStatusWrite = true;
        });
        const originalWrite = fs.writeJson.bind(fs);
        const write = vi.spyOn(fs, 'writeJson').mockImplementation(async (target, value, options) => {
            if (path.basename(target) === path.basename(manifestPath) && failStatusWrite) {
                expect(target).not.toBe(manifestPath);
                await fs.writeFile(target, '{');
                const published = await readManifest(projectCwd, fs);
                expect(published?.components.button.pendingNpmDependencyTargets).toEqual(
                    Object.fromEntries(buttonItem.dependencies.map(dependency => [dependency, ['test-app', 'caller']])),
                );
                failStatusWrite = false;
                throw new Error('dependency status write failed');
            }
            await originalWrite(target, value, options);
        });
        try {
            const plan = await engine.planInstall({ components });
            const execution = engine.execute(plan, { dependencyInstallation: { topology, targets } });
            await expect(execution).rejects.toThrow(/Component files were applied.*dependency status write failed/);
            if (partial) await expect(execution).rejects.toThrow('caller install failed');
            expect(install.mock.calls.map(([spec]) => spec.cwd)).toEqual([projectCwd, callerRoot]);
            expect(await fs.readFile(componentPath)).toBe(buttonFiles[0].content);
            expect((await fs.readJson<{ dependencies: Record<string, string> }>(packagePath)).dependencies.clsx).toBe('2.1.1');
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets).toEqual(
                Object.fromEntries(buttonItem.dependencies.map(dependency => [dependency, ['test-app', 'caller']])),
            );

            write.mockRestore();
            install.mockClear();
            failCallerInstall = false;
            const retry = await engine.execute(await engine.planUpdate({ components }));
            expect(retry.dependencies.status).toBe('installed');
            expect(retry.filesWritten).toEqual([]);
            expect(install.mock.calls.map(([spec]) => spec.cwd)).toEqual([projectCwd, callerRoot]);
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies).toBeUndefined();
        } finally {
            write.mockRestore();
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it('checks the dependency plan under the project lock before running the package manager', async () => {
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const components = ['button'];
        const plan = await engine.planInstall({ components });
        const componentTransaction = context.createTransaction();
        const commit = componentTransaction.commit.bind(componentTransaction);
        vi.spyOn(componentTransaction, 'commit').mockImplementationOnce(async () => {
            await commit();
            await removeInstalledComponents(projectCwd, components, {}, fs);
        });
        const createTransaction = vi.spyOn(context, 'createTransaction').mockReturnValueOnce(componentTransaction);
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockReset().mockResolvedValue(undefined);
        try {
            await expect(engine.execute(plan)).rejects.toThrow(/Component files were applied.*Installed component "button" changed/);
            expect(install).not.toHaveBeenCalled();
            expect((await readManifest(projectCwd, fs))?.components.button).toBeUndefined();
        } finally {
            install.mockRestore();
            createTransaction.mockRestore();
        }
    });

    it('keeps the recorded workspace destination when it changes before installation', async () => {
        const workspaceRoot = path.dirname(projectCwd);
        const callerRoot = path.join(workspaceRoot, 'caller');
        const callerPackage = path.join(callerRoot, 'package.json');
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [test-app, caller]\n');
        await fs.writeJson(callerPackage, { name: 'caller' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const topology = await WorkspaceTopologyEngine.resolveTopology(workspaceRoot, fs, { fresh: true });
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });
        const componentTransaction = context.createTransaction();
        const commit = componentTransaction.commit.bind(componentTransaction);
        vi.spyOn(componentTransaction, 'commit').mockImplementationOnce(async () => {
            await commit();
            await fs.writeJson(callerPackage, { name: 'renamed-caller' });
        });
        const createTransaction = vi.spyOn(context, 'createTransaction').mockReturnValueOnce(componentTransaction);
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockReset().mockResolvedValue(undefined);
        try {
            await expect(engine.execute(plan, {
                dependencyInstallation: { topology, targets: [{ packageRoot: callerRoot, packageName: 'caller' }] },
            })).rejects.toThrow('Workspace dependency targets changed before installation.');
            expect(install).not.toHaveBeenCalled();
            expect((await readManifest(projectCwd, fs))?.components.button.npmDependencyTargets)
                .toEqual([{ path: 'caller', packageName: 'caller' }]);
        } finally {
            install.mockRestore();
            createTransaction.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it('rolls back component files when committing the pending state fails', async () => {
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });
        const componentPath = await context.resolveTargetPath(buttonFiles[0].path);
        const componentTransaction = context.createTransaction();
        vi.spyOn(componentTransaction, 'commit').mockRejectedValueOnce(new Error('component commit failed'));
        const createTransaction = vi.spyOn(context, 'createTransaction').mockReturnValueOnce(componentTransaction);
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockReset().mockResolvedValue(undefined);
        try {
            await expect(engine.execute(plan)).rejects.toThrow(/rollback completed.*component commit failed/);
            expect(install).not.toHaveBeenCalled();
            expect(await fs.pathExists(componentPath)).toBe(false);
            expect(await readManifest(projectCwd, fs)).toBeNull();
        } finally {
            install.mockRestore();
            createTransaction.mockRestore();
        }
    });

    it('serializes a pending npm retry against plans created before it completed', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall')
            .mockClear()
            .mockRejectedValueOnce(new Error('install interrupted'))
            .mockResolvedValue(undefined);
        try {
            const engine = new ComponentMutationEngine(context);
            const added = await engine.execute(await engine.planInstall({ components: ['button'] }));
            expect(added.dependencies.status).toBe('failed');
            const pending = (await readManifest(projectCwd, fs))?.components.button;
            expect(pending?.pendingNpmDependencies).toEqual(buttonItem.dependencies);
            expect(pending?.pendingNpmDependencyTargets).toBeUndefined();
            expect(pending?.npmDependencyWorkspace).toBeUndefined();

            const retry = await engine.planUpdate({ components: ['button'] });
            expect(retry.npmDependencies).toEqual(buttonItem.dependencies);
            expect((await engine.execute(retry)).filesWritten).toEqual([]);
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies).toBeUndefined();
            await expect(engine.execute(retry)).rejects.toThrow('changed during merge planning');
            expect(install).toHaveBeenCalledTimes(2);
            expect(install).toHaveBeenLastCalledWith(expect.objectContaining({ cwd: projectCwd }));
        } finally {
            install.mockRestore();
        }
    });

    it.each(['named root', 'unnamed root', 'paths requiring registration'] as const)(
        'routes pending dependencies from a default workspace install with %s',
        async scenario => {
            const workspaceRoot = path.dirname(projectCwd);
            await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [test-app]\n');
            const rootPackageName = scenario === 'unnamed root' ? undefined : 'outer';
            await fs.writeJson(path.join(workspaceRoot, 'package.json'), { name: rootPackageName, private: true });
            const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
            const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
            WorkspaceTopologyEngine.clearCache();
            const context = await ProjectContext.load(projectCwd, { fs });
            setupMockRegistry(context, [buttonItem]);
            const engine = new ComponentMutationEngine(context);
            const topology = await WorkspaceTopologyEngine.resolveTopology(workspaceRoot, fs);
            const identity = { path: '..', ...(rootPackageName ? { packageName: rootPackageName } : {}) };
            const targets = [{ path: 'test-app', packageName: 'test-app' }];
            const install = vi.spyOn(PackageManagerAdapter, 'executeInstall')
                .mockImplementationOnce(async () => {
                    const pending = (await readManifest(projectCwd, fs))?.components.button;
                    expect(pending?.npmDependencyWorkspace).toEqual({ ...identity, pendingOnly: true });
                    expect(pending?.npmDependencyTargets).toEqual(targets);
                    throw new Error('install interrupted');
                })
                .mockResolvedValue(undefined);
            try {
                const components = ['button'];
                const added = await engine.execute(await engine.planInstall({ components }));
                expect(added.dependencies.status).toBe('failed');
                expect(added.dependencies.error).toContain('install interrupted');
                const manifest = (await readManifest(projectCwd, fs))!;
                const pending = manifest.components.button;
                expect(pending.pendingNpmDependencyTargets).toEqual(
                    Object.fromEntries(buttonItem.dependencies.map(dependency => [dependency, ['test-app']])),
                );

                await fs.writeFile(path.join(projectCwd, 'pnpm-workspace.yaml'), 'packages: [test-app]\n');
                await fs.writeJson(path.join(projectCwd, 'test-app', 'package.json'), { name: 'test-app' });
                if (scenario === 'paths requiring registration') {
                    const pathsOnly = { ...pending };
                    delete pathsOnly.npmDependencyWorkspace;
                    delete pathsOnly.npmDependencyTargets;
                    await fs.writeJson(getManifestPath(projectCwd), { ...manifest, components: { button: pathsOnly } });
                    const nestedTopology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs);
                    const implicitOptions = [
                        {},
                        {
                            dependencyInstallation: {
                                topology: nestedTopology,
                                targets: [{ packageRoot: path.join(projectCwd, 'test-app'), packageName: 'test-app' }],
                                allowPendingRegistration: false,
                            },
                        },
                    ];
                    for (const options of implicitOptions) {
                        const blocked = await engine.execute(await engine.planUpdate({ components }), options);
                        expect(blocked.dependencies).toMatchObject({
                            status: 'failed',
                            error: expect.stringContaining('Select the intended workspace and package explicitly'),
                        });
                    }
                    expect(install).toHaveBeenCalledTimes(1);
                    expect((await readManifest(projectCwd, fs))?.components.button).toEqual(pathsOnly);
                }

                const retry = await engine.execute(await engine.planUpdate({ components }), scenario === 'paths requiring registration'
                    ? { dependencyInstallation: { topology, targets: [{ packageRoot: projectCwd, packageName: 'test-app' }] } }
                    : {});
                expect(retry.dependencies.status).toBe('installed');
                expect(install).toHaveBeenLastCalledWith({
                    command: 'pnpm', args: ['add', '--', ...buttonItem.dependencies], cwd: projectCwd, pnpmWorkspaceRoot: workspaceRoot,
                });
                const recovered = (await readManifest(projectCwd, fs))?.components.button;
                expect(recovered?.pendingNpmDependencies).toBeUndefined();
                if (scenario === 'paths requiring registration') expect(recovered?.npmDependencyWorkspace).toEqual(identity);
                else expect(recovered?.npmDependencyWorkspace).toBeUndefined();
            } finally {
                install.mockRestore();
                WorkspaceTopologyEngine.clearCache();
            }
        },
    );

    it.each(['add', 'update'])('retries only the pending workspace destination through %s', async command => {
        const workspaceRoot = path.resolve(projectCwd, '..');
        const callerRoot = path.join(workspaceRoot, 'caller');
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages:\n  - test-app\n  - caller\n');
        await fs.writeJson(path.join(callerRoot, 'package.json'), { name: 'caller' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        WorkspaceTopologyEngine.clearCache();
        const topology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs);
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const installation = {
            topology,
            targets: [
                { packageRoot: projectCwd, packageName: 'test-app' },
                { packageRoot: callerRoot, packageName: 'caller' },
            ],
        };
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockReset()
            .mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(new Error('caller installation failed'))
            .mockResolvedValueOnce(undefined);
        try {
            const components = [buttonItem.name];
            const added = await engine.execute(await engine.planInstall({ components }), { dependencyInstallation: installation });
            expect(added.dependencies.status).toBe('failed');
            expect(added.dependencies.manualCommand).toContain(callerRoot);
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets)
                .toEqual(Object.fromEntries(buttonItem.dependencies.map(dependency => [dependency, ['caller']])));

            const next = command === 'add'
                ? await engine.execute(await engine.planInstall({ components }), { dependencyInstallation: installation })
                : await engine.execute(await engine.planUpdate({ components }));
            expect(next.dependencies.status).toBe('installed');
            expect(install.mock.calls.map(([spec]) => path.relative(workspaceRoot, spec.cwd))).toEqual(['test-app', 'caller', 'caller']);
            const entry = (await readManifest(projectCwd, fs))?.components.button;
            expect(entry?.npmDependencyTargets).toEqual([
                { path: 'test-app', packageName: 'test-app' },
                { path: 'caller', packageName: 'caller' },
            ]);
            expect(entry?.pendingNpmDependencies).toBeUndefined();
            expect(entry?.pendingNpmDependencyTargets).toBeUndefined();
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it.each(['installed', 'pending', 'removed'])('registers a second caller when the first caller is %s', async firstCaller => {
        const workspaceRoot = path.resolve(projectCwd, '..');
        const first = { packageRoot: path.join(workspaceRoot, 'caller-a'), packageName: 'caller-a' };
        const second = { packageRoot: path.join(workspaceRoot, 'caller-b'), packageName: 'caller-b' };
        const workspaceConfig = path.join(workspaceRoot, 'pnpm-workspace.yaml');
        const originalMembers = 'packages: [test-app, caller-a, caller-b]\n';
        await fs.writeFile(workspaceConfig, originalMembers);
        await fs.writeJson(path.join(first.packageRoot, 'package.json'), { name: first.packageName });
        await fs.writeJson(path.join(second.packageRoot, 'package.json'), { name: second.packageName });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        WorkspaceTopologyEngine.clearCache();
        const topology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs);
        const context = await ProjectContext.load(projectCwd, { fs });
        const items = [buttonItem];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear().mockResolvedValue(undefined);
        const components = ['button'];
        const dependenciesFor = (name: string) => install.mock.calls.filter(([spec]) => spec.cwd === path.join(workspaceRoot, name)).map(([spec]) => spec.args.slice(2));
        try {
            if (firstCaller !== 'installed') install.mockRejectedValueOnce(new Error('interrupted'));
            await engine.execute(await engine.planInstall({ components }), { dependencyInstallation: { topology, targets: [first] } });
            expect(dependenciesFor('caller-a')).toEqual([buttonItem.dependencies]);
            install.mockClear();
            if (firstCaller === 'removed') await fs.writeFile(workspaceConfig, 'packages: [test-app, caller-b]\n');

            const targets = firstCaller === 'installed' ? [first, second] : [second];
            const secondOptions = { dependencyInstallation: { topology, targets } };
            const add = await engine.planInstall({ components });
            const preview = await engine.execute(add, { ...secondOptions, dryRun: true });
            expect(preview.dependencies.plannedCommands).toEqual([
                ...(firstCaller === 'pending' ? [expect.stringContaining(first.packageRoot)] : []),
                expect.stringContaining(second.packageRoot),
            ]);
            expect((await readManifest(projectCwd, fs))?.components.button.npmDependencyTargets).toEqual([
                { path: first.packageName, packageName: first.packageName },
            ]);
            const added = await engine.execute(add, secondOptions);
            expect(added.filesWritten).toEqual([]);
            expect(added.dependencies.status).toBe(firstCaller === 'removed' ? 'failed' : 'installed');
            expect(dependenciesFor('caller-a')).toEqual(firstCaller === 'pending' ? [buttonItem.dependencies] : []);
            expect(dependenciesFor('caller-b')).toEqual([buttonItem.dependencies]);
            const registered = [
                { path: first.packageName, packageName: first.packageName },
                { path: second.packageName, packageName: second.packageName },
            ];
            expect((await readManifest(projectCwd, fs))?.components.button.npmDependencyTargets).toEqual(registered);
            install.mockClear();

            const extraDependency = 'third-party-extra';
            items[0] = { ...buttonItem, dependencies: [...buttonItem.dependencies, extraDependency] };
            const updated = await engine.execute(await engine.planUpdate({ components }));
            expect(updated.dependencies.status).toBe(firstCaller === 'removed' ? 'failed' : 'installed');
            expect(dependenciesFor('caller-a')).toEqual(firstCaller === 'removed' ? [] : [[extraDependency]]);
            expect(dependenciesFor('caller-b')).toEqual([[extraDependency]]);
            expect(dependenciesFor('test-app')).toEqual([]);

            if (firstCaller === 'removed') {
                expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets).toEqual(
                    Object.fromEntries(items[0].dependencies.map(dependency => [dependency, ['caller-a']])),
                );
                install.mockClear();
                await fs.writeFile(workspaceConfig, originalMembers);
                const retry = await engine.execute(await engine.planUpdate({ components }));
                expect(retry.dependencies.status).toBe('installed');
                expect(dependenciesFor('caller-a')).toEqual([[...buttonItem.dependencies, extraDependency]]);
                expect(dependenciesFor('caller-b')).toEqual([]);
            }
            const entry = (await readManifest(projectCwd, fs))?.components.button;
            expect(entry?.npmDependencyTargets).toEqual(registered);
            expect(entry?.pendingNpmDependencies).toBeUndefined();
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it.each(['named', 'unnamed', 'incomplete'])('resolves the %s workspace root by its recorded identity', async identity => {
        const workspaceRoot = path.resolve(projectCwd, '..');
        const rootPackage = path.join(workspaceRoot, 'package.json');
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [test-app]\n');
        await fs.writeJson(rootPackage, identity === 'unnamed' ? { private: true } : { name: 'workspace' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        WorkspaceTopologyEngine.clearCache();
        const topology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs);
        const context = await ProjectContext.load(projectCwd, { fs });
        const items = [buttonItem];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear().mockResolvedValue(undefined);
        const components = ['button'];
        try {
            await engine.execute(await engine.planInstall({ components }), {
                dependencyInstallation: { topology, targets: [{ packageRoot: workspaceRoot }] },
            });
            const manifest = (await readManifest(projectCwd, fs))!;
            expect(manifest.components.button.npmDependencyTargets).toEqual(
                identity === 'unnamed' ? [{ path: '.' }] : [{ path: '.', packageName: 'workspace' }],
            );
            expect(install).toHaveBeenCalledWith({
                command: 'pnpm', args: ['add', '--workspace-root', '--', ...buttonItem.dependencies],
                cwd: workspaceRoot, pnpmWorkspaceRoot: workspaceRoot,
            });
            install.mockClear();
            if (identity === 'incomplete') {
                manifest.components.button.npmDependencyTargets = [{ path: '.' }];
                await fs.writeJson(getManifestPath(projectCwd), manifest);
                await expect(engine.planUpdate({ components })).rejects.toThrow(/set the root target's "packageName"/);
                expect(install).not.toHaveBeenCalled();
                return;
            }
            if (identity === 'named') await fs.writeJson(rootPackage, { name: 'renamed-workspace' });

            const dependency = 'root-extra';
            items[0] = { ...buttonItem, dependencies: [...buttonItem.dependencies, dependency] };
            const updated = await engine.execute(await engine.planUpdate({ components }));
            if (identity === 'named') {
                expect(updated.dependencies).toMatchObject({ status: 'failed', error: expect.stringContaining(`Recorded dependency workspace "${workspaceRoot}" for "workspace"`) });
                expect(install).not.toHaveBeenCalled();
                expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets).toEqual({ [dependency]: ['.'] });
            } else {
                expect(updated.dependencies.status).toBe('installed');
                expect(install).toHaveBeenCalledWith({
                    command: 'pnpm', args: ['add', '--workspace-root', '--', dependency],
                    cwd: workspaceRoot, pnpmWorkspaceRoot: workspaceRoot,
                });
            }
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it.each(['recorded', 'incomplete', 'missing'])('recovers a %s workspace from inside a nested project', async identity => {
        const workspaceRoot = path.dirname(projectCwd);
        const workspaceFile = path.join(workspaceRoot, 'pnpm-workspace.yaml');
        const nestedConfig = path.join(projectCwd, 'pnpm-workspace.yaml');
        const decoy = path.join(projectCwd, 'test-app');
        await fs.writeFile(workspaceFile, 'packages: [test-app]\n');
        await fs.writeJson(path.join(workspaceRoot, 'package.json'), { name: 'outer' });
        await fs.writeFile(nestedConfig, 'packages: [test-app]\n');
        await fs.writeJson(path.join(decoy, 'package.json'), { name: 'test-app' });

        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        WorkspaceTopologyEngine.clearCache();
        const topology = await WorkspaceTopologyEngine.resolveTopology(workspaceRoot, fs);
        const context = await ProjectContext.load(projectCwd, { fs });
        const items = [buttonItem];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear().mockResolvedValue(undefined);
        try {
            const components = ['button'];
            await engine.execute(await engine.planInstall({ components }), {
                dependencyInstallation: { topology, targets: [{ packageRoot: projectCwd, packageName: 'test-app' }] },
            });
            const manifest = (await readManifest(projectCwd, fs))!;
            const recordedRoot = { path: '..', packageName: 'outer' };
            expect(manifest.components.button.npmDependencyWorkspace).toEqual(recordedRoot);
            if (identity === 'incomplete') {
                delete manifest.components.button.npmDependencyWorkspace;
                await fs.writeJson(getManifestPath(projectCwd), manifest);
            }
            if (identity === 'missing') await fs.remove(workspaceFile);
            install.mockClear();

            const dependency = 'nested-extra';
            items[0] = { ...buttonItem, dependencies: [...buttonItem.dependencies, dependency] };
            if (identity === 'incomplete') {
                await expect(engine.planUpdate({ components })).rejects.toThrow(/restore "npmDependencyWorkspace"/);
                expect(await fs.readJson(getManifestPath(projectCwd))).toEqual(manifest);
                expect(install).not.toHaveBeenCalled();
                return;
            }
            const plan = await engine.planUpdate({ components });
            const preview = await engine.execute(plan, { dryRun: true });
            expect(await readManifest(projectCwd, fs)).toEqual(manifest);
            expect(install).not.toHaveBeenCalled();
            let updated = await engine.execute(plan);
            if (identity === 'missing') {
                expect(preview.dependencies.error).toMatch(/Recorded dependency workspace .* is unavailable/);
                expect(updated.dependencies.status).toBe('failed');
                expect(install).not.toHaveBeenCalled();
                expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets).toEqual({ [dependency]: ['test-app'] });
                await fs.writeFile(workspaceFile, 'packages: [test-app]\n');
                updated = await engine.execute(await engine.planUpdate({ components }));
            } else {
                expect(preview.dependencies.plannedCommands).toEqual([expect.stringContaining(projectCwd)]);
            }
            expect(updated.dependencies.status).toBe('installed');
            expect(install).toHaveBeenCalledExactlyOnceWith({
                command: 'pnpm', args: ['add', '--', dependency], cwd: projectCwd, pnpmWorkspaceRoot: workspaceRoot,
            });
            const entry = (await readManifest(projectCwd, fs))?.components.button;
            expect(entry?.npmDependencyWorkspace).toEqual(recordedRoot);
            expect(entry?.pendingNpmDependencyTargets).toBeUndefined();
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it('records completed dependency targets and stops the batch when interrupted', async () => {
        const workspaceRoot = path.dirname(projectCwd);
        const callerRoot = path.join(workspaceRoot, 'caller');
        const otherRoot = path.join(workspaceRoot, 'other');
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [test-app, caller, other]\n');
        await fs.writeJson(path.join(callerRoot, 'package.json'), { name: 'caller' });
        await fs.writeJson(path.join(otherRoot, 'package.json'), { name: 'other' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const topology = await WorkspaceTopologyEngine.resolveTopology(workspaceRoot, fs, { fresh: true });
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context);
        const engine = new ComponentMutationEngine(context);
        const components = ['button'];
        const targets = [
            { packageRoot: projectCwd, packageName: 'test-app' },
            { packageRoot: callerRoot, packageName: 'caller' },
            { packageRoot: otherRoot, packageName: 'other' },
        ];
        const interrupted = new OperationCancelled('SIGTERM');
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall')
            .mockResolvedValue(undefined)
            .mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(interrupted);
        try {
            const plan = await engine.planInstall({ components });
            const action = withOperationCancellation(() => engine.execute(plan, {
                dependencyInstallation: { topology, targets },
            }));
            await expect(action).rejects.toBeInstanceOf(OperationCancelled);
            const failure: unknown = await action.catch((error: unknown) => error);
            expect(failure).toMatchObject({
                signal: 'SIGTERM',
                exitCode: interrupted.exitCode,
                cause: { committed: true, componentFilesCommitted: true, transaction: undefined },
            });
            expect(((failure as Error).cause as Error).cause).toBe(interrupted);
            expect(install.mock.calls.map(([spec]) => spec.cwd)).toEqual([projectCwd, callerRoot]);
            const entry = (await readManifest(projectCwd, fs))?.components.button;
            expect(entry?.pendingNpmDependencyTargets).toEqual(
                Object.fromEntries(buttonItem.dependencies.map(name => [name, ['caller', 'other']])),
            );

            install.mockClear();
            const result = await engine.execute(await engine.planUpdate({ components }));
            expect(install.mock.calls.map(([spec]) => spec.cwd)).toEqual([callerRoot, otherRoot]);
            expect(result.dependencies.status).toBe('installed');
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies).toBeUndefined();
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it.each(['between transactions', 'during dependency installation with cleanup failure', 'during dependency installation with successful cleanup'] as const)(
        'reports committed components and pending dependencies when interrupted %s',
        async (phase) => {
            const context = await ProjectContext.load(projectCwd, { fs });
            setupMockRegistry(context);
            const engine = new ComponentMutationEngine(context);
            const plan = await engine.planInstall({ components: ['button'] });
            const component = await context.resolveTargetPath(buttonFiles[0].path);
            const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
            const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockReset().mockResolvedValue(undefined);
            const betweenTransactions = phase === 'between transactions';
            const cleanupFailed = phase === 'during dependency installation with cleanup failure';
            const cleanupError = new Error('dependency transaction lock release failed');
            const originalRemove = fs.remove.bind(fs);
            const firstTransaction = context.createTransaction();
            const commit = firstTransaction.commit.bind(firstTransaction);
            vi.spyOn(context, 'createTransaction').mockReturnValueOnce(firstTransaction);
            vi.spyOn(firstTransaction, 'commit').mockImplementationOnce(async () => {
                await commit();
                if (betweenTransactions) process.emit('SIGINT');
            });
            let interruptRelease = false;
            vi.spyOn(fs, 'remove').mockImplementation(async (file, options) => {
                if (interruptRelease && path.basename(path.dirname(file)) === '.brutx-write.lock') {
                    interruptRelease = false;
                    throw cleanupError;
                }
                await originalRemove(file, options);
            });
            try {
                const action = withOperationCancellation(() => engine.execute(plan, {
                    callbacks: {
                        onDependencyStart: () => {
                            if (!betweenTransactions) {
                                interruptRelease = cleanupFailed;
                                process.emit('SIGINT');
                            }
                        },
                    },
                }));
                await expect(action).rejects.toBeInstanceOf(OperationCancelled);
                await expect(action).rejects.toMatchObject({
                    signal: 'SIGINT',
                    exitCode: new OperationCancelled('SIGINT').exitCode,
                    message: expect.stringMatching(/SIGINT.*Component files were committed.*pending dependencies/i),
                    cause: {
                        componentFilesCommitted: true,
                        committed: !betweenTransactions,
                        ...(cleanupFailed ? { cause: cleanupError, transaction: expect.anything() } : { transaction: undefined }),
                    },
                });
                expect(install).not.toHaveBeenCalled();
                expect(await fs.pathExists(component)).toBe(true);
                expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies).toEqual(buttonItem.dependencies);
                if (cleanupFailed) {
                    await expect(action).rejects.toThrow(cleanupError.message);
                    const failure: unknown = await action.catch((error: unknown) => error);
                    const { transaction } = (failure as Error).cause as { transaction: FileTransaction };
                    expect(await transaction.hasProjectWriteLock()).toBe(true);
                    await transaction.commit();
                }
                expect(await context.createTransaction().hasProjectWriteLock()).toBe(false);
            } finally {
                install.mockRestore();
            }
        },
    );

    it('keeps a renamed recorded member pending when an inner workspace has matching destinations', async () => {
        const workspaceRoot = path.dirname(projectCwd);
        const outerCaller = path.join(workspaceRoot, 'caller');
        const outerCatalog = path.join(workspaceRoot, 'pnpm-workspace.yaml');
        const innerCatalog = path.join(projectCwd, 'pnpm-workspace.yaml');
        const workspaceConfig = 'packages: [test-app, caller]\n';
        await fs.writeFile(outerCatalog, workspaceConfig);
        await fs.writeFile(innerCatalog, workspaceConfig);
        await fs.writeJson(path.join(workspaceRoot, 'package.json'), { name: 'outer' });
        await fs.writeJson(path.join(outerCaller, 'package.json'), { name: 'caller' });
        await fs.writeJson(path.join(projectCwd, 'test-app', 'package.json'), { name: 'test-app' });
        await fs.writeJson(path.join(projectCwd, 'caller', 'package.json'), { name: 'caller' });

        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const topology = await WorkspaceTopologyEngine.resolveTopology(workspaceRoot, fs, { fresh: true });
        const context = await ProjectContext.load(projectCwd, { fs });
        const items = [buttonItem];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear().mockResolvedValue(undefined);
        try {
            const components = ['button'];
            const targets = [
                { packageRoot: projectCwd, packageName: 'test-app' },
                { packageRoot: outerCaller, packageName: 'caller' },
            ];
            await engine.execute(await engine.planInstall({ components }), { dependencyInstallation: { topology, targets } });
            const manifest = (await readManifest(projectCwd, fs))!;
            await fs.writeJson(path.join(outerCaller, 'package.json'), { name: 'renamed-caller' });
            install.mockClear();

            const dependency = 'nested-extra';
            items[0] = { ...buttonItem, dependencies: [...buttonItem.dependencies, dependency] };
            const plan = await engine.planUpdate({ components });
            const preview = await engine.execute(plan, { dryRun: true });
            expect(await readManifest(projectCwd, fs)).toEqual(manifest);
            expect(install).not.toHaveBeenCalled();
            expect(preview.dependencies.error).toMatch(/destination "caller" for "caller" is unavailable/);
            expect(preview.dependencies.plannedCommands).toEqual([expect.stringContaining(projectCwd)]);

            const result = await engine.execute(plan);
            expect(result.dependencies).toMatchObject({ status: 'failed', error: preview.dependencies.error });
            expect(install).toHaveBeenCalledExactlyOnceWith({
                command: 'pnpm', args: ['add', '--', dependency], cwd: projectCwd, pnpmWorkspaceRoot: workspaceRoot,
            });
            const entry = (await readManifest(projectCwd, fs))?.components.button;
            expect(entry?.pendingNpmDependencyTargets).toEqual({ [dependency]: ['caller'] });
            expect(entry?.npmDependencyWorkspace).toEqual(manifest.components.button.npmDependencyWorkspace);
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it('batches a mixed update by recorded destinations and uses the default for unregistered entries', async () => {
        const workspaceRoot = path.resolve(projectCwd, '..');
        const callerRoot = path.join(workspaceRoot, 'caller');
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [test-app, caller]\n');
        await fs.writeJson(path.join(callerRoot, 'package.json'), { name: 'caller' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        WorkspaceTopologyEngine.clearCache();
        const topology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs);
        const context = await ProjectContext.load(projectCwd, { fs });
        const engine = new ComponentMutationEngine(context);
        const caller = { packageRoot: callerRoot, packageName: 'caller' };
        const target = { packageRoot: projectCwd, packageName: 'test-app' };
        const card = makeComponentItem('card', [{ ...buttonFiles[0], path: 'components/ui/card/Card.vue' }]);
        const badge = makeComponentItem('badge', [{ ...buttonFiles[0], path: 'components/ui/badge/Badge.vue' }]);
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear().mockResolvedValue(undefined);
        try {
            setupMockRegistry(context, [buttonItem]);
            await engine.execute(await engine.planInstall({ components: ['button'] }), {
                dependencyInstallation: { topology, targets: [caller] },
            });
            setupMockRegistry(context, [card]);
            await engine.execute(await engine.planInstall({ components: ['card'] }), {
                dependencyInstallation: { topology, targets: [target, caller] },
                skipDependencies: true,
            });
            setupMockRegistry(context, [badge]);
            await engine.execute(await engine.planInstall({ components: ['badge'] }), { skipDependencies: true });
            expect((await readManifest(projectCwd, fs))?.components.badge.npmDependencyTargets).toBeUndefined();
            install.mockClear();

            const sharedDependency = 'example-shared';
            const callerOnly = 'example-caller';
            const targetOnly = 'example-target';
            setupMockRegistry(context, [
                { ...buttonItem, dependencies: [...buttonItem.dependencies, sharedDependency, callerOnly] },
                { ...card, dependencies: [sharedDependency] },
                { ...badge, dependencies: [sharedDependency, targetOnly] },
            ]);
            const plan = await engine.planUpdate({ components: ['button', 'card', 'badge'] });
            const result = await engine.execute(plan);
            expect(result.dependencies.status).toBe('installed');
            const byDestination = new Map(install.mock.calls.map(([spec]) => [path.relative(workspaceRoot, spec.cwd), new Set(spec.args.slice(2))]));
            expect(install).toHaveBeenCalledTimes(2);
            expect(byDestination).toEqual(new Map([
                ['caller', new Set([sharedDependency, callerOnly])],
                ['test-app', new Set([sharedDependency, targetOnly])],
            ]));
            expect((await readManifest(projectCwd, fs))?.components.badge.npmDependencyTargets).toBeUndefined();
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it.each(['removed', 'moved', 'replaced'])('keeps a %s destination pending while completing the remaining route', async change => {
        const workspaceRoot = path.resolve(projectCwd, '..');
        const callerRoot = path.join(workspaceRoot, 'caller');
        const callerPackage = path.join(callerRoot, 'package.json');
        const workspaceConfig = path.join(workspaceRoot, 'pnpm-workspace.yaml');
        const workspaceMembers = 'packages: [test-app, caller, moved]\n';
        await fs.writeFile(workspaceConfig, workspaceMembers);
        await fs.writeJson(callerPackage, { name: 'caller' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        WorkspaceTopologyEngine.clearCache();
        const topology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs);
        const context = await ProjectContext.load(projectCwd, { fs });
        const engine = new ComponentMutationEngine(context);
        const items = [buttonItem];
        setupMockRegistry(context, items);
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear().mockResolvedValue(undefined);
        try {
            const components = ['button'];
            await engine.execute(await engine.planInstall({ components }), {
                dependencyInstallation: {
                    topology,
                    targets: [{ packageRoot: projectCwd, packageName: 'test-app' }, { packageRoot: callerRoot, packageName: 'caller' }],
                },
            });
            install.mockClear();

            if (change === 'replaced') await fs.writeJson(callerPackage, { name: 'replacement' });
            else await fs.writeFile(workspaceConfig, 'packages: [test-app, moved]\n');
            if (change === 'moved') await fs.writeJson(path.join(workspaceRoot, 'moved', 'package.json'), { name: 'caller' });

            const dependency = 'example-new';
            items[0] = { ...buttonItem, dependencies: [...buttonItem.dependencies, dependency] };
            const plan = await engine.planUpdate({ components });
            const before = await readManifest(projectCwd, fs);
            const preview = await engine.execute(plan, { dryRun: true });
            expect(preview.dependencies).toMatchObject({
                plannedCommands: [expect.stringContaining(projectCwd)],
                error: expect.stringContaining('Recorded workspace dependency destination "caller" for "caller" is unavailable'),
            });
            expect(await readManifest(projectCwd, fs)).toEqual(before);
            expect(install).not.toHaveBeenCalled();

            const result = await engine.execute(plan);
            expect(result.dependencies).toMatchObject({ status: 'failed', packages: [dependency], error: preview.dependencies.error });
            expect(install.mock.calls.map(([spec]) => path.relative(workspaceRoot, spec.cwd))).toEqual(['test-app']);
            const entry = (await readManifest(projectCwd, fs))?.components.button;
            expect(entry?.pendingNpmDependencyTargets).toEqual({ [dependency]: ['caller'] });
            expect(entry?.npmDependencyTargets).toEqual(before?.components.button.npmDependencyTargets);

            await fs.writeFile(workspaceConfig, workspaceMembers);
            await fs.writeJson(callerPackage, { name: 'caller' });
            const retry = await engine.execute(await engine.planUpdate({ components }));
            expect(retry.dependencies.status).toBe('installed');
            expect(install.mock.calls.map(([spec]) => path.relative(workspaceRoot, spec.cwd))).toEqual(['test-app', 'caller']);
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets).toBeUndefined();
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it('retries a temporarily unavailable selected member when its identity returns', async () => {
        const workspaceRoot = path.dirname(projectCwd);
        const callerRoot = path.join(workspaceRoot, 'caller');
        const callerManifest = path.join(callerRoot, 'package.json');
        await fs.writeJson(path.join(workspaceRoot, 'package.json'), { name: 'workspace' });
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [test-app, caller]\n');
        await fs.writeJson(callerManifest, { name: 'caller' });
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { TargetResolver } = await import('../src/lib/workspace/target-resolver.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const topology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs, { fresh: true });
        const target = TargetResolver.resolveTarget(projectCwd, undefined, topology);
        const selection = (selectedTopology: typeof topology) => ({
            topology: selectedTopology,
            targets: TargetResolver.resolveDependencyTargets(target, callerRoot, selectedTopology, 'both'),
            allowPendingRegistration: false,
        });
        const initialSelection = selection(topology);
        const context = await ProjectContext.load(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);
        const engine = new ComponentMutationEngine(context);
        const components = [buttonItem.name];
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear().mockResolvedValue(undefined);
        try {
            await fs.remove(callerManifest);
            const first = await engine.execute(await engine.planInstall({ components }), { dependencyInstallation: initialSelection });
            expect(first.dependencies).toMatchObject({
                status: 'failed',
                error: expect.stringContaining('destination "caller" for "caller" is unavailable'),
            });
            const entry = (await readManifest(projectCwd, fs))?.components.button;
            expect(entry?.npmDependencyWorkspace).toEqual({ path: '..', packageName: 'workspace' });
            expect(entry?.npmDependencyTargets).toEqual([
                { path: 'test-app', packageName: 'test-app' },
                { path: 'caller', packageName: 'caller' },
            ]);
            expect(entry?.pendingNpmDependencyTargets).toEqual(Object.fromEntries(buttonItem.dependencies.map(dependency => [dependency, ['caller']])));
            expect(install.mock.calls.map(([spec]) => spec.cwd)).toEqual([projectCwd]);
            install.mockClear();

            await fs.writeJson(callerManifest, { name: 'replacement' });
            const replacementTopology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs, { fresh: true });
            const replacement = await engine.execute(await engine.planInstall({ components }), { dependencyInstallation: selection(replacementTopology) });
            expect(replacement.dependencies.status).toBe('failed');
            expect(install).not.toHaveBeenCalled();
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets).toEqual(entry?.pendingNpmDependencyTargets);

            await fs.writeJson(callerManifest, { name: 'caller' });
            const restoredTopology = await WorkspaceTopologyEngine.resolveTopology(projectCwd, fs, { fresh: true });
            const retry = await engine.execute(await engine.planInstall({ components }), { dependencyInstallation: selection(restoredTopology) });
            expect(retry.dependencies.status).toBe('installed');
            expect(install.mock.calls.map(([spec]) => spec.cwd)).toEqual([callerRoot]);
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencyTargets).toBeUndefined();
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it('keeps dependencies pending when update runs in a nonmember project', async () => {
        const workspaceRoot = path.resolve(projectCwd, '..');
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: ["test-app", "!test-app"]\n');
        const { WorkspaceTopologyEngine } = await import('../src/lib/workspace/topology-engine.js');
        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        WorkspaceTopologyEngine.clearCache();
        const context = await ProjectContext.load(projectCwd, { fs });
        const items = [buttonItem];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        const components = [buttonItem.name];
        const install = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockClear();
        try {
            await engine.execute(await engine.planInstall({ components }), { skipDependencies: true });
            const newDependency = 'vue';
            items[0] = { ...buttonItem, dependencies: [...buttonItem.dependencies, newDependency] };
            const result = await engine.execute(await engine.planUpdate({ components }));
            expect(result.dependencies).toMatchObject({
                status: 'failed',
                packages: [newDependency],
                error: expect.stringContaining('does not belong to a workspace package'),
            });
            expect(install).not.toHaveBeenCalled();
            expect((await readManifest(projectCwd, fs))?.components.button.pendingNpmDependencies).toEqual([newDependency]);
        } finally {
            install.mockRestore();
            WorkspaceTopologyEngine.clearCache();
        }
    });

    it('syncs dependency declarations when a new version keeps the installed source files', async () => {
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const items = [buttonItem];
        setupMockRegistry(context, items);
        const engine = new ComponentMutationEngine(context);
        await engine.execute(await engine.planInstall({ components: ['button'] }), { skipDependencies: true });
        const badge = makeComponentItem('badge', [{ ...buttonFiles[0], path: 'components/ui/badge/Badge.vue' }]);
        items.push(badge);
        const version = '2.0.0';
        const specifier = `button@${version}`;
        const baseSource = 'https://registry.example.com';
        const item = { ...buttonItem, dependencies: ['clsx', 'vue'], registryDependencies: ['badge'] };
        const snapshot = { item, source: `${baseSource}/v${version}`, baseSource, version };
        const plan = await engine.planUpdate({ components: [specifier], registrySnapshots: new Map([[specifier, snapshot]]) });

        expect(plan.files).toEqual([expect.objectContaining({ componentName: 'badge', action: 'create' })]);
        expect(plan.npmDependencies).toEqual(['vue']);
        const result = await engine.execute(plan, { skipDependencies: true });
        expect(result.filesWritten).toEqual([await context.resolveTargetPath(badge.files[0].path)]);
        expect((await readManifest(projectCwd, fs))?.components.button).toMatchObject({
            version,
            dependencies: item.dependencies,
            registryDependencies: item.registryDependencies,
        });
    });

    it.each(['ours', 'theirs'] as const)('checks actual writes across hard-linked update targets with %s', async conflictStrategy => {
        const cwd = await disk.mkdtemp(path.join(tmpdir(), 'brutx-hard-linked-update-'));
        try {
            await disk.writeFile(path.join(cwd, 'tsconfig.json'), JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }));
            const context = await ProjectContext.load(cwd, { configOverride: sampleConfig });
            const components = ['button', 'card', 'badge'];
            const source = (label: string) => `export const label = ${JSON.stringify(label)};\n`;
            const files = components.map(name => ({
                path: `components/ui/${name}/index.ts`, type: 'registry:ui' as const, content: source('initial'),
            }));
            const items = components.map((name, index) => makeComponentItem(name, [files[index]]));
            setupMockRegistry(context, items);
            const engine = new ComponentMutationEngine(context);
            await engine.execute(await engine.planInstall({ components }), { skipDependencies: true });
            const [first, second, independent] = await Promise.all(files.map(file => context.resolveTargetPath(file.path)));
            await disk.unlink(second);
            await disk.link(first, second);
            const local = source('local');
            await disk.writeFile(first, local);
            const inode = (await disk.stat(first)).ino;
            const before = await readManifest(cwd);
            items.splice(0, items.length, ...components.map((name, index) =>
                makeComponentItem(name, [{ ...files[index], content: source(name) }]),
            ));

            const planning = engine.planUpdate({ components, conflictStrategy });
            if (conflictStrategy === 'ours') {
                const result = await engine.execute(await planning, { skipDependencies: true });
                expect(result.filesWritten).toEqual([independent]);
                expect(await disk.readFile(independent, 'utf-8')).toBe(source('badge'));
            } else {
                await expect(planning).rejects.toMatchObject({ code: 'ACTION_CONFLICT' });
                expect(await readManifest(cwd)).toEqual(before);
                expect(await disk.readFile(independent, 'utf-8')).toBe(files[0].content);
            }
            for (const linked of [first, second]) {
                expect(await disk.readFile(linked, 'utf-8')).toBe(local);
                expect((await disk.stat(linked)).ino).toBe(inode);
            }
        } finally {
            await disk.rm(cwd, { recursive: true, force: true });
        }
    });

    it('planUpdate and execute should handle 3-way merge correctly', async () => {
        const targetFilePath = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        await fs.ensureDir(path.dirname(targetFilePath));
        await fs.writeFile(targetFilePath, '<template><button class="btn my-custom">Button</button></template>\n');

        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const updatedButtonItem: RegistryItem = {
            ...buttonItem,
            files: [
                {
                    path: 'components/ui/button/Button.vue',
                    content: '<template><button class="btn new-upstream">Button</button></template>\n',
                    type: 'registry:ui',
                },
            ],
        };
        setupMockRegistry(context, [updatedButtonItem]);

        const { BaselineProvider } = await import('../src/lib/merge/baseline-provider.js');
        vi.spyOn(BaselineProvider.prototype, 'getComponentBaseline').mockResolvedValueOnce({
            componentName: 'button',
            status: 'registry-baseline',
            files: new Map([
                ['src/components/ui/button/Button.vue', '<template><button class="btn">Button</button></template>\n'],
            ]),
        });

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planUpdate({
            components: ['button'],
            conflictStrategy: 'markers',
        });

        expect(plan.items).toHaveLength(1);
        expect(plan.files[0].action).toBe('merge');

        const result = await engine.execute(plan, { skipDependencies: true });
        expect(result.partial).toEqual([{ component: 'button', pendingFiles: ['src/components/ui/button/Button.vue'] }]);
        expect(result.manifestUpdated).toBe(true);

        expect(result.conflicts).toHaveLength(1);
        expect(result.conflicts[0].component).toBe('button');
        expect(result.conflicts[0].conflictFiles).toContain(targetFilePath);

        const mergedContent = await fs.readFile(targetFilePath, 'utf-8');
        expect(mergedContent).toContain('<<<<<<<');
        expect(mergedContent).toContain('=======');
        expect(mergedContent).toContain('>>>>>>>');
    });

    it('keeps same-basename nested baselines distinct across sequential updates', async () => {
        const initialItem = makeComponentItem('widget', [
            { path: 'components/ui/widget/a/index.ts', content: 'export const a = "base-a";\n', type: 'registry:ui' },
            { path: 'components/ui/widget/b/index.ts', content: 'export const b = "base-b";\n', type: 'registry:ui' },
        ]);
        const registryItems = [initialItem];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, registryItems);
        const engine = new ComponentMutationEngine(context);

        await engine.execute(await engine.planInstall({ components: ['widget'] }), { skipDependencies: true });

        const fileA = path.join(projectCwd, 'src/components/ui/widget/a/index.ts');
        const fileB = path.join(projectCwd, 'src/components/ui/widget/b/index.ts');
        await fs.writeFile(fileA, 'export const a = "local-a";\n');

        registryItems[0] = makeComponentItem('widget', [
            { path: 'components/ui/widget/a/index.ts', content: 'export const a = "base-a";\n', type: 'registry:ui' },
            { path: 'components/ui/widget/b/index.ts', content: 'export const b = "remote-b2";\n', type: 'registry:ui' },
        ]);
        const updateV2 = await engine.planUpdate({ components: ['widget'], conflictStrategy: 'markers' });
        const resultV2 = await engine.execute(updateV2, { skipDependencies: true });

        expect(resultV2.conflicts).toEqual([]);
        expect(await fs.readFile(fileA, 'utf-8')).toBe('export const a = "local-a";\n');
        expect(await fs.readFile(fileB, 'utf-8')).toBe('export const b = "remote-b2";\n');

        registryItems[0] = makeComponentItem('widget', [
            { path: 'components/ui/widget/a/index.ts', content: 'export const a = "base-a";\n', type: 'registry:ui' },
            { path: 'components/ui/widget/b/index.ts', content: 'export const b = "remote-b3";\n', type: 'registry:ui' },
        ]);
        const updateV3 = await engine.planUpdate({ components: ['widget'], conflictStrategy: 'markers' });
        const resultV3 = await engine.execute(updateV3, { skipDependencies: true });

        expect(resultV3.conflicts).toEqual([]);
        expect(await fs.readFile(fileA, 'utf-8')).toBe('export const a = "local-a";\n');
        expect(await fs.readFile(fileB, 'utf-8')).toBe('export const b = "remote-b3";\n');

        const manifest = await fs.readJson(path.join(projectCwd, '.brutx/manifest.json'));
        const baselines = manifest.components.widget.baselines as Record<string, string>;
        expect(baselines['src/components/ui/widget/a/index.ts']).toBeDefined();
        expect(baselines['src/components/ui/widget/b/index.ts']).toBeDefined();
        expect(baselines['src/components/ui/widget/a/index.ts']).not.toBe(baselines['src/components/ui/widget/b/index.ts']);
    });

    it('retains skipped files and their baselines through the next update', async () => {
        const initialItem = makeComponentItem('card', [
            {
                path: 'components/ui/card/Card.vue',
                content: 'export const upstream = "base";\nexport const local = "base";\n',
                type: 'registry:ui',
            },
            {
                path: 'components/ui/card/card-options.ts',
                content: 'export const upstream = "base";\nexport const customization = "base";\n',
                type: 'registry:ui',
            },
        ]);
        const registryItems = [initialItem];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, registryItems);
        const engine = new ComponentMutationEngine(context);

        await engine.execute(await engine.planInstall({ components: ['card'] }), { skipDependencies: true });

        const cardFile = path.join(projectCwd, 'src/components/ui/card/Card.vue');
        const optionsFile = path.join(projectCwd, 'src/components/ui/card/card-options.ts');
        await fs.writeFile(cardFile, 'export const upstream = "base";\nexport const local = "user";\n');
        registryItems[0] = makeComponentItem('card', [
            {
                path: 'components/ui/card/Card.vue',
                content: 'export const upstream = "remote-v2";\nexport const local = "base";\n',
                type: 'registry:ui',
            },
            {
                path: 'components/ui/card/card-options.ts',
                content: 'export const upstream = "base";\nexport const customization = "base";\n',
                type: 'registry:ui',
            },
        ]);
        const updateV2 = await engine.planUpdate({ components: ['card'], conflictStrategy: 'markers' });
        expect(updateV2.files.find(file => file.filePath === optionsFile)?.action).toBe('skip');
        const resultV2 = await engine.execute(updateV2, { skipDependencies: true });
        expect(resultV2.conflicts).toEqual([]);

        const manifestAfterV2 = await fs.readJson(path.join(projectCwd, '.brutx/manifest.json'));
        expect(manifestAfterV2.components.card.files).toEqual([
            'src/components/ui/card/Card.vue',
            'src/components/ui/card/card-options.ts',
        ]);
        expect(manifestAfterV2.components.card.baselines['src/components/ui/card/card-options.ts']).toBeDefined();
        const integrityResults = await integrityHashDriftRule.check({
            cwd: projectCwd,
            projectContext: context,
            fs,
            config: sampleConfig,
            manifest: manifestAfterV2,
            offline: true,
        });
        expect(integrityResults).toEqual(expect.arrayContaining([
            expect.objectContaining({ ruleId: 'integrity.hash-drift', status: 'pass' }),
        ]));

        await fs.writeFile(optionsFile, 'export const upstream = "base";\nexport const customization = "user";\n');
        registryItems[0] = makeComponentItem('card', [
            {
                path: 'components/ui/card/Card.vue',
                content: 'export const upstream = "remote-v2";\nexport const local = "base";\n',
                type: 'registry:ui',
            },
            {
                path: 'components/ui/card/card-options.ts',
                content: 'export const upstream = "remote-v3";\nexport const customization = "base";\n',
                type: 'registry:ui',
            },
        ]);
        const updateV3 = await engine.planUpdate({ components: ['card'], conflictStrategy: 'markers' });
        const resultV3 = await engine.execute(updateV3, { skipDependencies: true });

        expect(resultV3.conflicts).toEqual([]);
        expect(await fs.readFile(optionsFile, 'utf-8')).toBe(
            'export const upstream = "remote-v3";\nexport const customization = "user";\n'
        );
    });

    it('updates remaining files when an upstream change targets a locally deleted file', async () => {
        const registryItems = [makeComponentItem('card', [
            { path: 'components/ui/card/Card.vue', content: 'export const card = "base";\n', type: 'registry:ui' },
            { path: 'components/ui/card/card-options.ts', content: 'export const options = "base";\n', type: 'registry:ui' },
        ])];
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, registryItems);
        const engine = new ComponentMutationEngine(context);

        await engine.execute(await engine.planInstall({ components: ['card'] }), { skipDependencies: true });

        const cardFile = path.join(projectCwd, 'src/components/ui/card/Card.vue');
        const optionsFile = path.join(projectCwd, 'src/components/ui/card/card-options.ts');
        await fs.remove(cardFile);
        registryItems[0] = makeComponentItem('card', [
            { path: 'components/ui/card/Card.vue', content: 'export const card = "remote-v2";\n', type: 'registry:ui' },
            { path: 'components/ui/card/card-options.ts', content: 'export const options = "remote-v2";\n', type: 'registry:ui' },
        ]);

        const update = await engine.planUpdate({ components: ['card'], conflictStrategy: 'markers' });
        expect(update.files.find(file => file.filePath === cardFile)?.action).toBe('skip');
        const preview = await engine.execute(update, { dryRun: true, skipDependencies: true });
        const result = await engine.execute(update, { skipDependencies: true });

        expect(result.partial).toEqual([{ component: 'card', pendingFiles: ['src/components/ui/card/Card.vue'] }]);
        expect(result.conflicts).toEqual([{ component: 'card', conflictFiles: [cardFile] }]);
        expect(preview.conflicts).toEqual(result.conflicts);
        expect(result.manifestUpdated).toBe(true);
        expect(await fs.pathExists(cardFile)).toBe(false);
        expect(await fs.readFile(optionsFile, 'utf-8')).toBe('export const options = "remote-v2";\n');

        const manifest = await fs.readJson(path.join(projectCwd, '.brutx/manifest.json'));
        expect(manifest.components.card.files).toEqual([
            'src/components/ui/card/Card.vue',
            'src/components/ui/card/card-options.ts',
        ]);

        const cardPath = context.toRelativePosixPath(cardFile);
        const optionsPath = context.toRelativePosixPath(optionsFile);
        const baselines = manifest.components.card.baselines;
        expect(await fs.readFile(path.join(projectCwd, baselines[cardPath]), 'utf-8')).toBe('export const card = "base";\n');
        expect(await fs.readFile(path.join(projectCwd, baselines[optionsPath]), 'utf-8')).toBe('export const options = "remote-v2";\n');
    });

    it('planUpdate should reuse supplied registry snapshots and their resolved sources', async () => {
        const context: ProjectContext = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const updatedButtonItem: RegistryItem = {
            ...buttonItem,
            files: [
                {
                    path: 'components/ui/button/Button.vue',
                    content: '<template><button class="btn updated">Button</button></template>\n',
                    type: 'registry:ui',
                },
            ],
        };
        const client: RegistryClient = setupMockRegistry(context, [updatedButtonItem]);
        const source: string = 'https://registry.example.com';
        const snapshots: Map<string, RegistryItemSnapshot> = new Map();
        const baselineSpy = vi.spyOn(BaselineProvider.prototype, 'getComponentBaseline').mockResolvedValue({
            componentName: 'button',
            status: 'fallback-diff',
            files: new Map<string, string>(),
        });

        try {
            const diff = await diffComponent(
                context,
                'button',
                undefined,
                undefined,
                false,
                (snapshot: RegistryItemSnapshot): void => {
                    snapshots.set(snapshot.item.name, snapshot);
                },
            );
            const engine = new ComponentMutationEngine(context);
            const plan = await engine.planUpdate({
                components: ['button'],
                registrySnapshots: snapshots,
                useCache: false,
            });

            expect(diff.status).toBe('modified');
            expect(plan.items[0]).toBe(updatedButtonItem);
            expect(client.fetchItemWithMeta).toHaveBeenCalledTimes(1);
            expect(client.fetchItemWithMeta).toHaveBeenCalledWith('button', { useCache: false });
            expect(client.fetchItem).not.toHaveBeenCalled();
            expect(baselineSpy.mock.calls.at(-1)?.[2]).toEqual(expect.objectContaining({
                registrySource: source,
                useCache: false,
            }));
        } finally {
            baselineSpy.mockRestore();
        }
    });

    it('planUpdate should fetch registry items when no snapshots are supplied', async () => {
        const context: ProjectContext = await ProjectContext.loadUninitialized(projectCwd, { fs });
        const client: RegistryClient = setupMockRegistry(context, [buttonItem]);
        const engine = new ComponentMutationEngine(context);

        const plan = await engine.planUpdate({ components: ['button'], overwrite: true });

        expect(plan.items).toEqual([buttonItem]);
        expect(client.fetchItemWithMeta).toHaveBeenCalledTimes(1);
    });

    it('planUpdate and execute should handle file deletion when upstream deprecates a file', async () => {
        const targetFilePath = path.join(projectCwd, 'src/components/ui/button/Button.vue');
        const deprecatedHelperPath = path.join(projectCwd, 'src/components/ui/button/legacy-helper.ts');
        await fs.ensureDir(path.dirname(targetFilePath));
        await fs.writeFile(targetFilePath, '<template><button>Button</button></template>\n');
        await fs.writeFile(deprecatedHelperPath, 'export const oldHelper = 1;\n');

        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);

        const { MergeExecutor } = await import('../src/lib/merge/merge-executor.js');
        vi.spyOn(MergeExecutor.prototype, 'plan').mockResolvedValueOnce({
            componentName: 'button',
            observedFiles: new Map([
                [targetFilePath, await fs.readFile(targetFilePath, 'utf-8')],
                [deprecatedHelperPath, await fs.readFile(deprecatedHelperPath, 'utf-8')],
            ]),
            hasConflicts: false,
            files: [
                {
                    filePath: 'src/components/ui/button/Button.vue',
                    status: 'unchanged',
                    action: 'skip',
                    content: '<template><button>Button</button></template>\n',
                    hasConflicts: false,
                    conflictCount: 0,
                    detectedEol: '\n',
                },
                {
                    filePath: 'src/components/ui/button/legacy-helper.ts',
                    status: 'deleted',
                    action: 'delete',
                    hasConflicts: false,
                    conflictCount: 0,
                    detectedEol: '\n',
                },
            ],
        });

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planUpdate({
            components: ['button'],
        });

        const deleteFile = plan.files.find(f => f.action === 'delete');
        expect(deleteFile).toBeDefined();
        expect(deleteFile?.filePath).toBe(path.resolve(deprecatedHelperPath));

        const result = await engine.execute(plan, { skipDependencies: true });
        expect(result.succeeded).toEqual(['button']);
        expect(result.filesDeleted).toContain(path.resolve(deprecatedHelperPath));
        expect(result.stats.deletedFiles).toBe(1);
        expect(await fs.pathExists(deprecatedHelperPath)).toBe(false);
    });

    it('installs in the exact member named by the programmatic workspace target', async () => {
        const workspaceRoot = path.resolve(projectCwd, '..');
        const packageRoot = path.join(workspaceRoot, 'packages/ui');
        await fs.writeFile(path.join(workspaceRoot, 'pnpm-workspace.yaml'), 'packages: [test-app, packages/*]\n');
        await fs.writeJson(path.join(packageRoot, 'package.json'), { name: '@repo/ui' });
        const context = await ProjectContext.loadUninitialized(projectCwd, { fs });
        setupMockRegistry(context, [buttonItem]);

        const { PackageManagerAdapter } = await import('../src/lib/workspace/package-manager-adapter.js');
        const installSpy = vi.spyOn(PackageManagerAdapter, 'executeInstall').mockResolvedValueOnce(undefined);

        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['button'] });
        const result = await engine.execute(plan, { targetPackageName: '@repo/ui' });

        expect(result.dependencies.status).toBe('installed');
        expect(installSpy).toHaveBeenCalledExactlyOnceWith({
            command: 'pnpm', args: ['add', '--', ...buttonItem.dependencies],
            cwd: packageRoot, pnpmWorkspaceRoot: workspaceRoot,
        });
    });
});
