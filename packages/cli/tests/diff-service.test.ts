import { CURRENT_CONFIG_VERSION } from '../src/lib/constants.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'fs-extra';
import os from 'os';
import path from 'path';
import { applyPatch, parsePatch } from 'diff';
import { diffComponent } from '../src/api.js';
import { RegistryClient } from '../src/lib/registry-client.js';
import type { BrutalistConfig, RegistryItem, InstalledComponentManifest } from '../src/lib/types.js';
import { updateInstalledComponents } from '../src/lib/manifest.js';
import {
    diffAllComponents,
    getInstalledComponents,
} from '../src/lib/services/diff-service.js';
import { ProjectContext } from '../src/lib/project-context.js';

let fetchItemWithMetaSpy: ReturnType<typeof vi.spyOn>;

function stubRegistryItem(item: RegistryItem): void {
    fetchItemWithMetaSpy.mockResolvedValue({ item, source: 'https://registry.example.test' });
}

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

function makeRegistryItem(
    name: string,
    files: RegistryItem['files'],
    integrity = `sha256-${name}`
): RegistryItem {
    return {
        name,
        type: 'registry:ui',
        title: name,
        description: `${name} component`,
        category: 'action',
        examples: [],
        dependencies: [],
        registryDependencies: [],
        files,
        tailwind: {},
        cssVars: {},
        integrity,
    };
}

async function createTmpProject(): Promise<string> {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-diff-service-'));
    await fs.writeJson(path.join(tmpDir, 'tsconfig.json'), {
        compilerOptions: {
            baseUrl: '.',
            paths: { '@/*': ['./src/*'] },
        },
    });
    return tmpDir;
}

async function writeComponentFile(
    cwd: string,
    component: string,
    fileName: string,
    content: string
): Promise<string> {
    const filePath = path.join(cwd, 'src', 'components', component, fileName);
    await fs.ensureDir(path.dirname(filePath));
    await fs.writeFile(filePath, content, 'utf-8');
    return filePath;
}

describe('diff service', () => {
    let tmpDir: string;

    beforeEach(async () => {
        vi.clearAllMocks();
        fetchItemWithMetaSpy = vi.spyOn(RegistryClient.prototype, 'fetchItemWithMeta');
        tmpDir = await createTmpProject();
    });

    afterEach(async () => {
        vi.restoreAllMocks();
        await fs.remove(tmpDir);
    });

    it('reports an up-to-date component with matching registry content and portable paths', async () => {
        await writeComponentFile(tmpDir, 'button', 'Button.vue', '<template>button</template>\r\n');
        const registryItem = makeRegistryItem('button', [
            {
                path: 'components/ui/button/Button.vue',
                content: '<template>button</template>\n',
                type: 'registry:ui',
            },
        ], 'sha256-current');
        stubRegistryItem(registryItem);

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const result = await diffComponent(context, 'button');

        expect(result).toMatchObject({
            component: 'button',
            status: 'up-to-date',
            latestIntegrity: 'sha256-current',
            integrityStatus: 'unknown',
        });
        expect(result.files).toEqual([
            { path: 'components/ui/button/Button.vue', status: 'unchanged' },
        ]);
    });

    it.each(['\n', '\r\n', ''])('reports file changes and returns an applicable patch with line ending %j', async (ending) => {
        const registryPath = 'components/ui/button/Button.vue';
        const upstream = `<template>registry</template>${ending}`;
        const local = `<template>local</template>${ending}`;
        await writeComponentFile(tmpDir, 'button', 'Button.vue', local);
        await writeComponentFile(tmpDir, 'button', 'local-only.ts', 'export const localOnly = true;\n');
        stubRegistryItem(makeRegistryItem('button', [
            {
                path: registryPath,
                content: upstream,
                type: 'registry:ui',
            },
            {
                path: 'components/ui/button/button-variants.ts',
                content: 'export const buttonVariants = {};\n',
                type: 'registry:ui',
            },
        ]));

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const result = await diffComponent(context, 'button');

        expect(result.status).toBe('modified');
        expect(result.files).toEqual(expect.arrayContaining([
            expect.objectContaining({
                path: registryPath,
                status: 'modified',
                patch: expect.stringContaining('-<template>registry</template>'),
            }),
            { path: 'components/ui/button/button-variants.ts', status: 'added' },
            { path: 'local-only.ts', status: 'removed' },
        ]));
        const patch = result.files.find(file => file.path === registryPath)?.patch;
        expect(patch).toBeDefined();
        const [parsed] = parsePatch(patch!);
        expect(parsed).toMatchObject({ oldFileName: `registry/${registryPath}`, newFileName: `local/${registryPath}` });
        expect(parsed.hunks).toHaveLength(1);
        expect(applyPatch(upstream, parsed)).toBe(local);
    });

    it('matches single-file components (components/ui/<name>.ts) without added/removed misclassification', async () => {
        await writeComponentFile(tmpDir, 'button', 'button.ts', 'export const button = {};\n');
        stubRegistryItem(makeRegistryItem('button', [
            {
                path: 'components/ui/button.ts',
                content: 'export const button = {};\n',
                type: 'registry:ui',
            },
        ]));

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const result = await diffComponent(context, 'button');

        expect(result.status).toBe('up-to-date');
        expect(result.files).toEqual([
            { path: 'components/ui/button.ts', status: 'unchanged' },
        ]);
    });

    it('diffs a single-file component at the resolved installation target', async () => {
        const localPath = path.join(tmpDir, 'src', 'components', 'ui', 'button.ts');
        await fs.ensureDir(path.dirname(localPath));
        await fs.writeFile(localPath, 'export const button = {};\n', 'utf-8');
        stubRegistryItem(makeRegistryItem('button', [
            {
                path: 'components/ui/button.ts',
                content: 'export const button = {};\n',
                type: 'registry:ui',
            },
        ]));

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const result = await diffComponent(context, 'button');

        expect(result.status).toBe('up-to-date');
        expect(result.files).toEqual([
            { path: 'components/ui/button.ts', status: 'unchanged' },
        ]);
    });

    it('reports the old and new project paths when a managed file moves to the root', async () => {
        const content = 'export const button = {};\n';
        const oldPath = 'src/components/ui/button/index.ts';
        await fs.outputFile(path.join(tmpDir, oldPath), content);
        await fs.outputFile(path.join(tmpDir, 'src/components/ui/button/custom.ts'), 'export const custom = true;\n');
        await fs.outputFile(path.join(tmpDir, 'src/components/ui/button/unused.ts'), 'export const unused = true;\n');
        await fs.outputFile(path.join(tmpDir, 'src/App.vue'), '<script setup>import "./components/ui/button/custom";</script>');
        const manifestEntry: InstalledComponentManifest = {
            name: 'button',
            registrySource: 'https://registry.example.test',
            integrity: 'sha256-button',
            installedAt: '2026-07-07T00:00:00.000Z',
            files: [oldPath],
            dependencies: [],
            registryDependencies: [],
            examples: [],
        };
        stubRegistryItem(makeRegistryItem('button', [{ path: 'index.ts', content, type: 'registry:ui' }]));

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const result = await diffComponent(context, 'button', undefined, manifestEntry);

        expect(result.status).toBe('modified');
        expect(result.files).toEqual([
            { path: 'index.ts', status: 'added' },
            { path: oldPath, status: 'removed' },
        ]);
    });

    it('compares a recorded projection after the configured aliases change', async () => {
        const registryPath = 'components/ui/button/Button.vue';
        const installedFile = 'src/old-kit/button/Button.vue';
        const oldImport = '@/old-lib/utils';
        const source = '<script setup>import { cn } from "@/lib/utils";</script>';
        const installedPath = path.join(tmpDir, installedFile);
        await fs.outputFile(installedPath, source.replace('@/lib/utils', oldImport));
        await fs.outputFile(path.join(tmpDir, 'src/components/ui/button/Button.vue'), '<template>unmanaged</template>');
        const item = makeRegistryItem('button', [{ path: registryPath, content: source, type: 'registry:ui' }]);
        await updateInstalledComponents(tmpDir, [{
            item, registrySource: 'https://registry.example.test', files: [installedPath],
            baselineProjections: { [installedFile]: { registryPath, imports: { '@/lib/utils': oldImport } } },
        }]);
        stubRegistryItem(item);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const result = await diffComponent(context, 'button');
        expect(result.files).toEqual([{ path: registryPath, status: 'unchanged' }]);
        await fs.remove(installedPath);
        expect((await diffComponent(context, 'button')).files).toEqual([{ path: installedFile, status: 'added' }]);
    });

    it('projects new resource references from the installed file location', async () => {
        const registryPath = 'components/ui/button/Button.vue';
        const installedFile = 'src/some/deep/kit/ui/button/Button.vue';
        const installedPath = path.join(tmpDir, installedFile);
        const oldReference = '@/lib/original.svg';
        const installedReference = './original.svg';
        const source = `<template>
    <img src="${oldReference}">
</template>
`;
        await fs.outputFile(installedPath, source.replace(oldReference, installedReference));
        const installed = makeRegistryItem('button', [{ path: registryPath, content: source, type: 'registry:ui' }]);
        await updateInstalledComponents(tmpDir, [{
            item: installed, registrySource: 'https://registry.example.test', files: [installedPath],
            baselineProjections: { [installedFile]: { registryPath, imports: { [`template:${oldReference}`]: installedReference } } },
        }]);
        const upstream = source.replace('</template>', '    <img src="@/lib/probe.svg?raw#icon">\n</template>');
        stubRegistryItem(makeRegistryItem('button', [{ path: registryPath, content: upstream, type: 'registry:ui' }]));
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        const result = await diffComponent(context, 'button');
        expect(result.files).toEqual([{
            path: registryPath,
            status: 'modified',
            patch: expect.stringContaining('\n-    <img src="../../../../../lib/probe.svg?raw#icon">\n'),
        }]);
        expect(result.files[0].patch).toContain('\n     <img src="./original.svg">\n');
    });

    it('does not use a nearby file with the same basename in a recorded installation', async () => {
        const content = '<template>button</template>';
        const registryPath = 'components/ui/button/Button.vue';
        const item = makeRegistryItem('button', [{ path: registryPath, content, type: 'registry:ui' }]);
        const recordedFile = await writeComponentFile(tmpDir, 'button', 'Button.vue', content);
        await updateInstalledComponents(tmpDir, [{
            item, registrySource: 'https://registry.example.test', files: [recordedFile],
        }]);
        await fs.outputFile(path.join(tmpDir, 'src/components/ui/button/Button.vue'), content);
        stubRegistryItem(item);
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });

        expect((await diffComponent(context, 'button')).files).toEqual([
            { path: 'src/components/ui/button/Button.vue', status: 'added' },
            { path: 'src/components/button/Button.vue', status: 'removed' },
        ]);
    });

    it('rejects component names that traverse outside the components directory', async () => {
        stubRegistryItem(makeRegistryItem('button', [
            {
                path: 'components/ui/button/Button.vue',
                content: '<template>button</template>\n',
                type: 'registry:ui',
            },
        ]));
        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        await expect(diffComponent(context, '../..'))
            .rejects.toThrow(/Security Error.*outside the components directory/);
        await expect(diffComponent(context, '..'))
            .rejects.toThrow(/Security Error.*outside the components directory/);
    });

    it('reports the fetched registry source and compares its integrity with the manifest', async () => {
        await writeComponentFile(tmpDir, 'button', 'Button.vue', '<template>button</template>\n');
        const manifestEntry: InstalledComponentManifest = {
            name: 'button',
            registrySource: 'https://example.test/registry',
            integrity: 'sha256-old',
            installedAt: '2026-07-07T00:00:00.000Z',
            files: ['src/components/button/Button.vue'],
            dependencies: [],
            registryDependencies: [],
            examples: [],
        };
        stubRegistryItem(makeRegistryItem('button', [
            {
                path: 'components/ui/button/Button.vue',
                content: '<template>button</template>\n',
                type: 'registry:ui',
            },
        ], 'sha256-new'));

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const result = await diffComponent(
            context,
            'button',
            manifestEntry.registrySource,
            manifestEntry
        );

        expect(fetchItemWithMetaSpy).toHaveBeenCalledWith('button', { useCache: true });
        expect(result).toMatchObject({
            installedIntegrity: 'sha256-old',
            latestIntegrity: 'sha256-new',
            integrityStatus: 'outdated',
            registrySource: 'https://registry.example.test',
            installedAt: '2026-07-07T00:00:00.000Z',
        });
    });

    it('diffs multiple components with their manifest registry sources', async () => {
        const buttonFile = await writeComponentFile(tmpDir, 'button', 'Button.vue', '<template>button</template>\n');
        const cardFile = await writeComponentFile(tmpDir, 'card', 'Card.vue', '<template>card</template>\n');
        await updateInstalledComponents(tmpDir, [
            {
                item: makeRegistryItem('button', [], 'sha256-button-old'),
                registrySource: 'https://example.test/a',
                files: [buttonFile],
            },
            {
                item: makeRegistryItem('card', [], 'sha256-card-old'),
                registrySource: 'https://example.test/b',
                files: [cardFile],
            },
        ]);
        fetchItemWithMetaSpy.mockImplementation(async (name: string) => ({
            item: makeRegistryItem(name, [
                {
                    path: `components/ui/${name}/${name === 'button' ? 'Button' : 'Card'}.vue`,
                    content: `<template>${name}</template>\n`,
                    type: 'registry:ui',
                },
            ], `sha256-${name}-new`),
            source: `https://example.test/${name}`,
        }));

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const installed = await getInstalledComponents(context);
        const results = await diffAllComponents(
            context,
            installed,
            component => `https://example.test/${component === 'button' ? 'a' : 'b'}`,
            component => ({
                name: component,
                registrySource: `https://example.test/${component === 'button' ? 'a' : 'b'}`,
                integrity: `sha256-${component}-old`,
                installedAt: '2026-07-07T00:00:00.000Z',
                files: [],
                dependencies: [],
                registryDependencies: [],
                examples: [],
            })
        );

        expect(installed).toEqual(['button', 'card']);
        expect(results.map(result => result.component)).toEqual(['button', 'card']);
        expect(results.every(result => result.integrityStatus === 'outdated')).toBe(true);
        expect(fetchItemWithMetaSpy).toHaveBeenCalledWith('button', { useCache: true });
        expect(fetchItemWithMetaSpy).toHaveBeenCalledWith('card', { useCache: true });
    });

    it('returns registry-unreachable when registry lookup fails', async () => {
        fetchItemWithMetaSpy.mockRejectedValue(new Error('not found'));

        const context = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const result = await diffComponent(context, 'missing');

        expect(result).toEqual({
            component: 'missing',
            status: 'registry-unreachable',
            files: [],
            installedIntegrity: undefined,
            latestIntegrity: undefined,
            integrityStatus: 'unknown',
            registrySource: undefined,
            installedAt: undefined,
            registryError: 'not found',
        });
    });

    it('provides the fetched item and resolved source to an update snapshot callback', async () => {
        const item: RegistryItem = makeRegistryItem('button', [
            {
                path: 'components/ui/button/Button.vue',
                content: '<template><button>Updated</button></template>\n',
                type: 'registry:ui',
            },
        ], 'sha256-new');
        const source: string = 'https://mirror.example.test/registry';
        fetchItemWithMetaSpy.mockResolvedValue({ item, source });
        const context: ProjectContext = await ProjectContext.loadUninitialized(tmpDir, { configOverride: defaultConfig });
        const onRegistryItem: ReturnType<typeof vi.fn> = vi.fn();

        await diffComponent(context, 'button', undefined, undefined, false, onRegistryItem);

        expect(fetchItemWithMetaSpy).toHaveBeenCalledWith('button', { useCache: false });
        expect(onRegistryItem).toHaveBeenCalledWith({ item, source });
    });
});
