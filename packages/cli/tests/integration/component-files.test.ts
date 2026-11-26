import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import fs from 'fs-extra';
import { expect, it } from 'vitest';
import { scanComponentFiles } from 'brutx-shared-vue/scan';
import { compileRegistry, DiskEmitter, DiskFileSystemAdapter } from '../../../registry/src/index.js';
import { ComponentMutationEngine } from '../../src/api.js';
import { ProjectContext } from '../../src/lib/project-context.js';

const tscPath = createRequire(import.meta.url).resolve('typescript/bin/tsc');
const execFileAsync = promisify(execFile);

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
                style: 'brutalism',
                aliases: { components: '@/kit', utils: '@/lib/utils' },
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
