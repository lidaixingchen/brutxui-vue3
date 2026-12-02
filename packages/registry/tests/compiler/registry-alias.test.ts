import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { COMPONENT_METADATA } from 'brutx-shared-vue';
import { scanComponentFiles } from 'brutx-shared-vue/scan';
import { validateRegistryItemDelivery, validateRegistryItemInternalImports } from '../../scripts/validate-utils.js';
import { readRegistrySnapshot } from '../../src/emitters/read-registry-snapshot.js';
import { DiskFileSystemAdapter } from '../../src/fs/disk-fs.js';
import { MemoryFileSystemAdapter } from '../../src/fs/memory-fs.js';
import { createRegistryCompiler, runBuild } from '../../src/runner/build-runner.js';

describe('Registry component alias compilation', () => {
    it('delivers ordered tsconfig path targets and reports missing local aliases', async () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-ordered-aliases-'));
        const sourceRoot = path.join(root, 'src');
        const paths = {
            componentsDir: path.join(sourceRoot, 'components'),
            composablesDir: path.join(sourceRoot, 'composables'),
            directivesDir: path.join(sourceRoot, 'directives'),
            localesDir: path.join(sourceRoot, 'locales'),
            libDir: path.join(sourceRoot, 'lib'),
            typesDir: path.join(sourceRoot, 'types'),
            manifestPath: path.join(root, 'registry-manifest.json'),
            outputDir: path.join(root, 'registry'),
        };
        const write = (filename: string, content: string) => {
            fs.mkdirSync(path.dirname(filename), { recursive: true });
            fs.writeFileSync(filename, content);
        };
        const preferred = path.join(paths.libDir, 'overrides/choice.ts');
        const fallback = path.join(paths.libDir, 'fallback/choice.ts');
        const vue = path.join(paths.componentsDir, 'button/Button.vue');
        try {
            write(path.join(root, 'tsconfig.json'), JSON.stringify({ compilerOptions: { paths: {
                'widget/*': ['./src/lib/overrides/*', './src/lib/fallback/*'],
                'widget-kind/*': ['./src/types/overrides/*', './src/types/fallback/*'],
                'art/*': ['./src/assets/overrides/*', './src/assets/fallback/*'],
                '*': ['./src/lib/overrides/*', './src/lib/fallback/*'],
            } } }));
            write(path.join(root, 'node_modules/vue/package.json'), JSON.stringify({
                name: 'vue', type: 'module', exports: { '.': { import: './index.js' } },
            }));
            write(path.join(root, 'node_modules/vue/index.js'), 'export function ref(value) { return { value }; }');
            write(vue, [
                '<script setup lang="ts">',
                'import { ref } from "vue";',
                'import type { Value } from "widget-kind/value.js";',
                'import { choice } from "widget/choice";',
                'const selected = ref<Value>(choice);',
                '</script>',
                '<template><img src="art/icon.svg?url#logo" :alt="selected" /></template>',
            ].join('\n'));
            write(fallback, 'export const choice = "fallback";');
            write(path.join(paths.typesDir, 'fallback/value.d.ts'), 'export type Value = string;');
            write(path.join(sourceRoot, 'assets/fallback/icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');

            const runnerOptions = {
                paths,
                metadata: { button: COMPONENT_METADATA.button },
                publicProjection: { button: { componentId: 'button', exports: [
                    { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' as const },
                ] } },
            };
            const persistManifest = () => write(paths.manifestPath, JSON.stringify(scanComponentFiles(paths)));
            const getEmittedFiles = (): { path: string; content: string }[] =>
                JSON.parse(fs.readFileSync(path.join(paths.outputDir, 'button.json'), 'utf-8')).files;

            persistManifest();
            const buildInputs = new Set<string>();
            await runBuild(runnerOptions, buildInputs);
            const files = new Map(getEmittedFiles().map(file => [file.path, file.content]));
            const source = files.get('components/ui/button/Button.vue');
            expect(source).toContain('from "vue"');
            expect(source).toContain('from "@/lib/fallback/choice"');
            expect(source).toContain('from "@/types/fallback/value.js"');
            expect(source).toContain('src="@/assets/fallback/icon.svg?url#logo"');
            expect(files.has('lib/fallback/choice.ts')).toBe(true);
            expect(files.has('types/fallback/value.d.ts')).toBe(true);
            expect(files.has('assets/fallback/icon.svg')).toBe(true);
            expect(buildInputs).toContain(preferred);
            expect(buildInputs).toContain(fallback);
            expect(buildInputs).toContain(path.join(paths.libDir, 'overrides/vue.ts'));

            write(preferred, 'export const choice = "preferred";');
            await expect(runBuild(runnerOptions)).rejects.toThrow('registry-manifest.json is stale');
            const liveOptions = { ...runnerOptions, useLiveManifest: true };
            await runBuild(liveOptions);
            expect(getEmittedFiles().find(file => file.path.endsWith('Button.vue'))?.content).toContain('from "@/lib/overrides/choice"');
            expect(getEmittedFiles().map(file => file.path)).not.toContain('lib/fallback/choice.ts');

            persistManifest();
            const preferredManifest = fs.readFileSync(paths.manifestPath, 'utf-8');
            fs.unlinkSync(preferred);
            await expect(runBuild(runnerOptions)).rejects.toThrow('registry-manifest.json is stale');
            await runBuild(liveOptions);
            expect(getEmittedFiles().find(file => file.path.endsWith('Button.vue'))?.content).toContain('from "@/lib/fallback/choice"');
            expect(getEmittedFiles().map(file => file.path)).not.toContain('lib/overrides/choice.ts');
            expect(fs.readFileSync(paths.manifestPath, 'utf-8')).toBe(preferredManifest);
            fs.unlinkSync(fallback);
            const missingInputs = new Set<string>();
            await expect(runBuild(liveOptions, missingInputs)).rejects.toThrow(/Unable to resolve module "widget\/choice".*Button\.vue/u);
            expect(missingInputs).toContain(preferred);
            expect(missingInputs).toContain(fallback);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it.each([false, true])('delivers distinct type and runtime alias targets with type import first: %s', async typeFirst => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-type-runtime-alias-'));
        const source = path.join(root, 'src');
        const paths = {
            componentsDir: path.join(source, 'components'),
            composablesDir: path.join(source, 'composables'),
            directivesDir: path.join(source, 'directives'),
            localesDir: path.join(source, 'locales'),
            libDir: path.join(source, 'lib'),
            typesDir: path.join(source, 'types'),
            manifestPath: path.join(root, 'registry-manifest.json'),
            outputDir: path.join(root, 'registry'),
        };
        const adapter = new DiskFileSystemAdapter();
        try {
            await adapter.writeFile(path.join(root, 'tsconfig.json'), JSON.stringify({ compilerOptions: { paths: {
                '@label': ['./src/types/signature.d.ts', './src/lib/label.js'],
                '@side-effect': ['./src/lib/side-effect.js'],
                '@visual/badge': ['./src/assets/badge.svg'],
            } } }));
            await adapter.writeFile(path.join(paths.typesDir, 'signature.d.ts'), 'export type Label = string;');
            await adapter.writeFile(path.join(paths.libDir, 'label.js'), 'export const label = "Label";');
            await adapter.writeFile(path.join(paths.libDir, 'side-effect.d.ts'), 'export type SideEffect = number;');
            await adapter.writeFile(path.join(paths.libDir, 'side-effect.js'), 'globalThis.effectExecuted = true;');
            const asset = path.join(source, 'assets/badge.svg');
            const svg = '<svg xmlns="http://www.w3.org/2000/svg" />';
            await adapter.writeFile(asset, svg);
            const typeImport = 'import type { Label } from "@label";';
            const runtimeImport = 'import "@label";';
            const button = path.join(paths.componentsDir, 'button/Button.vue');
            await adapter.writeFile(button, [
                '<script setup lang="ts">',
                ...(typeFirst ? [typeImport, runtimeImport] : [runtimeImport, typeImport]),
                'import { type SideEffect } from "@side-effect";',
                'import badge from "@visual/badge?url";',
                'const value: Label = "Works";',
                'const count: SideEffect = 1;',
                '</script>',
                '<template><img :src="badge" :alt="value + count" /></template>',
            ].join('\n'));
            const options = {
                fs: adapter,
                paths,
                metadata: { button: { ...COMPONENT_METADATA.button, dependencies: [] } },
                publicProjection: { button: { componentId: 'button', exports: [
                    { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' as const },
                ] } },
                useLiveManifest: true,
            };
            await runBuild(options);
            const { items } = await readRegistrySnapshot(adapter, paths.outputDir);
            const item = items.get('button')!;
            const files = new Map(item.files.map(file => [file.path, file.content]));
            expect(files.get('components/ui/button/Button.vue')).toContain('import type { Label } from "@/types/signature";');
            expect(files.get('components/ui/button/Button.vue')).toContain('import "@/lib/label.js";');
            expect(files.get('components/ui/button/Button.vue')).toContain('import { type SideEffect } from "@/lib/side-effect.js";');
            expect(files.get('components/ui/button/Button.vue')).toContain('import badge from "@/assets/badge.svg?url";');
            expect(files.get('types/signature.d.ts')).toContain('export type Label');
            expect(files.get('lib/label.js')).toContain('export const label');
            expect(files.get('lib/side-effect.d.ts')).toContain('export type SideEffect');
            expect(files.get('lib/side-effect.js')).toContain('effectExecuted');
            expect(files.get('assets/badge.svg')).toBe(svg);
            expect(item.files.filter(file => file.path === 'assets/badge.svg')).toHaveLength(1);
            expect(validateRegistryItemDelivery(item, items)).toEqual([]);
            const missingAsset = { ...item, files: item.files.filter(file => file.path !== 'assets/badge.svg') };
            expect(validateRegistryItemDelivery(missingAsset, items)).toEqual([
                expect.stringContaining('imports runtime module "@/assets/badge.svg?url"'),
            ]);

            fs.writeFileSync(asset, Buffer.from([0xff]));
            await expect(runBuild(options)).rejects.toThrow(/badge\.svg.*lossless UTF-8/u);
            fs.unlinkSync(asset);
            await expect(runBuild(options)).rejects.toThrow(/Unable to resolve module "@visual\/badge\?url"/u);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('publishes declaration imports and re-exports with their type targets', async () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-declaration-context-'));
        const source = path.join(root, 'src');
        const paths = {
            componentsDir: path.join(source, 'components'),
            composablesDir: path.join(source, 'composables'),
            directivesDir: path.join(source, 'directives'),
            localesDir: path.join(source, 'locales'),
            libDir: path.join(source, 'lib'),
            typesDir: path.join(source, 'types'),
            manifestPath: path.join(root, 'registry-manifest.json'),
            outputDir: path.join(root, 'registry'),
        };
        const adapter = new DiskFileSystemAdapter();
        const options = {
            fs: adapter,
            paths,
            metadata: { button: { ...COMPONENT_METADATA.button, dependencies: [] } },
            publicProjection: { button: { componentId: 'button', exports: [
                { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' as const },
            ] } },
            useLiveManifest: true,
        };
        const importer = (filename: string) => path.join(paths.componentsDir, 'button', filename);
        const formats = [['.d.ts', '.js'], ['.d.mts', '.mjs'], ['.d.cts', '.cjs']];
        try {
            await adapter.writeFile(importer('Button.vue'), '<template><button /></template>');
            for (const [declaration, module] of formats) {
                await adapter.writeFile(path.join(paths.typesDir, `internal${declaration}`), 'export interface T { value: string }');
                await adapter.writeFile(path.join(paths.typesDir, `augmentation${declaration}`), 'export {};');
                await adapter.writeFile(importer(`consumer${declaration}`), [
                    `import "../../types/augmentation${module}";`,
                    `export { T } from "../../types/internal${module}";`,
                ].join('\n'));
            }
            await runBuild(options);
            const { items } = await readRegistrySnapshot(adapter, paths.outputDir);
            const item = items.get('button')!;
            const files = new Map(item.files.map(file => [file.path, file.content]));
            expect(item.registryDependencies).toEqual([]);
            for (const [declaration, module] of formats) {
                expect(files.get(`components/ui/button/consumer${declaration}`)).toBe([
                    `import "@/types/augmentation${module}";`,
                    `export { T } from "@/types/internal${module}";`,
                ].join('\n'));
                expect(files.has(`types/internal${declaration}`)).toBe(true);
                expect(files.has(`types/augmentation${declaration}`)).toBe(true);
            }
            const incomplete = {
                ...item,
                files: item.files.filter(file => file.path !== 'types/internal.d.mts'),
            };
            expect(validateRegistryItemDelivery(incomplete, items)).toEqual([
                expect.stringContaining('references type module "@/types/internal.mjs"'),
            ]);
            const missing = path.join(paths.typesDir, 'internal.d.mts');
            fs.unlinkSync(missing);
            await expect(runBuild(options)).rejects.toThrow(/Unable to resolve module "\.\.\/\.\.\/types\/internal\.mjs".*consumer\.d\.mts/u);
            await adapter.writeFile(missing, 'export interface T { value: string }');
            for (const runtimeSource of ['import "../../types/internal.mjs";', 'export { type T } from "../../types/internal.mjs";']) {
                await adapter.writeFile(importer('runtime.mts'), runtimeSource);
                await expect(runBuild(options)).rejects.toThrow(/Unable to resolve runtime module "\.\.\/\.\.\/types\/internal\.mjs".*runtime\.mts.*Found only the TypeScript declaration/u);
            }
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('delivers configured template asset aliases, source-root and cross-component references', async () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-template-assets-'));
        const sourceRoot = path.join(root, 'src');
        const paths = {
            componentsDir: path.join(sourceRoot, 'components'),
            composablesDir: path.join(sourceRoot, 'composables'),
            directivesDir: path.join(sourceRoot, 'directives'),
            localesDir: path.join(sourceRoot, 'locales'),
            libDir: path.join(sourceRoot, 'lib'),
            typesDir: path.join(sourceRoot, 'types'),
            manifestPath: path.join(root, 'registry-manifest.json'),
            outputDir: path.join(root, 'registry'),
        };
        const button = 'src/components/button/Button.vue';
        const template = '<template><img srcset="art/icon.svg 1x, /src/lib/icon.svg?url#logo 2x">'
            + '<img src="../card/card.svg"><img src="@/assets/badge.svg"><img src="/public.svg"></template>';
        const svg = '<svg xmlns="http://www.w3.org/2000/svg"/>';
        function write(file: string, content: string) {
            const target = path.join(root, file);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, content);
        }
        try {
            write('tsconfig.json', JSON.stringify({ compilerOptions: { paths: { 'art/*': ['./src/lib/*'] } } }));
            write('src/env.d.ts', 'export {};');
            write(button, template);
            write('src/components/card/Card.vue', '<template><div /></template>');
            write('src/components/card/card.svg', svg);
            write('src/lib/icon.svg', svg);
            write('src/assets/badge.svg', svg);
            write('public/public.svg', svg);
            const manifest = scanComponentFiles(paths);
            expect(manifest.button.lib).toEqual(['icon.svg']);
            const options = {
                paths,
                manifest,
                metadata: { button: COMPONENT_METADATA.button, card: COMPONENT_METADATA.card },
                publicProjection: {
                    button: { componentId: 'button', exports: [
                        { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' as const },
                        { source: '../../types/new-type', sourceName: 'NewType', publicName: 'NewType', kind: 'type' as const },
                    ] },
                    card: { componentId: 'card', exports: [
                        { source: './Card.vue', sourceName: 'default', publicName: 'Card', kind: 'value' as const },
                    ] },
                },
            };
            const { compiler } = await createRegistryCompiler(options);

            const buildInputs = new Set<string>();
            const typeFile = 'src/types/new-type.ts';
            await expect(compiler.compileAll({ buildInputs })).rejects.toThrow(/Public projection source not found.*new-type/u);
            expect(buildInputs).toContain(path.join(root, typeFile));
            write(typeFile, 'export type NewType = string;');

            const { items } = await compiler.compileAll();
            const item = items.get('button')!;
            const files = new Map(item.files.map(file => [file.path, file.content]));
            expect(files.get('components/ui/button/Button.vue')).toContain('srcset="@/lib/icon.svg 1x, @/lib/icon.svg?url#logo 2x"');
            expect(files.get('components/ui/button/Button.vue')).toContain('src="/public.svg"');
            expect(files.get('components/ui/card/card.svg')).toBe(svg);
            expect(files.get('assets/badge.svg')).toBe(svg);
            expect(files.get('lib/icon.svg')).toBe(svg);
            expect(item.registryDependencies).not.toContain('card');
            expect(validateRegistryItemInternalImports(item, items)).toEqual([]);
            expect(validateRegistryItemInternalImports({
                ...item,
                files: item.files.filter(file => !file.path.endsWith('card.svg')),
            }, items)).toEqual([expect.stringContaining('references template asset "@/components/ui/card/card.svg"')]);

            const scriptAsset = '<script setup>import image from "../card/card.svg?url"; void image;</script>';
            write(button, scriptAsset);
            fs.unlinkSync(path.join(root, 'src/components/card/card.svg'));
            await expect(runBuild(options)).rejects.toThrow(/Unable to resolve module "\.\.\/card\/card\.svg\?url"/u);
            write('src/components/card/card.svg', svg);
            await runBuild(options);
            const consumerOnly = await readRegistrySnapshot(new DiskFileSystemAdapter(), paths.outputDir);
            const itemWithScriptAsset = consumerOnly.items.get('button')!;
            expect(itemWithScriptAsset.registryDependencies).toContain('card');
            expect(itemWithScriptAsset.files.filter(file => file.path === 'components/ui/card/card.svg')).toEqual([
                expect.objectContaining({ content: svg }),
            ]);
            expect(validateRegistryItemDelivery(itemWithScriptAsset, consumerOnly.items)).toEqual([]);
            write('src/components/card/Card.vue', '<template><img src="./card.svg"></template>');
            await runBuild(options);
            const snapshot = await readRegistrySnapshot(new DiskFileSystemAdapter(), paths.outputDir);
            expect(snapshot.items.get('button')?.registryDependencies).toContain('card');
            expect(snapshot.items.get('card')?.files).toContainEqual(expect.objectContaining({
                path: 'components/ui/card/card.svg',
                content: svg,
            }));

            write(button, '<template><img src="runtimeAlias/icon.svg"></template>');
            await expect(compiler.compileAll()).rejects.toThrow(/runtimeAlias\/icon\.svg.*configure its local alias in tsconfig paths/u);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it('publishes CSS sidecars and follows style resource paths from each source file', async () => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-style-assets-'));
        const paths = {
            componentsDir: path.join(root, 'src/components'),
            composablesDir: path.join(root, 'src/composables'),
            directivesDir: path.join(root, 'src/directives'),
            localesDir: path.join(root, 'src/locales'),
            libDir: path.join(root, 'src/lib'),
            typesDir: path.join(root, 'src/types'),
            manifestPath: path.join(root, 'registry-manifest.json'),
            outputDir: path.join(root, 'registry'),
        };
        const component = 'src/components/button/Button.vue';
        const sidecar = 'src/assets/print/print style.postcss';
        const scriptCss = 'src/components/button/sidecar/palette.pcss';
        const nestedCss = 'src/components/button/sidecar/nested/ink.css';
        const printIcon = 'src/assets/print/icon.svg';
        const scriptIcon = 'src/components/button/sidecar/icon.svg';
        const inlineIcon = 'src/assets/icon with (space).svg';
        const emojiIcon = 'src/assets/emoji😀.svg';
        const npmManifest = 'node_modules/fixture-style/package.json';
        const npmStyle = 'node_modules/fixture-style/print.css';
        const localStyle = 'src/components/button/fixture-style/main.css';
        const localIcon = 'src/components/button/fixture-style/icon.svg';
        const npmExports = { './main.css': { browser: './print.css' }, './icon.svg': './icon.svg' };
        const write = (filename: string, content: string) => {
            const target = path.join(root, filename);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, content);
        };
        try {
            write(component, [
                '<script setup>import "./sidecar/palette.pcss"; import Card from "../card/Card.vue";</script>',
                '<template><div /></template>',
                '<style scoped lang="postcss" src="../../assets/print/print style.postcss"></style>',
                '<style lang="pcss" src="theme/palette.pcss"></style>',
                '<style src="fixture-style/main.css"></style>',
                String.raw`<style lang="postcss">.badge { background: url('../../assets/icon\ with\ \(space\).svg?url#mark'), url(@fixture/icons/icon.svg?url), url(fixture-style/icon.svg); }</style>`,
                '<style>.emoji { background: url(../../assets/emoji😀.svg), url("../../assets/emoji😀.svg?url#mark"), url(/src/components/card/icon.svg?url#mark); }</style>',
            ].join('\n'));
            write('tsconfig.json', JSON.stringify({ compilerOptions: { paths: { 'theme/*': ['./src/components/button/sidecar/*'] } } }));
            write('src/env.d.ts', 'export {};');
            write('src/components/card/Card.vue', '<template><img src="./icon.svg" /></template>');
            write('src/components/card/icon.svg', '<svg id="card" />');
            write(sidecar, '.badge { background: url(icon.svg?url#mark), url(/common.svg); }');
            write(scriptCss, '@import url(theme/nested/ink.css); .badge { background: url(icon.svg?url#mark); }');
            write(nestedCss, '.ink { background: url(theme/icon.svg?url#mark); }');
            write(printIcon, '<svg id="print" />');
            write(scriptIcon, '<svg id="script" />');
            write(inlineIcon, '<svg id="inline" />');
            write(emojiIcon, '<svg id="emoji" />');
            write(localStyle, '.badge { color: blue; }');
            write(localIcon, '<svg id="local" />');
            write(npmManifest, JSON.stringify({ name: 'fixture-style', exports: npmExports }));
            write(npmStyle, '.badge { color: red; }');
            write('node_modules/fixture-style/icon.svg', '<svg id="npm" />');
            write('public/common.svg', '<svg id="public" />');
            const options = {
                paths,
                useLiveManifest: true,
                metadata: {
                    button: { ...COMPONENT_METADATA.button, dependencies: ['fixture-style'] },
                    card: { ...COMPONENT_METADATA.card, dependencies: ['@fixture/icons@1.0.0'] },
                },
                publicProjection: {
                    button: { componentId: 'button', exports: [
                        { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' as const },
                    ] },
                    card: { componentId: 'card', exports: [
                        { source: './Card.vue', sourceName: 'default', publicName: 'Card', kind: 'value' as const },
                    ] },
                },
            };
            const buildInputs = new Set<string>();
            await runBuild(options, buildInputs);
            const { items } = await readRegistrySnapshot(new DiskFileSystemAdapter(), paths.outputDir);
            const item = items.get('button')!;
            const files = new Map(item.files.map(file => [file.path, file.content]));
            expect(files.get('components/ui/button/Button.vue')).toContain('src="@/assets/print/print style.postcss"');
            expect(files.get('components/ui/button/Button.vue')).toContain('src="@/components/ui/button/sidecar/palette.pcss"');
            expect(files.get('components/ui/button/Button.vue')).toContain('src="fixture-style/main.css"');
            expect(files.get('components/ui/button/Button.vue')).toContain('url(@/components/ui/button/fixture-style/icon.svg)');
            expect(files.get('components/ui/button/Button.vue')).toContain("url('@/assets/icon%20with%20%28space%29.svg?url#mark')");
            expect(files.get('components/ui/button/Button.vue')).toContain('url(@fixture/icons/icon.svg?url)');
            expect(files.get('components/ui/button/Button.vue')).toContain('url(@/components/ui/card/icon.svg?url#mark)');
            expect(files.get('components/ui/button/Button.vue')).toContain(
                'url(@/assets/emoji%F0%9F%98%80.svg), url("@/assets/emoji%F0%9F%98%80.svg?url#mark")',
            );
            expect(files.get('assets/print/print style.postcss')).toContain('url(@/assets/print/icon.svg?url#mark), url(/common.svg)');
            expect(files.get('components/ui/button/sidecar/palette.pcss')).toBe(
                '@import url(@/components/ui/button/sidecar/nested/ink.css); .badge { background: url(@/components/ui/button/sidecar/icon.svg?url#mark); }',
            );
            expect(files.get('components/ui/button/sidecar/nested/ink.css')).toBe('.ink { background: url(@/components/ui/button/sidecar/icon.svg?url#mark); }');
            expect(files.get('assets/print/icon.svg')).toBe('<svg id="print" />');
            expect(files.get('components/ui/button/sidecar/icon.svg')).toBe('<svg id="script" />');
            expect(files.get('assets/icon with (space).svg')).toBe('<svg id="inline" />');
            expect(files.get('assets/emoji😀.svg')).toBe('<svg id="emoji" />');
            expect(files.get('components/ui/button/fixture-style/main.css')).toBe('.badge { color: blue; }');
            expect(files.get('components/ui/button/fixture-style/icon.svg')).toBe('<svg id="local" />');
            expect(buildInputs).toContain(path.join(root, npmManifest));
            expect(buildInputs).toContain(path.join(root, npmStyle));
            expect(files.has('assets/common.svg')).toBe(false);
            expect(item.registryDependencies).toContain('card');
            expect(validateRegistryItemDelivery({ ...item, dependencies: [] }, items))
                .toEqual([expect.stringContaining('references style asset "fixture-style/main.css"')]);
            const card = items.get('card')!;
            const missingNpmDeclaration = new Map(items).set('card', { ...card, dependencies: [] });
            expect(validateRegistryItemDelivery(item, missingNpmDeclaration))
                .toEqual([expect.stringContaining('references style asset "@fixture/icons/icon.svg?url"')]);
            await expect(runBuild({
                ...options,
                metadata: { ...options.metadata, card: COMPONENT_METADATA.card },
            })).rejects.toThrow('references style asset "@fixture/icons/icon.svg?url"');
            write(npmManifest, JSON.stringify({ name: 'fixture-style', exports: { './icon.svg': './icon.svg' } }));
            await expect(runBuild(options)).rejects.toThrow(/Unable to resolve style reference "fixture-style\/main\.css"/u);
            write(npmManifest, JSON.stringify({ name: 'fixture-style', exports: { './main.css': './missing.css' } }));
            await expect(runBuild(options)).rejects.toThrow(/Unable to resolve style reference "fixture-style\/main\.css"/u);
            write(npmManifest, JSON.stringify({ name: 'fixture-style', exports: npmExports }));
            for (const input of [sidecar, scriptCss, nestedCss, printIcon, scriptIcon, inlineIcon, emojiIcon]) {
                expect(buildInputs).toContain(path.join(root, input));
            }

            expect(validateRegistryItemDelivery({
                ...item,
                files: item.files.filter(file => file.path !== 'assets/print/icon.svg'),
            }, items)).toEqual([expect.stringContaining('references style asset "@/assets/print/icon.svg?url#mark"')]);
            expect(validateRegistryItemDelivery({
                ...item,
                files: [...item.files, { path: 'assets/unreachable.css', content: '', type: 'registry:ui' }],
            }, items)).toEqual([expect.stringContaining('File path "assets/unreachable.css"')]);

            fs.unlinkSync(path.join(root, printIcon));
            const failedInputs = new Set<string>();
            await expect(runBuild(options, failedInputs)).rejects.toThrow(/print style\.postcss.*references style asset "icon.svg\?url#mark"/u);
            expect(failedInputs).toContain(path.join(root, printIcon));
            await expect(readRegistrySnapshot(new DiskFileSystemAdapter(), paths.outputDir)).resolves.toBeDefined();
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it.each(['disk', 'VFS'])('reads %s tsconfig paths and package exports from the injected filesystem', async backend => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-resolver-metadata-'));
        const sourceRoot = path.join(root, 'src');
        const paths = {
            componentsDir: path.join(sourceRoot, 'components'),
            composablesDir: path.join(sourceRoot, 'composables'),
            directivesDir: path.join(sourceRoot, 'directives'),
            localesDir: path.join(sourceRoot, 'locales'),
            libDir: path.join(sourceRoot, 'lib'),
            typesDir: path.join(sourceRoot, 'types'),
            manifestPath: path.join(root, 'registry-manifest.json'),
            outputDir: path.join(root, 'registry'),
        };
        const adapter = backend === 'disk' ? new DiskFileSystemAdapter() : new MemoryFileSystemAdapter();
        const component = 'src/components/button/Button.vue';
        const packageDir = 'node_modules/fixture-style';
        const config = 'tsconfig.json';
        const baseConfig = 'configs/paths.json';
        const vue = (style: string, icon = 'art/icon.svg') =>
            `<template><img src="${icon}" /></template><style>.button { background: url(${style}); }</style>`;
        try {
            if (backend === 'VFS') {
                fs.writeFileSync(path.join(root, config), JSON.stringify({ compilerOptions: { paths: { 'art/*': ['./missing/*'] } } }));
                fs.mkdirSync(path.join(root, packageDir), { recursive: true });
                fs.writeFileSync(path.join(root, packageDir, 'package.json'), JSON.stringify({ name: 'fixture-style', exports: {} }));
            }
            const sources = {
                [config]: JSON.stringify({ extends: './configs/paths' }),
                [baseConfig]: JSON.stringify({ compilerOptions: { paths: { 'art/*': ['../src/assets/*'] } } }),
                [component]: vue('fixture-style/icon.svg'),
                'src/assets/icon.svg': '<svg id="alias" />',
                [`${packageDir}/package.json`]: JSON.stringify({
                    name: 'fixture-style',
                    exports: { './icon.svg': { browser: './browser.svg' }, './broken.svg': './absent.svg' },
                }),
                [`${packageDir}/browser.svg`]: '<svg id="browser" />',
                [`${packageDir}/private.svg`]: '<svg id="private" />',
            };
            await Promise.all(Object.entries(sources).map(([filename, content]) => adapter.writeFile(path.join(root, filename), content)));
            const { compiler } = await createRegistryCompiler({
                fs: adapter,
                paths,
                manifest: { button: { files: ['Button.vue'], composables: [], directives: [], lib: [] } },
                metadata: { button: { ...COMPONENT_METADATA.button, dependencies: ['fixture-style'] } },
                publicProjection: {
                    componentId: 'button',
                    exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
                },
            });
            const buildInputs = new Set<string>();
            const { items } = await compiler.compileAll({ buildInputs });
            const files = new Map(items.get('button')?.files.map(file => [file.path, file.content]));
            expect(files.get('assets/icon.svg')).toBe(sources['src/assets/icon.svg']);
            expect(files.get('components/ui/button/Button.vue')).toContain('src="@/assets/icon.svg"');
            expect(files.get('components/ui/button/Button.vue')).toContain('url(fixture-style/icon.svg)');
            for (const filename of [config, baseConfig, `${packageDir}/package.json`, `${packageDir}/browser.svg`]) {
                expect(buildInputs).toContain(path.join(root, filename));
            }

            for (const specifier of ['fixture-style/private.svg', 'fixture-style/broken.svg']) {
                await adapter.writeFile(path.join(root, component), vue(specifier));
                await expect(compiler.compileItem('button')).rejects.toThrow(`Unable to resolve style reference "${specifier}"`);
            }
            await adapter.writeFile(path.join(root, component), vue('fixture-style/icon.svg', 'art/absent.svg'));
            await expect(compiler.compileItem('button')).rejects.toThrow('Unable to resolve module "art/absent.svg"');

            await adapter.remove(path.join(root, packageDir), { recursive: true });
            await adapter.writeFile(path.join(root, component), vue('fixture-style/icon.svg'));
            const offlineInputs = new Set<string>();
            await expect(compiler.compileAll({ buildInputs: offlineInputs })).resolves.toMatchObject({ items });
            expect(offlineInputs).toContain(path.join(root, packageDir, 'package.json'));
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it.each([true, false])('resolves exact source and symbolic link paths with caseSensitive=%s', async caseSensitive => {
        const root = path.resolve('registry-alias-fixture');
        const source = path.join(root, 'src');
        const paths = {
            componentsDir: path.join(source, 'components'),
            composablesDir: path.join(source, 'composables'),
            directivesDir: path.join(source, 'directives'),
            localesDir: path.join(source, 'locales'),
            libDir: path.join(source, 'lib'),
            typesDir: path.join(source, 'types'),
            manifestPath: path.join(root, 'registry-manifest.json'),
            outputDir: path.join(root, 'registry'),
        };
        const adapter = new MemoryFileSystemAdapter({}, { caseSensitive });
        const component = path.join(paths.componentsDir, 'button/Button.vue');
        const file = 'export const label = "linked";';
        await adapter.writeFile(path.join(paths.libDir, 'Nested/label.ts'), file);
        await adapter.writeFile(path.join(paths.libDir, 'target/label.ts'), file);
        await adapter.symlink('target', path.join(paths.libDir, 'DirectoryLink'));
        await adapter.symlink('target/label.ts', path.join(paths.libDir, 'FileLink.ts'));
        const modules = ['Nested/label', 'DirectoryLink/label', 'FileLink'];
        if (caseSensitive) {
            await adapter.symlink('../target/label.ts', path.join(paths.libDir, 'Target/label.ts'));
            modules.push('Target/label');
        }
        const { compiler } = await createRegistryCompiler({
            fs: adapter,
            paths,
            manifest: { button: { files: ['Button.vue'], composables: [], directives: [], lib: [] } },
            metadata: { button: COMPONENT_METADATA.button },
            publicProjection: {
                componentId: 'button',
                exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
            },
        });
        const writeComponent = (specifier: string) => adapter.writeFile(component,
            `<script setup>import { label } from "${specifier}";</script><template>{{ label }}</template>`);

        for (const module of modules) {
            await writeComponent(`@/lib/${module}`);
            const { item } = await compiler.compileItem('button');
            expect(item.files).toContainEqual(expect.objectContaining({ path: `lib/${module}.ts`, content: file }));
        }
        for (const module of ['nested/label', 'Nested/Label', 'directoryLink/label', 'fileLink']) {
            const specifier = `@/lib/${module}`;
            await writeComponent(specifier);
            await expect(compiler.compileItem('button')).rejects.toThrow(`Unable to resolve module "${specifier}"`);
        }
    });

    it.each(['disk', 'VFS'])('resolves workspace tsconfig inheritance and shared sources on %s', async backend => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-resolver-workspace-'));
        const sourceRoot = path.join(root, 'packages/ui/src');
        const libDir = path.join(root, 'packages/shared/src/lib');
        const component = path.join(sourceRoot, 'components/button/Button.vue');
        const config = path.join(root, 'packages/ui/tsconfig.json');
        const baseConfig = path.join(root, 'configs/tsconfig.base.json');
        const sharedModule = path.join(libDir, 'format-label.ts');
        const unusedManifest = path.join(root, 'node_modules/unused/package.json');
        const adapter = backend === 'disk' ? new DiskFileSystemAdapter() : new MemoryFileSystemAdapter();
        const reads = vi.spyOn(adapter, 'readFile');
        const directories = vi.spyOn(adapter, 'readdir');
        try {
            await Promise.all([
                adapter.writeFile(config, JSON.stringify({ extends: '../../configs/tsconfig.base.json' })),
                adapter.writeFile(baseConfig, JSON.stringify({ compilerOptions: { paths: { 'workspace/*': ['../packages/shared/src/lib/*'] } } })),
                adapter.writeFile(sharedModule, 'export const label = "shared";'),
                adapter.writeFile(unusedManifest, JSON.stringify({ name: 'unused' })),
                adapter.writeFile(component, '<script setup>import { label } from "workspace/format-label";</script><template>{{ label }}</template>'),
            ]);
            const { compiler } = await createRegistryCompiler({
                fs: adapter,
                paths: {
                    componentsDir: path.join(sourceRoot, 'components'),
                    composablesDir: path.join(sourceRoot, 'composables'),
                    directivesDir: path.join(sourceRoot, 'directives'),
                    localesDir: path.join(sourceRoot, 'locales'),
                    libDir,
                    typesDir: path.join(sourceRoot, 'types'),
                    manifestPath: path.join(sourceRoot, '../registry-manifest.json'),
                    outputDir: path.join(root, 'registry'),
                },
                manifest: { button: { files: ['Button.vue'], composables: [], directives: [], lib: [] } },
                metadata: { button: COMPONENT_METADATA.button },
                publicProjection: {
                    componentId: 'button',
                    exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
                },
            });
            const buildInputs = new Set<string>();
            const { items } = await compiler.compileAll({ buildInputs });
            const files = new Map(items.get('button')?.files.map(file => [file.path, file.content]));
            expect(files.get('components/ui/button/Button.vue')).toContain('from "@/lib/format-label"');
            expect(files.get('lib/format-label.ts')).toBe('export const label = "shared";');
            for (const filename of [config, baseConfig, sharedModule]) expect(buildInputs).toContain(filename);
            expect(reads.mock.calls.some(([filename]) => filename === unusedManifest)).toBe(false);
            expect(directories.mock.calls.some(([directory]) => directory.startsWith(path.join(root, 'node_modules')))).toBe(false);

            await adapter.remove(baseConfig);
            const missingInputs = new Set<string>();
            await expect(compiler.compileAll({ buildInputs: missingInputs })).rejects.toThrow('tsconfig.base.json');
            expect(missingInputs).toContain(baseConfig);
        } finally {
            fs.rmSync(root, { recursive: true, force: true });
        }
    });

    it.each(['disk', 'VFS'])('uses the same source paths for manifest generation and %s registry delivery', async backend => {
        const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-registry-imports-'));
        try {
            const paths = {
                componentsDir: path.join(rootDir, 'src/components'),
                composablesDir: path.join(rootDir, 'src/composables'),
                directivesDir: path.join(rootDir, 'src/directives'),
                localesDir: path.join(rootDir, 'src/locales'),
                libDir: path.join(rootDir, 'src/lib'),
                typesDir: path.join(rootDir, 'src/types'),
                manifestPath: path.join(rootDir, 'registry-manifest.json'),
                outputDir: path.join(rootDir, 'registry'),
            };
            const sources = {
                'tsconfig.json': JSON.stringify({
                    compilerOptions: { paths: { '@/*': ['./src/*'] } },
                }),
                'src/components/button/Button.vue': [
                    '<script setup lang="ts">',
                    'import { adapter } from "../../lib/adapter.js";',
                    'import { Badge } from "@/components/ui/badge";',
                    'import { wrap } from "./sub";',
                    'import { variant } from "./helper.variant";',
                    'import svg from "./icon.svg?raw";',
                    'import styles from "./button.css?raw";',
                    'void adapter;',
                    'void Badge;',
                    'void wrap;',
                    'void variant;',
                    'void svg;',
                    'void styles;',
                    '</script>',
                    '<template><img src="./template.svg#icon" srcset="./template.svg 1x, ../../lib/art/poster.svg?image&amp;mode=light 2x"></template>',
                ].join('\n'),
                'src/components/button/helper.variant.ts': 'export const variant = "dotted";',
                'src/components/button/icon.svg': '<svg>\r\n<text>合法替换字符 �</text>\r\n</svg>',
                'src/components/button/button.css': '.button { color: red; }\r\n',
                'src/components/button/template.svg': '<svg><title>模板资源</title></svg>',
                'src/components/button/sub/index.ts': 'export { wrap } from "./wrap";',
                'src/components/button/sub/wrap.ts': [
                    'import { helper } from "./helper";',
                    'import Badge from "../../badge/Badge.vue";',
                    'export const wrap = [helper, Badge];',
                ].join('\n'),
                'src/components/button/sub/helper.ts': 'export const helper = "nested";',
                'src/components/button/helper.ts': 'export const helper = "root";',
                'src/components/badge/Badge.vue': '<template><span /></template>',
                'src/lib/adapter.ts': 'export { helper as adapter } from "./sub/helper.js";',
                'src/lib/sub/helper.ts': 'export { helper } from "@/composables/sub/helper";',
                'src/lib/art/poster.svg': '<svg><title>共享资源</title></svg>',
                'src/composables/sub/helper.ts': 'export const helper = "composable";',
            };
            for (const [relativePath, content] of Object.entries(sources)) {
                const filename = path.join(rootDir, relativePath);
                fs.mkdirSync(path.dirname(filename), { recursive: true });
                fs.writeFileSync(filename, content);
            }
            const manifest = scanComponentFiles(paths);
            expect(manifest.button.lib).toEqual(['adapter.ts', 'art/poster.svg']);
            expect(manifest.button.files).toContain('template.svg');
            fs.writeFileSync(paths.manifestPath, JSON.stringify(manifest));

            const vfs = backend === 'VFS' ? new MemoryFileSystemAdapter({
                ...Object.fromEntries(Object.entries(sources).map(([relativePath, content]) =>
                    [path.join(rootDir, relativePath), content],
                )),
                [paths.manifestPath]: JSON.stringify(manifest),
            }) : undefined;
            const publicProjection = {
                button: {
                    componentId: 'button',
                    exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' as const }],
                },
                badge: {
                    componentId: 'badge',
                    exports: [{ source: './Badge.vue', sourceName: 'default', publicName: 'Badge', kind: 'value' as const }],
                },
            };
            const { compiler } = await createRegistryCompiler({
                fs: vfs,
                paths,
                metadata: { button: COMPONENT_METADATA.button, badge: COMPONENT_METADATA.badge },
                publicProjection,
            });
            const { items } = await compiler.compileAll();
            const merged = await compiler.loadMergedRegistry();
            const item = items.get('button')!;
            const files = new Map(item.files.map(file => [file.path, file.content]));

            expect(files.get('components/ui/button/Button.vue')).toContain('from "@/lib/adapter.js"');
            expect(files.get('components/ui/button/Button.vue')).toContain('from "@/components/ui/button/sub/index"');
            expect(files.get('components/ui/button/Button.vue')).toContain('from "@/components/ui/badge"');
            expect(files.get('components/ui/button/Button.vue')).toContain('from "@/components/ui/button/helper.variant"');
            expect(files.get('components/ui/button/Button.vue')).toContain('from "@/components/ui/button/icon.svg?raw"');
            expect(files.get('components/ui/button/icon.svg')).toBe(sources['src/components/button/icon.svg']);
            expect(files.get('components/ui/button/Button.vue')).toContain('from "@/components/ui/button/button.css?raw"');
            expect(files.get('components/ui/button/button.css')).toBe(sources['src/components/button/button.css']);
            expect(files.get('components/ui/button/Button.vue')).toContain('src="./template.svg#icon"');
            expect(files.get('components/ui/button/Button.vue')).toContain('srcset="./template.svg 1x, @/lib/art/poster.svg?image&amp;mode=light 2x"');
            expect(files.get('components/ui/button/template.svg')).toBe(sources['src/components/button/template.svg']);
            expect(files.get('lib/art/poster.svg')).toBe(sources['src/lib/art/poster.svg']);
            expect(files.get('components/ui/button/sub/index.ts')).toContain('from "@/components/ui/button/sub/wrap"');
            expect(files.get('components/ui/button/sub/wrap.ts')).toContain('from "@/components/ui/button/sub/helper"');
            expect(files.get('components/ui/button/sub/wrap.ts')).toContain('from "@/components/ui/badge/Badge.vue"');
            expect(files.get('lib/adapter.ts')).toContain('from "@/lib/sub/helper.js"');
            expect(files.get('lib/sub/helper.ts')).toContain('from "@/composables/sub/helper"');
            expect(files.get('composables/sub/helper.ts')).toContain('export const helper');
            expect(item.registryDependencies).toContain('badge');
            expect(items.get('badge')?.files.map(file => file.path)).toContain('components/ui/badge/Badge.vue');
            expect([...items.values()].flatMap(entry => validateRegistryItemInternalImports(entry, items))).toEqual([]);

            const incomplete = { ...item, files: item.files.filter(file => file.path !== 'lib/sub/helper.ts') };
            expect(validateRegistryItemInternalImports(incomplete, items)).toEqual([
                expect.stringContaining('imports runtime module "@/lib/sub/helper.js"'),
            ]);
            const missingAsset = {
                ...item,
                files: item.files.filter(file => file.path !== 'lib/art/poster.svg'),
            };
            expect(validateRegistryItemInternalImports(missingAsset, items)).toEqual([
                expect.stringContaining('references template asset "@/lib/art/poster.svg?image&mode=light"'),
            ]);

            const scopedPaths = { ...paths, libDir: path.join(paths.componentsDir, 'button/lib') };
            const scopedSource = path.join(paths.componentsDir, 'button/Button.vue');
            const scopedHelper = path.join(scopedPaths.libDir, 'helper.ts');
            const scopedContent = '<script setup>import { helper } from "./lib/helper"; void helper;</script>';
            const helper = 'export const helper = true;';
            fs.mkdirSync(scopedPaths.libDir, { recursive: true });
            fs.writeFileSync(scopedSource, scopedContent);
            fs.writeFileSync(scopedHelper, helper);
            await vfs?.writeFile(scopedSource, scopedContent);
            await vfs?.writeFile(scopedHelper, helper);
            const { compiler: scopedCompiler } = await createRegistryCompiler({
                fs: vfs,
                paths: scopedPaths,
                manifest: scanComponentFiles(scopedPaths),
                metadata: { button: COMPONENT_METADATA.button, badge: COMPONENT_METADATA.badge },
                publicProjection,
            });
            const { item: scopedItem } = await scopedCompiler.compileItem('button');
            const scopedFiles = new Map(scopedItem.files.map(file => [file.path, file.content]));

            expect(scopedFiles.get('components/ui/button/Button.vue')).toContain('from "@/components/ui/button/lib/helper"');
            expect(scopedFiles.get('components/ui/button/lib/helper.ts')).toBe(helper);
            expect(validateRegistryItemInternalImports(scopedItem, items)).toEqual([]);

            const binaryPath = path.join(paths.componentsDir, 'button/icon.png');
            const invalidUtf8 = Uint8Array.of(0x89, 0x50, 0x4e, 0x47);
            fs.writeFileSync(binaryPath, invalidUtf8);
            await vfs?.writeFile(binaryPath, invalidUtf8);

            for (const importBinary of [
                '<script setup>import icon from "./icon.png"; void icon;</script>',
                '<template><img src="./icon.png"></template>',
            ]) {
                fs.writeFileSync(scopedSource, importBinary);
                await vfs?.writeFile(scopedSource, importBinary);
                await expect(scopedCompiler.compileItem('button')).rejects.toThrow(/icon\.png.*UTF-8/u);
            }

            for (const [source, specifier] of [
                ['<script setup>import { adapter } from "../lib/adapter"; void adapter;</script>', '../lib/adapter'],
                ['<script setup>import { helper } from "@/composables/missing"; void helper;</script>', '@/composables/missing'],
                ['<template><img src="./missing.svg"></template>', './missing.svg'],
            ]) {
                fs.writeFileSync(scopedSource, source);
                await vfs?.writeFile(scopedSource, source);
                await expect(compiler.compileItem('button', merged)).rejects.toThrow(`Unable to resolve module "${specifier}"`);
            }
        } finally {
            fs.rmSync(rootDir, { recursive: true, force: true });
        }
    });

    it('compiles Popconfirm dependencies and imports to registry distribution aliases', async () => {
        const { compiler } = await createRegistryCompiler({ validateManifestFreshness: false });
        const { item } = await compiler.compileItem('popconfirm');
        const { items } = await compiler.compileAll();
        const componentFile = item.files.find(file => file.path === 'components/ui/popconfirm/Popconfirm.vue');

        expect(componentFile).toBeDefined();
        expect(item.registryDependencies).toEqual(expect.arrayContaining(['button', 'popover']));
        expect(componentFile?.content).toContain("from '@/components/ui/popover'");
        expect(componentFile?.content).toContain("from '@/components/ui/button'");
        expect(componentFile?.content).not.toContain("from '@/components/popover'");
        expect(componentFile?.content).not.toContain("from '@/components/button'");
        expect(validateRegistryItemInternalImports(item, items)).toEqual([]);

        const sourceAliasItem = {
            ...item,
            files: item.files.map(file => file.path === componentFile?.path
                ? {
                    ...file,
                    content: file.content.replace(
                        "from '@/components/ui/popover'",
                        "from '@/components/popover'",
                    ),
                }
                : file),
        };

        expect(validateRegistryItemInternalImports(sourceAliasItem, items)).toEqual(
            expect.arrayContaining([expect.stringContaining('"@/components/popover"')]),
        );
    });
});
