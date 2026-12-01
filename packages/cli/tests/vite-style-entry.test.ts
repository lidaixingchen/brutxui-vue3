import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findCssFile } from '../src/lib/env-detector.js';
import { scanCssGraph, injectImportStatement } from '../src/lib/css/css-dependency-graph.js';
import { MemoryFileSystemAdapter } from '../src/lib/fs/memory-fs.js';

const cwd = path.resolve('workspace');

async function project(files: Record<string, string>): Promise<MemoryFileSystemAdapter> {
    const fs = new MemoryFileSystemAdapter();
    await fs.writeFile(path.join(cwd, 'src/index.css'), '/* conventional fallback */');
    for (const [file, content] of Object.entries(files)) {
        await fs.writeFile(path.join(cwd, file), content);
    }
    return fs;
}

describe('Vite 全局样式入口', () => {
    it('从 HTML 与静态模块依赖找出唯一加载 Tailwind 的样式入口', async () => {
        const fs = await project({
            'index.html': `<!doctype html><html><head>
                <link href="/src/print.css" rel="stylesheet" media="print">
                <!-- <script type="module" src="/src/other.ts"></script> -->
                <script src="/src/other.ts" type="text/javascript"></script>
                </head><body><script src=/src/main.ts type="module"></script></body></html>`,
            'src/main.ts': `import './bootstrap'; import './Preview.vue'; import type {} from './other'; void import('./other');`,
            'src/bootstrap.ts': `import './main.css'; import './other.css?inline'; import './preview.module.css'; export * from './main';`,
            'src/Preview.vue': `<template><div /></template><style scoped src="./other.css"></style>`,
            'src/other.ts': `import './other.css';`,
            'src/other.css': '@import "tailwindcss";',
            'src/preview.module.css': '@import "tailwindcss";',
            'src/print.css': 'body { color: black; }',
            'src/main.css': '@import "styles/base.css";',
            'src/styles/base.css': '@import "./theme.css";',
            'src/styles/theme.css': '@import "tailwindcss";',
        });

        await expect(findCssFile(cwd, 'vite-vue-src', fs)).resolves.toBe('src/main.css');
    });

    it.each([
        ['HTML 样式链接', '<link href="styles/app.css" rel="stylesheet">'],
        ['内联模块', '<script type="module">import "./styles/app.css";</script>'],
        ['Vue 全局样式', '<script type="module" src="./main.js"></script>'],
    ])('支持%s加载单个全局样式', async (_, html) => {
        const fs = await project({
            'index.html': html,
            'main.js': 'import "./App.vue";',
            'App.vue': '<template><div /></template><style src="./styles/app.css"></style>',
            'styles/app.css': ':root { color: black; }',
        });

        await expect(findCssFile(cwd, 'vite-vue', fs)).resolves.toBe('styles/app.css');
    });

    it('从省略结束标签的 HTML 读取带缓存查询的入口和 Vue 外部脚本', async () => {
        const fs = await project({
            'index.html': '<!doctype html><html><head><title>demo</title><body><ul><li>first<li>second</ul><script type="module" src="/src/main.js?v=1"></script>',
            'src/main.js': 'import "./App.vue"; import "./raw.css?raw"; import "./worker.js?worker";',
            'src/App.vue': '<template><div /></template><script src="./app-script.js"></script>',
            'src/app-script.js': 'import "./bootstrap.js";',
            'src/bootstrap.ts': 'import "./style.css?v=1";',
            'src/worker.js': 'import "./worker.css";',
            'src/worker.css': '@import "tailwindcss";',
            'src/raw.css': '@import "tailwindcss";',
            'src/style.css': ':root { color: black; }',
        });

        await expect(findCssFile(cwd, 'vite-vue-src', fs)).resolves.toBe('src/style.css');
    });

    it('只把启用的全范围 HTML 样式当作全局入口', async () => {
        const fs = await project({
            'index.html': `<link rel="stylesheet" media="print" href="/src/print.css">
                <link rel="stylesheet" disabled href="/src/disabled.css">
                <link rel="stylesheet" media="all" href="/src/style.css?v=1">`,
            'src/print.css': '@import "tailwindcss";',
            'src/disabled.css': '@import "tailwindcss";',
            'src/style.css': ':root { color: black; }',
        });

        await expect(findCssFile(cwd, 'vite-vue-src', fs)).resolves.toBe('src/style.css');
    });

    it('识别分层导入 Tailwind 的入口并将令牌放在 Tailwind 导入之后', async () => {
        const tailwindImports = '@import "tailwindcss/theme.css" layer(theme);\n@import "tailwindcss/utilities.css" layer(utilities);';
        const contents = '@layer theme, utilities;\n' + tailwindImports + '\n:root { color: black; }';
        const fs = await project({
            'index.html': '<script type="module" src="/src/main.js"></script>',
            'src/main.js': 'import "./style.css"; import "./reset.css";',
            'src/style.css': '@import "/src/styles/tailwind.css";',
            'src/styles/tailwind.css': contents,
            'src/reset.css': ':root { color: black; }',
        });

        await expect(findCssFile(cwd, 'vite-vue-src', fs)).resolves.toBe('src/style.css');
        const injected = injectImportStatement(contents, './brutx-tokens.css');
        expect(injected).toContain(`${tailwindImports}\n@import "./brutx-tokens.css";`);
        expect(injectImportStatement(injected, './brutx-tokens.css')).toBe(injected);
    });

    it.each(['reset.css', 'vendor/reset.css'])('优先将裸路径 %s 识别为安装的包', async specifier => {
        const entry = path.join(cwd, 'src/style.css');
        const local = path.join(cwd, 'src', specifier);
        const packageName = specifier.split('/')[0];
        const fs = await project({
            [`node_modules/${packageName}/package.json`]: JSON.stringify({ name: packageName }),
            [`src/${specifier}`]: ':root { color: black; }',
            'src/style.css': `@import "${specifier}";`,
        });

        const bare = await scanCssGraph(entry, { cwd, fs });
        expect(bare.nodes.has(local)).toBe(false);
        expect(bare.rootNode.imports[0].isExternal).toBe(true);
        const relative = await scanCssGraph(entry, { cwd, fs }, `@import "./${specifier}";`);
        expect(relative.nodes.has(local)).toBe(true);
    });

    it('静态引用不足或出现多个匹配时保留已有候选顺序', async () => {
        const files = {
            'src/main.ts': `import './app.css'; import './other.css';`,
            'src/app.css': '@import "tailwindcss";',
            'src/other.css': '@import "tailwindcss";',
        };
        const withoutEntry = await project(files);
        const ambiguous = await project({ ...files, 'index.html': '<script type="module" src="/src/main.ts"></script>' });

        await expect(findCssFile(cwd, 'vite-vue-src', withoutEntry)).resolves.toBe('src/index.css');
        await expect(findCssFile(cwd, 'vite-vue-src', ambiguous)).resolves.toBe('src/index.css');
    });
});
