import { AVAILABLE_COMPONENTS, CURRENT_CONFIG_VERSION, SCHEMA_URL } from '../../src/lib/constants.js';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import fs from 'fs-extra';
import { expect, it } from 'vitest';
import { scanComponentFiles } from 'brutx-shared-vue/scan';
import { compileRegistry, DiskEmitter, DiskFileSystemAdapter } from '../../../registry/src/index.js';
import { validateRegistryItemDelivery } from '../../../registry/src/compiler/delivery-validation.js';
import { ComponentMutationEngine, ensureUtilsFile, writeComponentFiles } from '../../src/api.js';
import { ProjectContext } from '../../src/lib/project-context.js';
import { localRegistry, runCli, runNodeProcess, useTestProject } from './helpers.js';

const uiRoot = new URL('../../../ui/', import.meta.url);
const vueTscPath = createRequire(new URL('package.json', uiRoot)).resolve('vue-tsc/bin/vue-tsc.js');
const uiDependencies = fileURLToPath(new URL('node_modules/', uiRoot));
const vueCompilerOptions = { strictTemplates: true };
const tscPath = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const execFileAsync = promisify(execFile);
const consumerTypecheckTimeoutMs = 30_000;
const fullRegistryTypecheckTimeoutMs = 60_000;

it('全量安装后按严格模板检查组件和共享模块', async test => {
    const project = await useTestProject(test);
    const init = await runCli(project, ['init', '--yes', '--force']);
    expect(init.code, init.stderr || init.stdout).toBe(0);
    const install = await runCli(project, ['add', '--all', '--yes', '--no-cache', '--registry', localRegistry]);
    expect(install.code, install.stderr || install.stdout).toBe(0);

    const installed = await fs.readdir(path.join(project.root, 'src/components/ui'));
    expect(installed.sort()).toEqual([...AVAILABLE_COMPONENTS].sort());

    await fs.symlink(uiDependencies, path.join(project.root, 'node_modules'), 'junction');
    await fs.writeJson(path.join(project.root, 'tsconfig.json'), {
        compilerOptions: {
            target: 'ES2022', module: 'ESNext', moduleResolution: 'Bundler', strict: true,
            skipLibCheck: true, paths: { '@/*': ['./src/*'] }, types: ['vite/client'],
        },
        vueCompilerOptions,
        include: ['src/**/*.ts', 'src/**/*.vue'],
    });
    const result = await runNodeProcess(project, [vueTscPath, '--noEmit', '--pretty', 'false']);
    expect(result.code, result.stdout || result.stderr).toBe(0);
}, fullRegistryTypecheckTimeoutMs);

it('installs a Registry component with JSX and TSX under custom aliases', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-project-components-'));
    const author = path.join(root, 'author');
    const consumer = path.join(root, 'consumer');
    const registry = path.join(root, 'registry');
    const paths = {
        componentsDir: path.join(author, 'src/components'),
        composablesDir: path.join(author, 'src/composables'),
        directivesDir: path.join(author, 'src/directives'),
        libDir: path.join(author, 'src/lib'),
        localesDir: path.join(author, 'src/locales'),
        typesDir: path.join(author, 'src/types'),
        manifestPath: path.join(author, 'registry-manifest.json'),
        outputDir: registry,
    };
    const demoDir = path.join(paths.componentsDir, 'demo');

    try {
        await Promise.all([
            fs.outputFile(path.join(demoDir, 'TsxDemo.tsx'),
                "import { Box } from '../../lib/box'\nexport const TsxDemo = () => <Box />\n"),
            fs.outputFile(path.join(demoDir, 'JsxDemo.jsx'),
                "import { Box } from '../../lib/box'\nexport const JsxDemo = () => <Box />\n"),
            fs.outputFile(path.join(demoDir, 'VueDemo.vue'),
                "<script setup lang=\"ts\">\nimport { Box } from '../../lib/box'\n</script>\n<template><Box /></template>\n"),
            fs.outputFile(path.join(paths.libDir, 'box.ts'),
                "export { Box } from './render-box'\n"),
            fs.outputFile(path.join(paths.libDir, 'render-box.ts'), 'export const Box = () => null\n'),
            fs.outputJson(path.join(consumer, 'components.json'), {
                $schema: SCHEMA_URL,
                $version: CURRENT_CONFIG_VERSION,
                tailwind: { config: '', css: 'src/index.css' },
                style: 'brutalism',
                aliases: { components: '@/kit', utils: '@/lib/utils', composables: '@/composables' },
                sharedBase: '@/foundation',
            }),
            fs.outputJson(path.join(consumer, 'tsconfig.json'), {
                compilerOptions: {
                    module: 'ESNext', moduleResolution: 'Bundler', strict: true, jsx: 'preserve',
                    allowJs: true, checkJs: true, paths: { '@/*': ['./src/*'] }, types: [],
                },
                files: ['src/main.ts'],
            }),
            fs.outputFile(path.join(consumer, 'src/main.ts'),
                "import { JsxDemo, TsxDemo } from '@/kit/ui/demo'\nexport { JsxDemo, TsxDemo }\n"),
        ]);

        const compiled = await compileRegistry({
            paths,
            manifest: scanComponentFiles(paths),
            metadata: {
                demo: {
                    name: 'demo', title: 'Demo', titleZh: '示例', description: 'Fixture',
                    category: 'action', kind: 'component', dependencies: [], examples: [],
                },
            },
            publicProjection: {
                demo: {
                    componentId: 'demo',
                    exports: ['TsxDemo', 'JsxDemo'].map(name => ({
                        source: `./${name}`, sourceName: name, publicName: name, kind: 'value',
                    })),
                },
            },
        });
        await new DiskEmitter(new DiskFileSystemAdapter()).emit(compiled, registry);

        const context = await ProjectContext.load(consumer);
        const engine = new ComponentMutationEngine(context);
        const plan = await engine.planInstall({ components: ['demo'], registryOverride: pathToFileURL(registry).href, useCache: false });
        const result = await engine.execute(plan, { skipDependencies: true });
        expect(result.succeeded).toEqual(['demo']);

        const typecheck = await execFileAsync(process.execPath, [tscPath, '--noEmit'], { cwd: consumer })
            .then(() => '', error => error.stdout || error.stderr || String(error));
        expect(typecheck).toBe('');
        const vueSource = await fs.readFile(path.join(consumer, 'src/kit/ui/demo/VueDemo.vue'), 'utf8');
        expect(vueSource).toContain("from '@/foundation/lib/box'");
    } finally {
        await fs.remove(root);
    }
});

it('installs Registry JavaScript specifiers for shared utils and ordinary lib files', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-project-utils-'));
    const author = path.join(root, 'author');
    const registry = path.join(root, 'registry');
    const paths = {
        componentsDir: path.join(author, 'src/components'),
        composablesDir: path.join(author, 'src/composables'),
        directivesDir: path.join(author, 'src/directives'),
        libDir: path.join(author, 'src/lib'),
        localesDir: path.join(author, 'src/locales'),
        typesDir: path.join(author, 'src/types'),
        manifestPath: path.join(author, 'registry-manifest.json'),
        outputDir: registry,
    };
    const workspace = path.join(root, 'workspace');
    const tsconfig = {
        compilerOptions: {
            module: 'ESNext', moduleResolution: 'Bundler', strict: true,
            target: 'ES2022', paths: { '@/*': ['./src/*'] }, types: [],
        },
        vueCompilerOptions,
        include: ['src/**/*.vue', 'src/**/*.ts'],
    };

    try {
        await Promise.all([
            fs.symlink(uiDependencies, path.join(root, 'node_modules'), 'junction'),
            fs.outputFile(path.join(workspace, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n'),
            fs.outputFile(path.join(paths.componentsDir, 'demo/Demo.vue'), [
                '<script setup lang="ts">',
                "import { cn } from '../../lib/utils.js'",
                "import { demoClass } from '../../lib/utils-demo.js'",
                'const classes = cn(demoClass)',
                '</script>',
                '<template><div :class="classes"><img src="../../assets/demo.svg?url#icon" alt="Demo"></div></template>',
            ].join('\n')),
            fs.outputFile(path.join(author, 'src/assets/demo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>'),
            fs.outputFile(path.join(paths.libDir, 'utils.ts'), 'export const cn = (...args: string[]) => args.join(" ")\n'),
            fs.outputFile(path.join(paths.libDir, 'utils-demo.ts'), "export { demoClass } from './demo-constants.js'\n"),
            fs.outputFile(path.join(paths.libDir, 'demo-constants.ts'), 'export const demoClass = "block"\n'),
        ]);
        const compiled = await compileRegistry({
            paths,
            manifest: scanComponentFiles(paths),
            metadata: {
                demo: {
                    name: 'demo', title: 'Demo', titleZh: '示例', description: 'Fixture',
                    category: 'action', kind: 'component', dependencies: [], examples: [],
                },
            },
            publicProjection: {
                demo: { componentId: 'demo', exports: [{
                    source: './Demo.vue', sourceName: 'default', publicName: 'Demo', kind: 'value',
                }] },
            },
        });
        const item = compiled.items.get('demo');
        if (!item) throw new Error('Expected a compiled Registry item for demo');
        expect(validateRegistryItemDelivery(item, compiled.items)).toEqual([]);
        expect(item.files.map(file => file.path)).not.toContain('lib/utils.ts');
        expect(item.files.find(file => file.path.endsWith('/Demo.vue'))?.content).toContain("from '@/lib/utils.js'");
        await new DiskEmitter(new DiskFileSystemAdapter()).emit(compiled, registry);

        const consumers = [
            {
                cwd: path.join(root, 'default'), utilsAlias: undefined,
                utilsTarget: 'lib/utils', libTarget: 'lib',
            },
            {
                cwd: path.join(workspace, 'packages/app'), utilsAlias: '@/lib/utils', sharedBase: '@/foundation',
                utilsTarget: 'foundation/utils', libTarget: 'foundation/lib',
            },
            {
                cwd: path.join(root, 'custom'), utilsAlias: '@/tools/classnames.ts',
                utilsTarget: 'tools/classnames', libTarget: 'tools',
            },
            {
                cwd: path.join(root, 'exact'), utilsAlias: '@/lib/utils', exactUtils: true,
                utilsTarget: 'tools/classnames', libTarget: 'tools',
            },
            {
                cwd: path.join(root, 'exact-js'), utilsAlias: '@/helpers.js', exactUtils: true,
                utilsTarget: 'tools/classnames', libTarget: 'tools',
            },
            {
                cwd: path.join(root, 'api-exact'), utilsAlias: '@/lib/utils', exactUtils: true, directWrite: true,
                utilsTarget: 'tools/classnames', libTarget: 'tools',
            },
        ];
        for (const { cwd, utilsAlias, sharedBase, exactUtils, directWrite, utilsTarget, libTarget } of consumers) {
            const aliases = { ...tsconfig.compilerOptions.paths };
            if (exactUtils && utilsAlias) Object.assign(aliases, { [utilsAlias]: [`./src/${utilsTarget}.ts`] });
            await Promise.all([
                fs.ensureDir(path.join(cwd, 'src')),
                fs.outputJson(path.join(cwd, 'components.json'), {
                    $schema: SCHEMA_URL,
                    $version: CURRENT_CONFIG_VERSION,
                    tailwind: { config: '', css: 'src/index.css' },
                    style: 'brutalism', aliases: { components: '@/kit', utils: utilsAlias ?? '@/lib/utils', composables: '@/composables' }, sharedBase,
                }),
                fs.outputJson(path.join(cwd, 'tsconfig.json'), {
                    ...tsconfig, compilerOptions: { ...tsconfig.compilerOptions, paths: aliases },
                }),
            ]);
            const context = await ProjectContext.load(cwd);
            if (directWrite) {
                await ensureUtilsFile(context);
                const result = await writeComponentFiles(context, [item]);
                await result.transaction?.commit();
                expect(result.added).toEqual(['demo']);
            } else {
                const engine = new ComponentMutationEngine(context);
                const plan = await engine.planInstall({ components: ['demo'], registryOverride: pathToFileURL(registry).href, useCache: false });
                const result = await engine.execute(plan, { skipDependencies: true });
                expect(result.succeeded).toEqual(['demo']);
            }
            expect(await fs.pathExists(path.join(cwd, 'src', `${utilsTarget}.ts`))).toBe(true);
            expect(await fs.pathExists(path.join(cwd, 'src', libTarget, 'utils-demo.ts'))).toBe(true);

            const vueSource = await fs.readFile(path.join(cwd, 'src/kit/ui/demo/Demo.vue'), 'utf8');
            expect(vueSource).toContain(`from '${exactUtils ? utilsAlias : `@/${utilsTarget}.js`}'`);
            expect(vueSource).toContain(`from '${exactUtils ? '../../..' : '@'}/${libTarget}/utils-demo.js'`);
            const assetRelative = sharedBase ? 'foundation/assets' : 'assets';
            expect(vueSource).toContain(`src="../../../${assetRelative}/demo.svg?url#icon"`);
            expect(await fs.pathExists(path.join(cwd, 'src', assetRelative, 'demo.svg'))).toBe(true);
            if (exactUtils) {
                expect(context.transformImports("import '@/lib/utils.js?mode=fixture#entry'", 'fixture.ts'))
                    .toBe(`import '${utilsAlias}?mode=fixture#entry'`);
                const libSource = await fs.readFile(path.join(cwd, 'src', libTarget, 'utils-demo.ts'), 'utf8');
                expect(libSource).toContain("from './demo-constants.js'");
            }
        }
        const projects = consumers.map(({ cwd }) => path.relative(root, path.join(cwd, 'tsconfig.json')));
        const typecheck = await execFileAsync(process.execPath, [vueTscPath, '--build', ...projects, '--noEmit'], { cwd: root })
            .then(() => '', error => error.stdout || error.stderr || String(error));
        expect(typecheck).toBe('');
    } finally {
        await fs.remove(root);
    }
}, consumerTypecheckTimeoutMs);

it('installs type dependencies referenced only by Vue generics and JavaScript JSDoc', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'brutx-project-type-queries-'));
    const author = path.join(root, 'author');
    const consumer = path.join(root, 'consumer');
    const registry = path.join(root, 'registry');
    const paths = {
        componentsDir: path.join(author, 'src/components'),
        composablesDir: path.join(author, 'src/composables'),
        directivesDir: path.join(author, 'src/directives'),
        libDir: path.join(author, 'src/lib'),
        localesDir: path.join(author, 'src/locales'),
        typesDir: path.join(author, 'src/types'),
        manifestPath: path.join(author, 'registry-manifest.json'),
        outputDir: registry,
    };
    const files = [
        ['Demo.vue', 'default', [
            `<script setup lang="ts" generic="T extends import('../../types/vue-shape').Shape, U = import('../../types/vue-default').Default">`,
            'defineProps<{ value: T; optional?: U }>();',
            '</script>',
            '<template><span>{{ value.color }}</span></template>',
        ].join('\n')],
        ['js-demo.js', 'jsDemo', [
            '/** @type {import("../../types/js-shape").Shape} */',
            'export const jsDemo = { color: "red" };',
        ].join('\n')],
        ['jsx-demo.jsx', 'jsxDemo', [
            '/** @returns {import("../../types/jsx-shape").Shape} */',
            'export function jsxDemo() { return { color: "blue" }; }',
            'const Preview = () => null;',
            'export const preview = () => <Preview />;',
        ].join('\n')],
    ] as const;
    const shapeModules = ['vue-shape', 'js-shape', 'jsx-shape'];
    const typeModules = [...shapeModules, 'vue-default'];
    const compilerOptions = {
        module: 'ESNext', moduleResolution: 'Bundler', strict: true, jsx: 'preserve',
        allowJs: true, checkJs: true, paths: { '@/*': ['./src/*'] }, types: [],
    };

    try {
        await Promise.all([
            fs.symlink(uiDependencies, path.join(root, 'node_modules'), 'junction'),
            ...files.map(([filename, , source]) => fs.outputFile(path.join(paths.componentsDir, 'demo', filename), source)),
            ...shapeModules.map(name => fs.outputFile(path.join(paths.typesDir, `${name}.ts`), 'export interface Shape { color: string }\n')),
            fs.outputFile(path.join(paths.typesDir, 'vue-default.ts'), 'export type Default = string\n'),
            fs.outputJson(path.join(consumer, 'components.json'), {
                $schema: SCHEMA_URL,
                $version: CURRENT_CONFIG_VERSION,
                tailwind: { config: '', css: 'src/index.css' },
                style: 'brutalism',
                aliases: { components: '@/kit', utils: '@/lib/utils', composables: '@/composables' },
                sharedBase: '@/foundation',
            }),
            fs.outputJson(path.join(consumer, 'tsconfig.json'), { compilerOptions, vueCompilerOptions, include: ['src/**/*'] }),
            fs.outputJson(path.join(consumer, 'tsconfig.js.json'), { compilerOptions, include: ['src/**/*.js', 'src/**/*.jsx'] }),
        ]);
        const compiled = await compileRegistry({
            paths,
            manifest: scanComponentFiles(paths),
            metadata: {
                demo: {
                    name: 'demo', title: 'Demo', titleZh: '示例', description: 'Fixture',
                    category: 'action', kind: 'component', dependencies: [], examples: [],
                },
            },
            publicProjection: {
                demo: {
                    componentId: 'demo',
                    exports: files.map(([filename, sourceName]) => ({
                        source: `./${filename}`, sourceName, publicName: sourceName === 'default' ? 'Demo' : sourceName, kind: 'value',
                    })),
                },
            },
        });
        const item = compiled.items.get('demo');
        if (!item) throw new Error('Expected a compiled Registry item for demo');
        expect(item.files.map(file => file.path)).toEqual(expect.arrayContaining(typeModules.map(name => `types/${name}.ts`)));
        expect(validateRegistryItemDelivery(item, compiled.items)).toEqual([]);
        await new DiskEmitter(new DiskFileSystemAdapter()).emit(compiled, registry);

        const engine = new ComponentMutationEngine(await ProjectContext.load(consumer));
        const plan = await engine.planInstall({ components: ['demo'], registryOverride: pathToFileURL(registry).href, useCache: false });
        expect((await engine.execute(plan, { skipDependencies: true })).succeeded).toEqual(['demo']);
        for (const [filename, , source] of files) {
            const installed = await fs.readFile(path.join(consumer, 'src/kit/ui/demo', filename), 'utf8');
            expect(installed).toBe(source.replaceAll('../../types/', '@/foundation/types/'));
        }

        const compilerChecks = [[vueTscPath, 'tsconfig.json'], [tscPath, 'tsconfig.js.json']];
        for (const [compiler, config] of compilerChecks) {
            const typecheck = await execFileAsync(process.execPath, [compiler, '--project', config, '--noEmit'], { cwd: consumer })
                .then(() => '', error => error.stdout || error.stderr || String(error));
            expect(typecheck, config).toBe('');
        }
    } finally {
        await fs.remove(root);
    }
}, consumerTypecheckTimeoutMs);
