import { describe, it, expect, beforeEach } from 'vitest';
import path from 'path';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';
import { ProjectContext } from '../src/lib/project-context.js';
import { projectRegistryFiles } from '../src/lib/component-files.js';
import { readConfig } from '../src/lib/config.js';
import type { BrutalistConfig } from '../src/lib/types.js';

describe('ProjectContext', () => {
    let fs: MemoryFileSystemAdapter;
    const projectCwd = process.platform === 'win32' ? 'C:/workspace/my-vue-app' : '/workspace/my-vue-app';

    const sampleConfig: BrutalistConfig = {
        $schema: 'https://brutx.dev/schema.json',
        $version: 1,
        style: 'brutalism',
        tailwind: {
            config: 'tailwind.config.js',
            css: 'src/assets/main.css',
        },
        aliases: {
            components: '@/components',
            utils: '@/lib/utils',
            composables: '@/composables',
        },
    };

    const sampleTsConfig = {
        compilerOptions: {
            baseUrl: '.',
            paths: {
                '@/*': ['./src/*'],
            },
        },
    };

    beforeEach(async () => {
        fs = new MemoryFileSystemAdapter({
            [path.join(projectCwd, 'package.json')]: JSON.stringify({
                name: 'my-vue-app',
                dependencies: { vue: '^3.5.0' },
            }),
            [path.join(projectCwd, 'pnpm-lock.yaml')]: '',
            [path.join(projectCwd, 'tsconfig.json')]: JSON.stringify(sampleTsConfig),
            [path.join(projectCwd, 'components.json')]: JSON.stringify(sampleConfig),
            [path.join(projectCwd, 'src/assets/main.css')]: '@import "tailwindcss";',
        });
    });

    it('should load initialized project and detect environment', async () => {
        const ctx = await ProjectContext.load(projectCwd, { fs });

        expect(ctx.isConfigured).toBe(true);
        expect(ctx.config).toEqual(sampleConfig);
        expect(ctx.requireConfig()).toEqual(sampleConfig);
        expect(ctx.env.packageManager).toBe('pnpm');
        expect(ctx.env.projectType).toBe('vite-vue-src');
        expect(ctx.env.hasSrc).toBe(true);
        expect(ctx.env.isNuxt).toBe(false);
        expect(ctx.registry).toBeDefined();
        expect(ctx.registry).toBe(ctx.registry);
    });

    it.each(['@', '~', 'src'])('projects template assets from their installed locations with %s paths', async alias => {
        const config = {
            ...sampleConfig,
            aliases: { ...sampleConfig.aliases, components: `${alias}/kit`, utils: `${alias}/lib/utils` },
            sharedBase: `${alias}/foundation`,
        };
        await fs.writeFile(path.join(projectCwd, 'components.json'), JSON.stringify(config), 'utf-8');
        const paths = alias === 'src' ? {} : { [`${alias}/*`]: ['./src/*'] };
        await fs.writeFile(path.join(projectCwd, 'tsconfig.json'), JSON.stringify({ compilerOptions: { paths } }), 'utf-8');
        const context = await ProjectContext.load(projectCwd, { fs });
        const [source, sharedAsset, crossComponentAsset] = await projectRegistryFiles(context, [
            {
                path: 'components/ui/button/Button.vue', type: 'registry:ui',
                content: '<template><img srcset="@/assets/art.svg?url#logo 1x, @/components/ui/card/card.svg 2x"></template>',
            },
            { path: 'assets/art.svg', type: 'registry:lib', content: '<svg />' },
            { path: 'components/ui/card/card.svg', type: 'registry:lib', content: '<svg />' },
        ]);
        expect(sharedAsset.relativePath).toBe('src/foundation/assets/art.svg');
        expect(crossComponentAsset.relativePath).toBe('src/kit/ui/card/card.svg');
        expect(source.content).toContain('srcset="../../../foundation/assets/art.svg?url#logo 1x, ../card/card.svg 2x"');
        expect(source.imports).toEqual({
            'template:@/assets/art.svg?url#logo': '../../../foundation/assets/art.svg?url#logo',
            'template:@/components/ui/card/card.svg': '../card/card.svg',
        });
    });

    it.each([undefined, '@/foundation'])('projects CSS URLs and style src from their actual paths with sharedBase %s', async sharedBase => {
        const aliases = { ...sampleConfig.aliases, components: '@/kit' };
        await fs.writeFile(path.join(projectCwd, 'components.json'), JSON.stringify({
            ...sampleConfig, aliases, sharedBase,
        }), 'utf-8');
        const context = await ProjectContext.load(projectCwd, { fs });
        const [vue, css, image, theme, cardIcon] = await projectRegistryFiles(context, [
            {
                path: 'components/ui/badge/Badge.vue', type: 'registry:ui',
                content: '<template><div /></template>\n<style scoped lang="postcss" src="@/assets/skins/print style.postcss"></style>\n'
                    + '<style>.badge { background: url("@/assets/icon%20art.svg?url#mark"); }</style>\n'
                    + '<style src="@/components/ui/badge/theme.css"></style>',
            },
            {
                path: 'assets/skins/print style.postcss', type: 'registry:ui',
                content: '.badge { background: url(@/assets/icon%20art.svg?url#mark), url(/public.svg); }',
            },
            { path: 'assets/icon art.svg', type: 'registry:lib', content: '<svg />' },
            {
                path: 'components/ui/badge/theme.css', type: 'registry:ui',
                content: '.badge { background: url("@/components/ui/card/icon%20art.svg?url#mark"); }',
            },
            { path: 'components/ui/card/icon art.svg', type: 'registry:ui', content: '<svg />' },
        ]);
        const sharedPath = sharedBase ? 'foundation/assets' : 'assets';
        expect(css.relativePath).toBe(`src/${sharedPath}/skins/print style.postcss`);
        expect(image.relativePath).toBe(`src/${sharedPath}/icon art.svg`);
        expect(vue.content).toContain(`src="../../../${sharedPath}/skins/print style.postcss"`);
        expect(vue.content).toContain(`url("../../../${sharedPath}/icon%20art.svg?url#mark")`);
        expect(css.content).toContain('url(../icon%20art.svg?url#mark), url(/public.svg)');
        expect(vue.content).toContain('src="./theme.css"');
        expect(theme.content).toContain('url("../card/icon%20art.svg?url#mark")');
        expect(cardIcon.relativePath).toBe('src/kit/ui/card/icon art.svg');
        expect(vue.imports).toEqual({
            'style-src:@/components/ui/badge/theme.css': './theme.css',
            'style-src:@/assets/skins/print style.postcss': `../../../${sharedPath}/skins/print style.postcss`,
            'style-asset:@/assets/icon%20art.svg?url#mark': `../../../${sharedPath}/icon%20art.svg?url#mark`,
        });
        expect(css.imports).toEqual({ 'style-asset:@/assets/icon%20art.svg?url#mark': '../icon%20art.svg?url#mark' });
    });

    it('should throw when loading uninitialized project via ProjectContext.load', async () => {
        await fs.remove(path.join(projectCwd, 'components.json'));

        await expect(ProjectContext.load(projectCwd, { fs })).rejects.toMatchObject({ code: 'CONFIG_NOT_FOUND' });
    });

    it('reloads TypeScript paths and keeps the configured project or override source', async () => {
        const project = await ProjectContext.load(projectCwd, { fs });
        const override = await ProjectContext.load(projectCwd, { fs, configOverride: sampleConfig });
        const bound = await ProjectContext.loadUninitialized(projectCwd, { fs, configOverride: null });
        bound.bindConfig(sampleConfig);
        const latest = { ...sampleConfig, aliases: { ...sampleConfig.aliases, utils: '@/tools/helper' } };
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), { compilerOptions: { paths: { '@/*': ['./next/*'] } } });
        await fs.writeJson(path.join(projectCwd, 'components.json'), latest);

        expect(await (await project.reload()).resolveUtilsFilePath()).toBe(path.join(projectCwd, 'next/tools/helper.ts'));
        for (const context of [override, bound]) {
            expect(await (await context.reload()).resolveUtilsFilePath()).toBe(path.join(projectCwd, 'next/lib/utils.ts'));
        }
        expect(await project.resolveUtilsFilePath()).toBe(path.join(projectCwd, 'src/lib/utils.ts'));
    });

    it('should load uninitialized project and support bindConfig', async () => {
        await fs.remove(path.join(projectCwd, 'components.json'));

        const ctx = await ProjectContext.loadUninitialized(projectCwd, { fs });
        expect(ctx.isConfigured).toBe(false);
        expect(ctx.config).toBeUndefined();
        expect(() => ctx.requireConfig()).toThrow('No components.json found');

        ctx.bindConfig(sampleConfig);
        expect(ctx.isConfigured).toBe(true);
        expect(ctx.config).toEqual(sampleConfig);
        expect(ctx.requireConfig()).toEqual(sampleConfig);
    });

    it('should resolve target paths accurately for all registry types', async () => {
        const ctx = await ProjectContext.load(projectCwd, { fs });

        const componentPath = await ctx.resolveTargetPath('components/ui/button/Button.vue');
        expect(ctx.toRelativePosixPath(componentPath)).toBe('src/components/ui/button/Button.vue');

        const composablePath = await ctx.resolveTargetPath('composables/useToast.ts');
        expect(ctx.toRelativePosixPath(composablePath)).toBe('src/composables/useToast.ts');

        const localePath = await ctx.resolveTargetPath('locales/zh-CN.ts');
        expect(ctx.toRelativePosixPath(localePath)).toBe('src/locales/zh-CN.ts');

        const directivePath = await ctx.resolveTargetPath('directives/loading.ts');
        expect(ctx.toRelativePosixPath(directivePath)).toBe('src/directives/loading.ts');

        const utilsPath = await ctx.resolveTargetPath('lib/utils.ts');
        expect(ctx.toRelativePosixPath(utilsPath)).toBe('src/lib/utils.ts');

        const libFilePath = await ctx.resolveTargetPath('lib/format-date.ts');
        expect(ctx.toRelativePosixPath(libFilePath)).toBe('src/lib/format-date.ts');

        const typesPath = await ctx.resolveTargetPath('types/tree.ts');
        expect(ctx.toRelativePosixPath(typesPath)).toBe('src/types/tree.ts');
        expect(ctx.transformImports("import type { TreeNode } from '@/types/tree'", 'file.ts'))
            .toContain("from '@/types/tree'");
    });

    it('should resolve target paths with sharedBase configuration', async () => {
        const sharedConfig: BrutalistConfig = {
            ...sampleConfig,
            sharedBase: '@/shared',
        };
        await fs.writeJson(path.join(projectCwd, 'components.json'), sharedConfig);

        const ctx = await ProjectContext.load(projectCwd, { fs });

        const composablePath = await ctx.resolveTargetPath('composables/useToast.ts');
        expect(ctx.toRelativePosixPath(composablePath)).toBe('src/shared/hooks/useToast.ts');

        const utilsPath = await ctx.resolveTargetPath('lib/utils.ts');
        expect(ctx.toRelativePosixPath(utilsPath)).toBe('src/shared/utils.ts');

        const libPath = await ctx.resolveTargetPath('lib/math.ts');
        expect(ctx.toRelativePosixPath(libPath)).toBe('src/shared/lib/math.ts');

        const typesPath = await ctx.resolveTargetPath('types/tree.ts');
        expect(ctx.toRelativePosixPath(typesPath)).toBe('src/shared/types/tree.ts');
        expect(ctx.transformImports("import type { TreeNode } from '@/types/tree'", 'file.ts'))
            .toContain("from '@/shared/types/tree'");
    });

    it('validates programmatic configuration when loading and rebinding a project', async () => {
        const configured = { ...sampleConfig, sharedBase: '@/foundation' };
        const invalid = JSON.parse(JSON.stringify({ ...configured, sharedBase: 5 })) as BrutalistConfig;
        await expect(ProjectContext.load(projectCwd, { fs, configOverride: invalid })).rejects.toMatchObject({
            code: 'CONFIG_INVALID',
            message: expect.stringContaining('"sharedBase"'),
        });

        const context = await ProjectContext.load(projectCwd, { fs, configOverride: configured });
        expect(() => context.bindConfig(invalid)).toThrow('"sharedBase"');
        expect(context.toRelativePosixPath(await context.resolveUtilsFilePath())).toBe('src/foundation/utils.ts');
    });

    it('projects registry files and imports under a custom tsconfig alias', async () => {
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), {
            compilerOptions: { paths: { '#/*': ['./src/*'] } },
        });
        const ctx = await ProjectContext.load(projectCwd, {
            fs,
            configOverride: {
                ...sampleConfig,
                aliases: {
                    components: '#/components',
                    utils: '#/lib/utils',
                    composables: '#/composables',
                },
                sharedBase: '#/components/brutx/shared',
            },
        });

        expect(ctx.toRelativePosixPath(await ctx.resolveTargetPath('components/ui/button/Button.vue')))
            .toBe('src/components/ui/button/Button.vue');
        expect(ctx.toRelativePosixPath(await ctx.resolveTargetPath('composables/useToast.ts')))
            .toBe('src/components/brutx/shared/hooks/useToast.ts');
        expect(ctx.toRelativePosixPath(await ctx.resolveUtilsFilePath()))
            .toBe('src/components/brutx/shared/utils.ts');
        expect(ctx.transformImports("import { cn } from '@/lib/utils'", 'file.ts'))
            .toContain("from '#/components/brutx/shared/utils'");
    });

    it.each(['src', './src', path.join(projectCwd, 'src')])(
        'projects filesystem aliases from each installed importer with %s paths',
        async root => {
            await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), { compilerOptions: { baseUrl: '.' } });
            const context = await ProjectContext.load(projectCwd, {
                fs,
                configOverride: {
                    ...sampleConfig,
                    aliases: {
                        components: `${root}/kit`, utils: `${root}/lib/utils`, composables: `${root}/hooks`,
                    },
                },
            });
            const content = [
                "export { cn } from '@/lib/utils'",
                "export { helper } from '@/lib/helper.js?mode=test#entry'",
                "export { default as Card } from '@/components/ui/card/Card.vue'",
            ].join('\n');
            const [button, entry, helper] = await projectRegistryFiles(context, [
                { path: 'components/ui/button/index.ts', type: 'registry:ui', content },
                { path: 'composables/useButton.ts', type: 'registry:lib', content },
                { path: 'lib/helper.ts', type: 'registry:lib', content: 'export const helper = true;' },
            ]);

            expect(button.relativePath).toBe('src/kit/ui/button/index.ts');
            expect(entry.relativePath).toBe('src/hooks/useButton.ts');
            expect(helper.relativePath).toBe('src/lib/helper.ts');
            expect(button.content).toBe([
                "export { cn } from '../../../lib/utils'",
                "export { helper } from '../../../lib/helper.js?mode=test#entry'",
                "export { default as Card } from '../card/Card.vue'",
            ].join('\n'));
            expect(entry.imports).toEqual({
                '@/lib/utils': '../lib/utils',
                '@/lib/helper.js?mode=test#entry': '../lib/helper.js?mode=test#entry',
                '@/components/ui/card/Card.vue': '../kit/ui/card/Card.vue',
            });
        },
    );

    it.each([
        ['ts', 'js'], ['js', 'js'], ['mts', 'mjs'], ['mjs', 'mjs'], ['cjs', 'cjs'],
    ])('projects an explicit .%s utility alias consistently with registry delivery', async (extension, runtime) => {
        const context = await ProjectContext.load(projectCwd, {
            fs,
            configOverride: {
                ...sampleConfig,
                aliases: { ...sampleConfig.aliases, utils: `@/tools/classnames.${extension}` },
            },
        });
        const source = "export { cn } from '@/lib/utils.js?mode=test#utility'";
        const expected = `export { cn } from '@/tools/classnames.${runtime}?mode=test#utility'`;
        expect(context.transformImports(source, 'index.ts')).toBe(expected);
        const [projected] = await projectRegistryFiles(context, [{
            path: 'components/ui/demo/index.ts', type: 'registry:ui', content: source,
        }]);
        expect(projected.content).toBe(expected);
    });

    it('retargets Registry-relative references that cross installation directories', async () => {
        const context = await ProjectContext.load(projectCwd, {
            fs,
            configOverride: {
                ...sampleConfig,
                aliases: { components: '@/design/components', utils: '@/tools/classnames.ts', composables: '@/hooks' },
                sharedBase: undefined,
            },
        });
        const prefix = '../../../';
        const source = [
            '<script setup lang="ts">',
            `import { cn } from '${prefix}lib/utils.js';`,
            `import type { Label } from '${prefix}types/label';`,
            `import { label } from '${prefix}lib/label.js?fixture#label';`,
            "import { local } from './local.js';",
            "import { undeclared } from '../../../lib/undeclared';",
            '</script>',
            `<template><img src="${prefix}assets/badge.svg?url#icon" /></template>`,
            `<style src="${prefix}assets/theme.css"></style>`,
        ].join('\n');
        const [view, css] = await projectRegistryFiles(context, [
            { path: 'components/ui/demo/Demo.vue', type: 'registry:ui', content: source },
            { path: 'components/ui/demo/local.css', type: 'registry:ui', content: `.badge { background: url(${prefix}assets/badge%20art.svg?raw#icon); }` },
            { path: 'components/ui/demo/local.ts', type: 'registry:ui', content: 'export const local = true;' },
            { path: 'lib/label.ts', type: 'registry:lib', content: 'export const label = true;' },
            { path: 'types/label.d.ts', type: 'registry:lib', content: 'export type Label = string;' },
            { path: 'assets/badge.svg', type: 'registry:lib', content: '<svg />' },
            { path: 'assets/badge art.svg', type: 'registry:lib', content: '<svg />' },
            { path: 'assets/theme.css', type: 'registry:lib', content: '' },
        ]);

        expect(view.imports).toEqual({
            '../../../lib/utils.js': '../../../../tools/classnames.js',
            '../../../types/label': '../../../../types/label',
            '../../../lib/label.js?fixture#label': '../../../../tools/label.js?fixture#label',
            'template:../../../assets/badge.svg?url#icon': '../../../../assets/badge.svg?url#icon',
            'style-src:../../../assets/theme.css': '../../../../assets/theme.css',
        });
        expect(view.content).toContain("from './local.js'");
        expect(view.content).toContain("from '../../../lib/undeclared'");
        expect(view.content).toContain("import type { Label } from '../../../../types/label'");
        expect(css.content).toContain('url(../../../../assets/badge%20art.svg?raw#icon)');
    });

    it.each([
        { utils: '@/lib/utils', sharedBase: undefined, utilsPath: 'lib/utils', nestedPath: 'lib/utils' },
        { utils: '@/tools/classnames.ts', sharedBase: undefined, utilsPath: 'tools/classnames', nestedPath: 'tools/utils' },
        { utils: '@/lib/utils', sharedBase: '@/foundation', utilsPath: 'foundation/utils', nestedPath: 'foundation/lib/utils' },
    ])('keeps nested utils files alongside the shared module with $utils and $sharedBase', async ({ utils, sharedBase, utilsPath, nestedPath }) => {
        const context = await ProjectContext.load(projectCwd, {
            fs,
            configOverride: { ...sampleConfig, aliases: { ...sampleConfig.aliases, utils }, sharedBase },
        });
        const [source, main, helper, theme] = await projectRegistryFiles(context, [
            {
                path: 'components/ui/demo/index.ts', type: 'registry:ui',
                content: "export { cn } from '@/lib/utils.js';\nexport { helper } from '@/lib/utils/helper.js?test#entry';",
            },
            { path: 'lib/utils.ts', type: 'registry:lib', content: 'export const cn = true;' },
            { path: 'lib/utils/helper.ts', type: 'registry:lib', content: 'export const helper = true;' },
            { path: 'lib/utils/nested/theme.css', type: 'registry:lib', content: '' },
        ]);

        expect(main.relativePath).toBe(`src/${utilsPath}.ts`);
        expect(helper.relativePath).toBe(`src/${nestedPath}/helper.ts`);
        expect(theme.relativePath).toBe(`src/${nestedPath}/nested/theme.css`);
        expect(source.imports).toEqual({
            '@/lib/utils.js': `@/${utilsPath}.js`,
            '@/lib/utils/helper.js?test#entry': `@/${nestedPath}/helper.js?test#entry`,
        });
    });

    it('keeps module aliases that address installed targets and projects shadowed aliases relatively', async () => {
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), {
            compilerOptions: { paths: {
                'app/*': ['./src/*'],
                'app/kit/*': ['./src/shadow/*'],
                'tools/classnames': ['./src/shared/cn.ts'],
            } },
        });
        const context = await ProjectContext.load(projectCwd, {
            fs,
            configOverride: {
                ...sampleConfig,
                aliases: { components: 'app/kit', utils: 'tools/classnames', composables: 'app/hooks' },
            },
        });
        const [source, utils, helper] = await projectRegistryFiles(context, [
            {
                path: 'components/ui/demo/index.ts', type: 'registry:ui',
                content: [
                    "export { default as Card } from '@/components/ui/card/Card.vue'",
                    "export { cn } from '@/lib/utils.js?test#entry'",
                    "export { helper } from '@/lib/utils/helper.js'",
                    "export { useDemo } from '@/composables/useDemo'",
                ].join('\n'),
            },
            { path: 'lib/utils.ts', type: 'registry:lib', content: 'export const cn = true;' },
            { path: 'lib/utils/helper.ts', type: 'registry:lib', content: 'export const helper = true;' },
        ]);
        expect(source.relativePath).toBe('src/kit/ui/demo/index.ts');
        expect(utils.relativePath).toBe('src/shared/cn.ts');
        expect(helper.relativePath).toBe('src/shared/utils/helper.ts');
        expect(source.imports).toEqual({
            '@/components/ui/card/Card.vue': '../card/Card.vue',
            '@/lib/utils.js?test#entry': 'tools/classnames?test#entry',
            '@/lib/utils/helper.js': '../../../shared/utils/helper.js',
            '@/composables/useDemo': 'app/hooks/useDemo',
        });
    });

    it('prioritizes exact paths, then the longest matching wildcard prefix', async () => {
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), {
            compilerOptions: {
                paths: {
                    'app/*': ['./src/*'],
                    'app/ui/*': ['./overrides/*', './src/widgets/*'],
                    'app/ui/*.test': ['./tests/*'],
                    'app/ui/special': ['./src/special'],
                    'app/static/*': ['./src/static'],
                },
            },
        });
        await fs.ensureDir(path.join(projectCwd, 'src/widgets/button'));
        const ctx = await ProjectContext.load(projectCwd, { fs });

        const cases = {
            'app/ui/special': 'src/special',
            'app/ui/button': 'src/widgets/button',
            'app/ui/button.test': 'overrides/button.test',
            'app/elsewhere': 'src/elsewhere',
            'app/static/ignored': 'src/static',
            './app/elsewhere': 'app/elsewhere',
            'src/components': 'src/components',
        };
        for (const [specifier, expected] of Object.entries(cases)) {
            expect(ctx.toRelativePosixPath(await ctx.resolveAliasPath(specifier))).toBe(expected);
        }
    });

    it.each([
        { baseUrl: undefined, target: '../src/*' },
        { baseUrl: '../src', target: './*' },
    ])('uses the declaring tsconfig directory with baseUrl $baseUrl', async ({ baseUrl, target }) => {
        await fs.writeJson(path.join(projectCwd, 'configs/base.json'), {
            compilerOptions: { baseUrl, paths: { 'app/*': [target] } },
        });
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), { extends: './configs/base.json' });
        const ctx = await ProjectContext.load(projectCwd, { fs });

        expect(ctx.toRelativePosixPath(await ctx.resolveAliasPath('app/components'))).toBe('src/components');
    });

    it('applies inherited paths from each extends entry in order', async () => {
        await fs.writeJson(path.join(projectCwd, 'configs/common.json'), {
            compilerOptions: { paths: { '#/*': ['../src/common/*'] } },
        });
        await fs.writeJson(path.join(projectCwd, 'configs/left.json'), {
            extends: './common.json',
            compilerOptions: { paths: { '#/*': ['../src/left/*'] } },
        });
        await fs.writeJson(path.join(projectCwd, 'configs/right.json'), { extends: './common.json' });
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), {
            extends: ['./configs/left.json', './configs/right.json'],
        });
        const ctx = await ProjectContext.load(projectCwd, { fs });

        expect(ctx.toRelativePosixPath(await ctx.resolveAliasPath('#/components'))).toBe('src/common/components');
    });

    it('rejects a custom alias target outside the project', async () => {
        await fs.writeJson(path.join(projectCwd, 'tsconfig.json'), {
            compilerOptions: { paths: { '#/*': ['../outside/*'] } },
        });
        const ctx = await ProjectContext.load(projectCwd, { fs });

        await expect(ctx.resolveAliasPath('#/components')).rejects.toMatchObject({ code: 'PATH_UNSAFE' });
    });

    it('should resolve import aliases in source code', async () => {
        const customConfig: BrutalistConfig = {
            ...sampleConfig,
            aliases: {
                components: '@/ui/components',
                utils: '@/custom/utils',
                composables: '@/custom/composables',
            },
        };
        await fs.writeJson(path.join(projectCwd, 'components.json'), customConfig);

        const ctx = await ProjectContext.load(projectCwd, { fs });
        const sourceCode = `
<script setup lang="ts">
import { cn } from '@/lib/utils';
import { useToast } from '@/composables/useToast';
import { Button } from '@/components/ui/button';
</script>
<template><Button /></template>
`;

        const rewritten = ctx.resolveImportAlias(sourceCode);
        expect(rewritten).toContain("import { cn } from '@/custom/utils';");
        expect(rewritten).toContain("import { useToast } from '@/custom/composables/useToast';");
        expect(rewritten).toContain("import { Button } from '@/ui/components/ui/button';");
    });

    it('carries parsed locale and directive aliases into the project context', async () => {
        const customConfig: BrutalistConfig = {
            ...sampleConfig,
            aliases: {
                ...sampleConfig.aliases,
                locales: '@/i18n/locales',
                directives: '@/framework/directives',
            },
        };
        await fs.writeJson(path.join(projectCwd, 'components.json'), customConfig);

        const parsedConfig = await readConfig(projectCwd, fs);
        const context = await ProjectContext.loadUninitialized(projectCwd, {
            fs,
            configOverride: parsedConfig,
        });

        expect(context.requireConfig().aliases).toEqual(parsedConfig.aliases);
        expect(context.toRelativePosixPath(await context.resolveTargetPath('locales/zh-CN.ts')))
            .toBe('src/i18n/locales/zh-CN.ts');
        expect(context.toRelativePosixPath(await context.resolveTargetPath('directives/loading.ts')))
            .toBe('src/framework/directives/loading.ts');
        const rewritten = context.transformImports(
            "import locale from '@/locales/zh-CN';\nimport { vLoading } from '@/directives/loading';",
            'aliases.ts',
        );
        expect(rewritten).toContain("from '@/i18n/locales/zh-CN'");
        expect(rewritten).toContain("from '@/framework/directives/loading'");
    });

    it('resolves wildcard alias suffixes containing replacement markers literally', async () => {
        const context = await ProjectContext.load(projectCwd, { fs });
        const aliasPath = '@/locales/$&.ts';

        expect(context.toRelativePosixPath(await context.resolveAliasPath(aliasPath)))
            .toBe('src/locales/$&.ts');
    });

    it('should create FileTransaction bound to context VFS', async () => {
        const ctx = await ProjectContext.load(projectCwd, { fs });
        const tx = ctx.createTransaction();

        const testFile = path.join(projectCwd, 'src/test.txt');
        await tx.writeFile(testFile, 'hello tx');
        await tx.commit();

        expect(await fs.readFile(testFile)).toBe('hello tx');
    });
});
