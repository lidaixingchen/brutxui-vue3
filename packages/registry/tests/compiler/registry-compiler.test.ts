import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { SfcAstEngine } from 'brutx-shared-vue/ast';
import type { ComponentMetadataEntry, RegistryManifest } from 'brutx-shared-vue';
import type { ComponentExportProjection } from 'brutx-shared-vue/api-contract';
import { buildRegistryComponentIndex, buildRegistrySbom, compileRegistry, loadPublicProjection, runBuild } from '../../src/index.js';
import { DiskFileSystemAdapter } from '../../src/fs/disk-fs.js';
import { MemoryFileSystemAdapter } from '../../src/fs/memory-fs.js';
import { RegistryCompiler } from '../../src/compiler/registry-compiler.js';
import type { CompilerPaths } from '../../src/compiler/types.js';

describe('RegistryCompiler', () => {
    const paths: CompilerPaths = {
        componentsDir: '/ui/src/components',
        composablesDir: '/ui/src/composables',
        localesDir: '/ui/src/locales',
        libDir: '/ui/src/lib',
        directivesDir: '/ui/src/directives',
        typesDir: '/ui/src/types',
        manifestPath: '/ui/registry-manifest.json',
        outputDir: '/registry',
    };

    const mockMetadata: Record<string, ComponentMetadataEntry> = {
        button: {
            title: 'Button',
            titleZh: '按钮',
            description: 'Button component',
            category: 'action',
            kind: 'component',
            dependencies: ['reka-ui'],
            examples: [],
        },
        dialog: {
            title: 'Dialog',
            titleZh: '对话框',
            description: 'Dialog component',
            category: 'overlay',
            kind: 'component',
            dependencies: ['reka-ui'],
            examples: [],
        },
    };

    const mockManifest: RegistryManifest = {
        button: {
            files: ['Button.vue'],
            composables: ['useLocale.ts'],
            directives: [],
            lib: ['utils.ts'],
        },
        dialog: {
            files: ['Dialog.vue'],
            composables: ['useLocale.ts'],
            directives: [],
            lib: ['utils.ts'],
        },
    };

    const mockPublicProjection: Readonly<Record<string, ComponentExportProjection>> = {
        button: {
            componentId: 'button',
            exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
            ],
        },
        dialog: {
            componentId: 'dialog',
            exports: [
                { source: './Dialog.vue', sourceName: 'default', publicName: 'Dialog', kind: 'value' },
            ],
        },
    };

    function createMockVfs(): MemoryFileSystemAdapter {
        return new MemoryFileSystemAdapter({
            '/ui/registry-manifest.json': JSON.stringify(mockManifest),
            '/ui/src/components/button/Button.vue': [
                '<template><button><slot /></button></template>',
                '<script setup lang="ts">',
                'import { useLocale } from \'../../composables/useLocale\';',
                'import { cn } from \'../../lib/utils\';',
                '</script>',
            ].join('\n'),
            '/ui/src/components/dialog/Dialog.vue': [
                '<template><div><Button /></div></template>',
                '<script setup lang="ts">',
                'import Button from \'../button/Button.vue\';',
                'import { useLocale } from \'../../composables/useLocale\';',
                'import { cn } from \'../../lib/utils\';',
                '</script>',
            ].join('\n'),
            '/ui/src/composables/useLocale.ts': 'export function useLocale() { return { t: (k: string) => k }; }',
            '/ui/src/locales/zh-CN.ts': 'export default { common: { ok: "确定" } };',
            '/ui/src/lib/utils.ts': 'export function cn(...inputs: any[]) { return inputs.join(" "); }',
        });
    }

    it('loads disk contracts and accepts an explicit projection for the same path in a virtual filesystem', async () => {
        const root = await mkdtemp(path.join(os.tmpdir(), 'brutx-registry-contract-'));
        const apiContractPath = path.join(root, 'api-contract.mjs');
        const contractPaths = { ...paths, apiContractPath };
        const disk = new DiskFileSystemAdapter();
        const memory = createMockVfs();
        const projectionFor = (publicName: string): ComponentExportProjection => ({
            componentId: 'button',
            exports: [{ ...mockPublicProjection.button.exports[0], publicName }],
        });
        const contract = `
            export const API_CONTRACT = { entries: [{ id: "component:button", kind: "component" }] };
            export const projectComponentExports = () => ({
                componentId: "button",
                exports: [{ source: "./Button.vue", sourceName: "default", publicName: "DiskButton", kind: "value" }],
            });
        `;
        try {
            await disk.writeFile(apiContractPath, contract);
            await memory.writeFile(apiContractPath, 'throw new Error("Virtual contracts require an explicit projection");');
            expect(await loadPublicProjection(disk, contractPaths)).toEqual({ button: projectionFor('DiskButton') });
            await expect(loadPublicProjection(memory, contractPaths)).rejects.toThrow(/publicProjection/u);

            const options = { fs: memory, paths: contractPaths, metadata: mockMetadata };
            await expect(compileRegistry(options)).rejects.toThrow(/publicProjection/u);
            const componentIndexBuilder = vi.fn(buildRegistryComponentIndex);
            const { items } = await compileRegistry({
                ...options,
                publicProjection: { ...mockPublicProjection, button: projectionFor('MemoryButton') },
                componentIndexBuilder,
            });
            const index = items.get('button')?.files.find(file => file.path === 'components/ui/button/index.ts');
            expect(index?.content).toContain('default as MemoryButton');
            expect(componentIndexBuilder).toHaveBeenCalledWith(projectionFor('MemoryButton'));
        } finally {
            await rm(root, { recursive: true, force: true });
        }
    });

    it('compiles a locale-only registry with no component contract', async () => {
        const fs = new MemoryFileSystemAdapter({ '/ui/src/locales/zh-CN.ts': 'export default { hello: "你好" };' });
        await fs.ensureDir(paths.componentsDir);
        const { items } = await compileRegistry({
            fs,
            paths: { ...paths, apiContractPath: undefined },
            manifest: {},
            metadata: {},
        });
        expect([...items.keys()]).toEqual(['locale-zh-cn']);
    });

    it('reuses validated disk text for shared sources and refreshes it on each full build', async () => {
        const root = await mkdtemp(path.join(os.tmpdir(), 'brutx-registry-source-text-'));
        const diskPaths = Object.fromEntries(Object.entries(paths).map(([key, value]) => [key, path.join(root, value)]));
        const disk = new DiskFileSystemAdapter();
        const localePath = path.join(root, paths.localesDir, 'zh-CN.ts');
        const assetPath = path.join(root, 'ui/src/assets/shared.svg');
        const asset = '<svg>\r\n<text>替换字符 �</text>\r\n</svg>';
        const locale = (label: string) => `export default ${JSON.stringify(label)};`;
        const read = vi.spyOn(DiskFileSystemAdapter.prototype, 'readFile');

        try {
            for (const [component, filename] of [['button', 'Button.vue'], ['dialog', 'Dialog.vue']]) {
                await disk.writeFile(path.join(root, paths.componentsDir, component, filename), [
                    '<script setup lang="ts">',
                    'import messages from "../../locales/zh-CN";',
                    '</script>',
                    '<template><img src="../../assets/shared.svg" :alt="messages"></template>',
                ].join('\n'));
            }
            await disk.writeFile(assetPath, asset);
            await disk.writeFile(localePath, locale('初始'));
            const dependencies = { composables: [], directives: [], lib: [] };
            const compilerOptions = {
                paths: diskPaths,
                metadata: mockMetadata,
                publicProjection: mockPublicProjection,
                manifest: {
                    button: { files: ['Button.vue'], ...dependencies },
                    dialog: { files: ['Dialog.vue'], ...dependencies },
                },
                validateManifestFreshness: false,
            };
            const compiler = new RegistryCompiler({ ...compilerOptions, fs: disk });
            const first = await compiler.compileAll({ forceRebuild: true });
            expect(read.mock.calls.filter(([filename]) => filename === localePath)).toEqual([[localePath, 'utf-8']]);
            expect(read.mock.calls.filter(([filename]) => filename === assetPath)).toEqual([
                [assetPath, 'utf-8'], [assetPath, 'base64'],
            ]);
            for (const name of ['button', 'dialog']) {
                expect(first.items.get(name)?.files.find(file => file.path === 'assets/shared.svg')?.content).toBe(asset);
            }
            expect(first.items.get('locale-zh-cn')?.files[0]?.content).toBe(locale('初始'));

            await disk.writeFile(localePath, Uint8Array.of(0xFF));
            await expect(compiler.compileAll({ forceRebuild: true })).rejects.toThrow(/button.*lossless UTF-8/u);
            await disk.writeFile(localePath, locale('更新'));
            const next = await compiler.compileAll({ forceRebuild: true });
            expect(next.items.get('locale-zh-cn')?.files[0]?.content).toBe(locale('更新'));

            const customRead = vi.fn(disk.readFile.bind(disk));
            const customFs = Object.assign(new DiskFileSystemAdapter(), { readFile: customRead });
            const customCompiler = new RegistryCompiler({ ...compilerOptions, fs: customFs });
            const custom = await customCompiler.compileAll({ forceRebuild: true });
            expect(customRead.mock.calls.filter(([filename]) => filename === localePath)).toEqual([[localePath, 'utf-8']]);
            expect(custom.items).toEqual(next.items);
        } finally {
            read.mockRestore();
            await rm(root, { recursive: true, force: true });
        }
    });

    it('loads merged registry cleanly from VFS', async () => {
        const fs = createMockVfs();
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
        });

        const merged = await compiler.loadMergedRegistry();
        expect(Object.keys(merged).sort()).toEqual(['button', 'dialog']);
        expect(merged.button?.files).toEqual(['Button.vue']);
        expect(merged.dialog?.dependencies).toEqual(['reka-ui']);
    });

    it('compiles individual items with deterministic integrity and dependencies', async () => {
        const fs = createMockVfs();
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
        });

        const buttonResult = await compiler.compileItem('button');
        expect(buttonResult.name).toBe('button');
        expect(buttonResult.item.integrity.startsWith('sha256-')).toBe(true);
        expect(buttonResult.item.files.map(f => f.path)).toContain('components/ui/button/Button.vue');
        expect(buttonResult.item.files.map(f => f.path)).toContain('components/ui/button/index.ts');
        expect(buttonResult.item.files.map(f => f.path)).toContain('composables/useLocale.ts');

        const dialogResult = await compiler.compileItem('dialog');
        expect(dialogResult.item.registryDependencies).toContain('button');
    });

    it('delivers shared types and permits references to components in the installation', async () => {
        const fs = createMockVfs();
        await fs.writeFile('/ui/src/components/button/types.ts', 'export type ButtonKind = string;');
        await fs.writeFile('/ui/src/components/dialog/types.ts', [
            'export type { ButtonKind } from "../button/types";',
            'export type Shape = import("@/types/nested/shape").Shape;',
        ].join('\n'));
        await fs.writeFile('/ui/src/types/nested/shape.ts', 'export type { Shape } from "./detail.js";');
        await fs.writeFile('/ui/src/types/nested/detail.ts', 'export type Shape = { name: string };');
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            manifest: {
                button: { ...mockManifest.button, files: ['Button.vue', 'types.ts'] },
                dialog: { ...mockManifest.dialog, files: ['Dialog.vue', 'types.ts'] },
            },
            publicProjection: mockPublicProjection,
        });

        const { item } = await compiler.compileItem('dialog');
        const { items } = await compiler.compileAll();
        expect(items.get('dialog')).toEqual(item);
        expect(item.registryDependencies).toEqual(['button']);
        expect(item.files).toEqual(expect.arrayContaining([
            expect.objectContaining({ path: 'components/ui/dialog/types.ts', content: expect.stringContaining('import("@/types/nested/shape").Shape') }),
            expect.objectContaining({ path: 'types/nested/shape.ts', content: 'export type { Shape } from "@/types/nested/detail.js";' }),
            expect.objectContaining({ path: 'types/nested/detail.ts' }),
        ]));

        await fs.writeFile('/ui/src/components/dialog/Dialog.vue', '<template><div /></template>');
        const missing = /components\/ui\/dialog\/types\.ts:1:\d+.*@\/components\/ui\/button\/types.*registryDependencies.*types\//u;
        await expect(compiler.compileItem('dialog')).rejects.toThrow(missing);
        await expect(compiler.compileAll()).rejects.toThrow(missing);
    });

    it('delivers declaration files referenced through JavaScript extensions', async () => {
        const fs = createMockVfs();
        const typePath = '/ui/src/components/button/shape.ts';
        await fs.writeFile(typePath, [
            'import type { Shape } from "../../types/shape.js";',
            'export type Query = import("../../types/shape.js").Shape;',
            'export type { Shape as ModuleShape } from "@/types/module-shape.mjs";',
            'export type { Shape as CommonShape } from "@/types/common-shape.cjs";',
            'export type Main = Shape;',
        ].join('\n'));
        for (const filename of ['shape.d.ts', 'module-shape.d.mts', 'common-shape.d.cts']) {
            await fs.writeFile(`/ui/src/types/${filename}`, 'export interface Shape { label: string }');
        }
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            manifest: { ...mockManifest, button: { ...mockManifest.button, files: ['Button.vue', 'shape.ts'] } },
            publicProjection: mockPublicProjection,
        });

        const { item } = await compiler.compileItem('button');
        const files = new Map(item.files.map(file => [file.path, file.content]));
        expect(files.get('components/ui/button/shape.ts')).toContain('import("@/types/shape.js").Shape');
        expect(files.get('components/ui/button/shape.ts')).toContain('from "@/types/shape.js"');
        expect(files.get('components/ui/button/shape.ts')).toContain('from "@/types/module-shape.mjs"');
        expect(files.get('components/ui/button/shape.ts')).toContain('from "@/types/common-shape.cjs"');
        expect([...files.keys()]).toEqual(expect.arrayContaining([
            'types/shape.d.ts', 'types/module-shape.d.mts', 'types/common-shape.d.cts',
        ]));
        expect(item.registryDependencies).toEqual([]);

        const mixed = 'import { type Shape, description } from "../../types/shape.js";\nexport type Main = Shape;\nvoid description;';
        await fs.writeFile(typePath, mixed);
        await expect(compiler.compileItem('button')).rejects.toThrow(/runtime module.*shape\.js.*TypeScript declaration.*shape\.d\.ts/u);

        await fs.writeFile('/ui/src/types/shape.js', 'export const description = "shape";');
        const paired = await compiler.compileItem('button');
        expect(paired.item.files.map(file => file.path)).toEqual(expect.arrayContaining(['types/shape.js', 'types/shape.d.ts']));
    });

    it.each(['import', 'export'])('delivers the runtime module retained by inline type %s bindings', async keyword => {
        const fs = createMockVfs();
        await fs.writeFile('/ui/src/components/dialog/Dialog.vue', '<template><div /></template>');
        await fs.writeFile('/ui/src/components/dialog/entry.ts', `${keyword} { type Shape } from '../button/shape.js';`);
        await fs.writeFile('/ui/src/components/button/shape.d.ts', 'export interface Shape { label: string }');
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            manifest: {
                button: { ...mockManifest.button, files: ['Button.vue', 'shape.js', 'shape.d.ts'] },
                dialog: { ...mockManifest.dialog, files: ['Dialog.vue', 'entry.ts'] },
            },
            publicProjection: mockPublicProjection,
            validateManifestFreshness: false,
        });

        await expect(compiler.compileItem('dialog')).rejects.toThrow(/runtime module.*shape\.js.*TypeScript declaration.*shape\.d\.ts/u);

        await fs.writeFile('/ui/src/components/button/shape.js', 'export const label = "shape";');
        const { item } = await compiler.compileItem('dialog');
        expect(item.registryDependencies).toEqual(['button']);
        expect(item.files.find(file => file.path.endsWith('/entry.ts'))?.content)
            .toBe(`${keyword} { type Shape } from '@/components/ui/button/shape.js';`);
    });

    it('builds a public index from the explicit projection', async () => {
        const fs = createMockVfs();
        const projection: ComponentExportProjection = {
            componentId: 'button',
            exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
            ],
        };
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: projection,
        });

        const result = await compiler.compileItem('button');
        const index = result.item.files.find(file => file.path.endsWith('/index.ts'));
        expect(index?.content).toContain("export { default as Button } from '@/components/ui/button/Button.vue'");
        expect(index?.content).not.toContain('export *');
    });

    it('invalidates the source hash when the public projection changes', async () => {
        const projection: ComponentExportProjection = {
            componentId: 'button',
            exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
            ],
        };
        const changedProjection: ComponentExportProjection = {
            ...projection,
            exports: [
                ...projection.exports,
                { source: './Button.vue', sourceName: 'default', publicName: 'ButtonAlias', kind: 'value' },
            ],
        };
        const first = new RegistryCompiler({
            fs: createMockVfs(),
            paths,
            metadata: mockMetadata,
            publicProjection: projection,
        });
        const second = new RegistryCompiler({
            fs: createMockVfs(),
            paths,
            metadata: mockMetadata,
            publicProjection: changedProjection,
        });

        const firstResult = await first.compileItem('button');
        const secondResult = await second.compileItem('button');
        expect(secondResult.sourceHash).not.toBe(firstResult.sourceHash);
    });

    it('invalidates the source hash when the public contract digest changes', async () => {
        const projection: ComponentExportProjection = {
            componentId: 'button',
            exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
            ],
        };
        const first = new RegistryCompiler({
            fs: createMockVfs(),
            paths,
            metadata: mockMetadata,
            publicProjection: projection,
            publicProjectionDigest: 'contract-before',
        });
        const second = new RegistryCompiler({
            fs: createMockVfs(),
            paths,
            metadata: mockMetadata,
            publicProjection: projection,
            publicProjectionDigest: 'contract-after',
        });

        const firstResult = await first.compileItem('button');
        const secondResult = await second.compileItem('button');
        expect(secondResult.sourceHash).not.toBe(firstResult.sourceHash);
    });

    it('compiles locale-zh-cn bundle', async () => {
        const fs = createMockVfs();
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
        });

        const localeResult = await compiler.compileLocaleZhCn();
        expect(localeResult.name).toBe('locale-zh-cn');
        expect(localeResult.item.files.map(f => f.path)).toContain('locales/zh-CN.ts');
    });

    it('shares source reads while compiling the dependencies of an individual item', async () => {
        const fs = createMockVfs();
        const dialogTypes = '/ui/src/components/dialog/types.ts';
        const buttonTypes = '/ui/src/components/button/types.ts';
        const sharedSource = '/ui/src/composables/useLocale.ts';
        const localeSource = '/ui/src/locales/zh-CN.ts';
        await fs.writeFile(dialogTypes, 'export type { ButtonKind } from "../button/types";');
        await fs.writeFile(buttonTypes, 'export type ButtonKind = string;');
        await fs.writeFile(sharedSource, [
            'export type Messages = typeof import("../locales/zh-CN").default;',
            'export function useLocale() { return {}; }',
        ].join('\n'));
        const read = vi.spyOn(fs, 'readFile');
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
            manifest: {
                button: { ...mockManifest.button, files: ['Button.vue', 'types.ts'] },
                dialog: { ...mockManifest.dialog, files: ['Dialog.vue', 'types.ts'] },
            },
        });

        const { item } = await compiler.compileItem('dialog');
        expect(item.registryDependencies).toEqual(['button', 'locale-zh-cn']);
        for (const filename of [buttonTypes, sharedSource, localeSource]) {
            expect(read.mock.calls.filter(([source]) => source === filename)).toEqual([[filename, 'utf-8']]);
        }
        expect(item.files.find(file => file.path === 'composables/useLocale.ts')?.content)
            .toContain('import("@/locales/zh-CN")');

        const { item: standaloneLocale } = await compiler.compileLocaleZhCn();
        const { items } = await compiler.compileAll();
        expect(items.get('dialog')).toEqual(item);
        expect(items.get('locale-zh-cn')).toEqual(standaloneLocale);
    });

    it('compiles entire registry and produces valid index, manifest and sbom', async () => {
        const fs = createMockVfs();
        const buildTimestamp = '2001-02-03T04:05:06.000Z';
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
            buildTimestamp,
        });

        const result = await compiler.compileAll();

        expect(result.index.items.length).toBe(3); // button, dialog, locale-zh-cn
        expect(result.items.has('button')).toBe(true);
        expect(result.items.has('dialog')).toBe(true);
        expect(result.items.has('locale-zh-cn')).toBe(true);

        expect(result.manifest.itemCount).toBe(3);
        expect(result.manifest.integrity).toMatch(/^[a-f0-9]{64}$/);
        expect(result.manifest.items.button?.integrity).toBe(result.items.get('button')?.integrity);
        expect(result.manifest.buildTimestamp).toBe(buildTimestamp);

        expect(result.sbom).toEqual(buildRegistrySbom(result.index, result.manifest.integrity, {
            timestamp: buildTimestamp,
        }));
        expect(result.sbom.metadata.timestamp).toBe(buildTimestamp);
    });

    it('preserves all emitted artifacts and cache on a dependency cycle and rebuilds after fixing it', async () => {
        const fs = createMockVfs();
        const build = () => runBuild({ fs, paths, metadata: mockMetadata, publicProjection: mockPublicProjection });
        const buttonPath = '/ui/src/components/button/Button.vue';
        const initialButton = await fs.readFile(buttonPath, 'utf-8');
        const scriptStart = '<script setup lang="ts">';
        const readOutputs = async () => {
            const entries = await fs.readdir(paths.outputDir, { withFileTypes: true });
            const pathsToRead = [
                ...entries.map(entry => `${paths.outputDir}/${entry.name}`).sort(),
                '/.registry-cache.json',
            ];
            return Promise.all(pathsToRead.map(async file => [file, await fs.readFile(file, 'utf-8')]));
        };

        await build();
        const validOutputs = await readOutputs();

        await fs.writeFile(buttonPath, initialButton.replace(scriptStart, `${scriptStart}\nimport '../dialog/Dialog.vue';`));
        await expect(build()).rejects.toThrow('Registry dependency cycle detected: button -> dialog -> button');
        expect(await readOutputs()).toEqual(validOutputs);

        await fs.writeFile(buttonPath, initialButton.replace('<slot />', '<slot>Updated</slot>'));
        await build();
        expect(await readOutputs()).not.toEqual(validOutputs);
    });

    it('reuses shared source analysis within one compile session and observes edited input next time', async () => {
        const fs = createMockVfs();
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
        });
        const analyzeModules = vi.spyOn(SfcAstEngine, 'analyzeModules');
        const analysisCallCount = (filename: string): number => analyzeModules.mock.calls.filter(([, actualFilename]) =>
            actualFilename?.replace(/\\/g, '/') === filename,
        ).length;

        try {
            await compiler.compileAll({ forceRebuild: true });
            expect(analysisCallCount('/ui/src/composables/useLocale.ts')).toBe(1);
            expect(analysisCallCount('/ui/src/lib/utils.ts')).toBe(1);

            await fs.writeFile(
                '/ui/src/composables/useLocale.ts',
                'export function useLocale() { return { t: (key: string) => `updated:${key}` }; }',
            );
            const second = await compiler.compileAll();
            const useLocaleFile = second.items.get('button')?.files.find(file => file.path === 'composables/useLocale.ts');

            expect(analysisCallCount('/ui/src/composables/useLocale.ts')).toBe(2);
            expect(useLocaleFile?.content).toContain('updated:');
        } finally {
            analyzeModules.mockRestore();
        }
    });

    it('replays cache records and invalidates modified source', async () => {
        const fs = createMockVfs();
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
        });

        await runBuild({ fs, paths, metadata: mockMetadata, publicProjection: mockPublicProjection });
        const replay = await compiler.compileAll();
        expect(replay.itemResults.every(item => item.inputUnchanged)).toBe(true);

        await fs.writeFile('/ui/src/components/button/Button.vue', '<template><button class="changed" /></template>');
        const changed = await compiler.compileAll();
        expect(changed.itemResults.find(item => item.name === 'button')?.inputUnchanged).toBe(false);
    });

    it('publishes a fresh snapshot when the previous input cache is null', async () => {
        const fs = createMockVfs();
        const options = { fs, paths, metadata: mockMetadata, publicProjection: mockPublicProjection };
        const cache = path.join(path.dirname(paths.outputDir), '.registry-cache.json');
        await fs.writeJson(cache, null);

        await runBuild({ ...options, bench: true });

        const bench = path.join(path.dirname(paths.outputDir), 'bench.json');
        expect(await fs.readJson(bench)).toMatchObject({ compiledItemCount: 3, writtenFileCount: 6, unchangedInputCount: 0 });
        expect((await compileRegistry(options)).itemResults.every(item => item.inputUnchanged)).toBe(true);
    });

    it('compiles and writes every file when a sibling output has matching input records', async () => {
        const fs = createMockVfs();
        const options = { fs, paths, metadata: mockMetadata, publicProjection: mockPublicProjection };
        const outputParent = path.dirname(paths.outputDir);
        const siblingOutput = path.join(outputParent, 'sibling-registry');
        await runBuild(options);
        expect(await fs.pathExists(siblingOutput)).toBe(false);

        await runBuild({ ...options, paths: { ...paths, outputDir: siblingOutput }, bench: true });

        expect(await fs.readJson(path.join(outputParent, 'bench.json'))).toMatchObject({
            compiledItemCount: 3,
            writtenFileCount: 6,
            unchangedInputCount: 3,
        });
        expect(await fs.readdir(siblingOutput)).toEqual(await fs.readdir(paths.outputDir));
    });

    it('rejects a manifest that omits a new component source file', async () => {
        const fs = createMockVfs();
        await fs.writeFile('/ui/src/components/button/Added.vue', '<template><span /></template>');
        const compiler = new RegistryCompiler({
            fs,
            paths,
            metadata: mockMetadata,
            publicProjection: mockPublicProjection,
        });

        await expect(compiler.loadMergedRegistry()).rejects.toThrow('registry-manifest.json is stale');
    });
});
