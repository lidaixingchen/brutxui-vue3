import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { COMPONENT_METADATA } from 'brutx-shared-vue';
import { scanComponentFiles } from 'brutx-shared-vue/scan';
import { validateRegistryItemInternalImports } from '../../scripts/validate-utils.js';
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
            const { compiler } = await createRegistryCompiler({
                paths,
                manifest,
                metadata: { button: COMPONENT_METADATA.button, card: COMPONENT_METADATA.card },
                publicProjection: {
                    button: { componentId: 'button', exports: [
                        { source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' },
                        { source: '../../types/new-type', sourceName: 'NewType', publicName: 'NewType', kind: 'type' },
                    ] },
                    card: { componentId: 'card', exports: [
                        { source: './Card.vue', sourceName: 'default', publicName: 'Card', kind: 'value' },
                    ] },
                },
            });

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

            write(button, '<template><img src="runtimeAlias/icon.svg"></template>');
            await expect(compiler.compileAll()).rejects.toThrow(/runtimeAlias\/icon\.svg.*configure its local alias in tsconfig paths/u);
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
            const { compiler } = await createRegistryCompiler({
                fs: vfs,
                paths,
                metadata: { button: COMPONENT_METADATA.button, badge: COMPONENT_METADATA.badge },
                publicProjection: {
                    button: {
                        componentId: 'button',
                        exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
                    },
                    badge: {
                        componentId: 'badge',
                        exports: [{ source: './Badge.vue', sourceName: 'default', publicName: 'Badge', kind: 'value' }],
                    },
                },
            });
            const { items } = await compiler.compileAll();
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
            expect(validateRegistryItemInternalImports(incomplete)).toEqual([
                expect.stringContaining('imports "@/lib/sub/helper.js"'),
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
                publicProjection: {
                    componentId: 'button',
                    exports: [{ source: './Button.vue', sourceName: 'default', publicName: 'Button', kind: 'value' }],
                },
            });
            const { item: scopedItem } = await scopedCompiler.compileItem('button');
            const scopedFiles = new Map(scopedItem.files.map(file => [file.path, file.content]));

            expect(scopedFiles.get('components/ui/button/Button.vue')).toContain('from "@/components/ui/button/lib/helper"');
            expect(scopedFiles.get('components/ui/button/lib/helper.ts')).toBe(helper);
            expect(validateRegistryItemInternalImports(scopedItem)).toEqual([]);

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
        } finally {
            fs.rmSync(rootDir, { recursive: true, force: true });
        }
    });

    it('compiles Popconfirm dependencies and imports to registry distribution aliases', async () => {
        const { compiler } = await createRegistryCompiler({ validateManifestFreshness: false });
        const { item } = await compiler.compileItem('popconfirm');
        const { item: locale } = await compiler.compileLocaleZhCn();
        const items = new Map([[locale.name, locale]]);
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
