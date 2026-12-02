import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import ts from 'typescript';
import { afterEach, describe, expect, it } from 'vitest';
import {
    analyzeModuleSource,
    createModuleResolver,
    loadModuleAliases,
} from '../src/module-resolver.js';

const temporaryDirectories: string[] = [];

function createFixture(): string {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-module-resolver-'));
    temporaryDirectories.push(directory);
    return directory;
}

function writeFixture(rootDir: string, relativePath: string, content = ''): string {
    const filePath = path.join(rootDir, relativePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, 'utf8');
    return filePath;
}

afterEach(() => {
    for (const directory of temporaryDirectories.splice(0)) {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

describe('module resolver', () => {
    it('uses local-first CSS URLs and package-style bare src with explicit local paths', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/theme/entry.postcss');
        const local = writeFixture(rootDir, 'src/theme/fixture-style/local.svg').split(path.sep).join('/');
        const alias = writeFixture(rootDir, 'src/assets/theme.svg').split(path.sep).join('/');
        const resolver = createModuleResolver({ rootDir, aliases: [
            { find: 'fixture-style/themed.svg', replacement: alias },
            { find: 'art', replacement: 'src/assets' },
        ] });

        expect(resolver.resolve(importer, 'fixture-style/local.svg', 'style-asset')).toMatchObject({
            kind: 'internal', resolvedPath: local, lookupPaths: [local],
        });
        expect(resolver.resolve(importer, 'fixture-style/local.svg', 'style-src')).toMatchObject({
            kind: 'external', packageName: 'fixture-style',
        });
        expect(resolver.resolve(importer, './fixture-style/local.svg', 'style-src')).toMatchObject({
            kind: 'internal', resolvedPath: local,
        });
        expect(resolver.resolve(importer, 'fixture-style/themed.svg?url', 'style-asset')).toMatchObject({
            kind: 'internal', resolvedPath: alias,
        });
        expect(resolver.resolve(importer, 'fixture-style/themed.svg?url', 'style-src')).toMatchObject({
            kind: 'internal', resolvedPath: alias,
        });
        const candidate = path.join(rootDir, 'src/theme/@fixture/styles/icon.svg').split(path.sep).join('/');
        expect(resolver.resolve(importer, '@fixture/styles/icon.svg?url#mark', 'style-asset')).toMatchObject({
            kind: 'external', packageName: '@fixture/styles', packageSubpath: 'icon.svg',
            lookupPaths: [candidate],
        });
        expect(resolver.resolve(importer, 'fixture-style/main.css', 'style-src')).toMatchObject({
            kind: 'external', packageName: 'fixture-style',
        });
        expect(resolver.resolve(importer, './fixture-style/missing.svg', 'style-asset').kind).toBe('unresolved');
        expect(resolver.resolve(importer, 'art/missing.svg', 'style-asset').kind).toBe('unresolved');
        const publicUrl = resolver.resolve(importer, '/public.svg', 'style-asset');
        expect(publicUrl.kind).toBe('external');
        expect(publicUrl.packageName).toBeUndefined();
    });

    it('解析扩展名优先级、目录 index 和 Vue SFC', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        const vueFile = writeFixture(rootDir, 'src/widgets/Panel.vue', '<template />');
        writeFixture(rootDir, 'src/widgets/index.ts');
        const resolver = createModuleResolver({ rootDir });

        const vueResult = resolver.resolve(importer, './widgets/Panel');
        const directoryResult = resolver.resolve(importer, './widgets');

        expect(vueResult.kind).toBe('internal');
        expect(vueResult.resolvedPath).toBe(path.resolve(vueFile).split(path.sep).join('/'));
        expect(directoryResult.normalizedPath).toBe('src/widgets/index.ts');
    });

    it('合并 tsconfig paths 与 Vite alias，并保留实际 importer', () => {
        const rootDir = createFixture();
        const tsconfigPath = writeFixture(rootDir, 'tsconfig.json', JSON.stringify({
            compilerOptions: {
                baseUrl: '.',
                paths: { '@/*': ['src/*'] },
            },
        }));
        const importer = writeFixture(rootDir, 'src/entry.ts');
        writeFixture(rootDir, 'src/lib/helper.ts');
        const aliases = loadModuleAliases(tsconfigPath);
        const resolver = createModuleResolver({
            rootDir,
            tsconfigPath,
            viteAliases: [{ find: '@', replacement: path.join(rootDir, 'src') }],
        });

        const result = resolver.resolve(importer, '@/lib/helper');

        expect(aliases).toHaveLength(1);
        expect(result.kind).toBe('internal');
        expect(result.importer).toBe(path.resolve(importer).split(path.sep).join('/'));
        expect(result.normalizedPath).toBe('src/lib/helper.ts');
    });

    it('解析点分文件名和带查询后缀的模块并优先匹配真实 JavaScript 文件', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        writeFixture(rootDir, 'src/lib/helper.ts');
        writeFixture(rootDir, 'src/lib/helper.variant.ts');
        writeFixture(rootDir, 'src/lib/native.ts');
        writeFixture(rootDir, 'src/lib/native.js');
        const resolver = createModuleResolver({
            rootDir,
            aliases: [{ find: '#helper', replacement: 'src/lib/helper' }],
        });

        const cases = {
            './lib/helper.js?raw': 'src/lib/helper.ts',
            './lib/helper.variant?raw': 'src/lib/helper.variant.ts',
            './lib/native.js': 'src/lib/native.js',
            '#helper#fragment': 'src/lib/helper.ts',
        };
        for (const [specifier, normalizedPath] of Object.entries(cases)) {
            expect(resolver.resolve(importer, specifier)).toMatchObject({
                kind: 'internal',
                normalizedPath,
                specifier,
            });
        }
    });

    it('按命中的 paths 模式依次解析替换项并记录改变命中的路径', () => {
        const rootDir = createFixture();
        const tsconfigPath = writeFixture(rootDir, 'tsconfig.json', JSON.stringify({
            compilerOptions: { paths: {
                'widget/*': ['./src/overrides/*', './src/fallback/*'],
                'widget/exact': ['./src/overrides/pinned', './src/fallback/pinned'],
                'widget/blocked': ['./src/overrides/absent', './src/fallback/absent'],
                'widget/tie/*': ['./src/tie/*'],
                'widget/tie/*-alias': ['./src/suffix/*'],
                'widget/literal/*': ['./src/fallback/pinned.ts'],
                'standalone': ['./src/fallback/pinned'],
            } },
        }));
        const importer = writeFixture(rootDir, 'src/entry.ts');
        const fallback = writeFixture(rootDir, 'src/fallback/choice.ts');
        const exact = writeFixture(rootDir, 'src/fallback/pinned.ts');
        const tie = writeFixture(rootDir, 'src/tie/choice-alias.ts');
        writeFixture(rootDir, 'src/suffix/choice.ts');
        writeFixture(rootDir, 'src/fallback/exact.ts');
        writeFixture(rootDir, 'src/fallback/blocked.ts');
        writeFixture(rootDir, 'src/fallback/tie/missing.ts');
        const preferred = path.join(rootDir, 'src/overrides/choice.ts');
        const resolver = createModuleResolver({ rootDir, tsconfigPath });

        const result = resolver.resolve(importer, 'widget/choice');
        expect(result.resolvedPath).toBe(fallback);
        expect(result.lookupPaths).toContain(preferred);
        expect(result.lookupPaths?.at(-1)).toBe(fallback);
        expect(resolver.resolve(importer, 'widget/exact').resolvedPath).toBe(exact);
        expect(resolver.resolve(importer, 'widget/blocked').kind).toBe('unresolved');
        expect(resolver.resolve(importer, 'widget/tie/choice-alias').resolvedPath).toBe(tie);
        expect(resolver.resolve(importer, 'widget/tie/missing').kind).toBe('unresolved');
        expect(resolver.resolve(importer, 'widget/literal/anything').resolvedPath).toBe(exact);
        expect(resolver.resolve(importer, 'standalone/child')).toMatchObject({ kind: 'external', packageName: 'standalone' });

        const missing = resolver.resolve(importer, 'widget/missing');
        expect(missing).toMatchObject({ kind: 'unresolved', diagnostics: [{ code: 'MODULE_NOT_FOUND' }] });
        expect(missing.lookupPaths).toEqual(expect.arrayContaining([
            path.join(rootDir, 'src/overrides/missing.ts'),
            path.join(rootDir, 'src/fallback/missing.ts'),
        ]));

        writeFixture(rootDir, 'src/overrides/choice.ts');
        const newResult = createModuleResolver({ rootDir, tsconfigPath }).resolve(importer, 'widget/choice');
        expect(newResult.resolvedPath).toBe(preferred);
        expect(newResult.lookupPaths).not.toContain(fallback);
    });

    it('按引用模式选择同一别名下的候选文件', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        const declaration = writeFixture(rootDir, 'src/overrides/choice.d.ts');
        const runtime = writeFixture(rootDir, 'src/fallback/choice.ts');
        const asset = writeFixture(rootDir, 'src/fallback/icon.svg');
        const resolver = createModuleResolver({
            rootDir,
            aliases: [{ find: 'widget/*', replacement: ['src/overrides/*', 'src/fallback/*'] }],
        });

        expect(resolver.resolve(importer, 'widget/choice.js', 'type').resolvedPath).toBe(declaration);
        expect(resolver.resolve(importer, 'widget/choice.js', 'runtime').resolvedPath).toBe(runtime);
        expect(resolver.resolve(importer, 'widget/icon.svg?url#choice', 'asset').resolvedPath).toBe(asset);
    });

    it('从声明 paths 的配置目录解析继承的候选路径', () => {
        const rootDir = createFixture();
        const tsconfigPath = writeFixture(rootDir, 'tsconfig.json', JSON.stringify({
            extends: './configs/paths.json',
            compilerOptions: { module: 'ESNext', moduleResolution: 'Bundler' },
        }));
        writeFixture(rootDir, 'configs/paths.json', JSON.stringify({
            compilerOptions: { paths: { 'widget/*': ['../src/preferred/*', '../src/fallback/*'] } },
        }));
        const importer = writeFixture(rootDir, 'src/entry.ts');
        const fallback = writeFixture(rootDir, 'src/fallback/item.ts');
        const config = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
        const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, rootDir);
        const specifier = 'widget/item';
        const expected = ts.resolveModuleName(specifier, importer, options, ts.sys).resolvedModule?.resolvedFileName;

        expect(expected).toBe(fallback);
        expect(createModuleResolver({ rootDir, tsconfigPath }).resolve(importer, specifier)).toMatchObject({
            kind: 'internal', resolvedPath: expected,
        });
    });

    it('本地候选缺失时保留已安装外部包并记录本地查找路径', () => {
        const rootDir = createFixture();
        const tsconfigPath = writeFixture(rootDir, 'tsconfig.json', JSON.stringify({
            compilerOptions: { paths: { '*': ['./src/preferred/*', './src/fallback/*'] } },
        }));
        const importer = writeFixture(rootDir, 'src/entry.ts');
        writeFixture(rootDir, 'node_modules/example/package.json', JSON.stringify({
            name: 'example', type: 'module', exports: { '.': { import: './index.js' } },
        }));
        writeFixture(rootDir, 'node_modules/example/index.js', 'export const value = 42;');
        const resolver = createModuleResolver({ rootDir, tsconfigPath });

        const result = resolver.resolve(importer, 'example', 'runtime');
        expect(result).toMatchObject({ kind: 'external', packageName: 'example', diagnostics: [] });
        expect(result.lookupPaths).toEqual(expect.arrayContaining([
            path.join(rootDir, 'src/preferred/example.ts'),
            path.join(rootDir, 'src/fallback/example.ts'),
        ]));
        expect(resolver.resolve(importer, 'example/unexported', 'runtime').kind).toBe('unresolved');
        expect(resolver.resolve(importer, 'node:path', 'runtime').kind).toBe('external');
        expect(resolver.resolve(importer, 'example', 'asset').kind).toBe('unresolved');

        const local = writeFixture(rootDir, 'src/fallback/example.ts');
        expect(createModuleResolver({ rootDir, tsconfigPath }).resolve(importer, 'example', 'runtime')).toMatchObject({
            kind: 'internal', resolvedPath: local,
        });
    });

    it.each([
        ['.js', '.d.ts'],
        ['.jsx', '.d.ts'],
        ['.mjs', '.d.mts'],
        ['.cjs', '.d.cts'],
    ])('使用 %s 的声明 %s 解析类型引用', (requested, declaration) => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        writeFixture(rootDir, `src/types/shared${declaration}`);
        writeFixture(rootDir, `src/types/paired${declaration}`);
        writeFixture(rootDir, `src/types/paired${requested}`);
        const resolver = createModuleResolver({ rootDir, aliases: [{ find: '@', replacement: 'src' }] });

        expect(resolver.resolve(importer, `@/types/shared${requested}`, 'type')).toMatchObject({
            kind: 'internal', normalizedPath: `src/types/shared${declaration}`,
        });
        expect(resolver.resolve(importer, `@/types/shared${requested}`, 'runtime').kind).toBe('unresolved');
        expect(resolver.resolve(importer, `@/types/shared${declaration}`, 'runtime').kind).toBe('unresolved');
        expect(resolver.resolve(importer, `./types/paired${requested}`, 'runtime')).toMatchObject({
            kind: 'internal', normalizedPath: `src/types/paired${requested}`,
        });
        expect(resolver.resolve(importer, `./types/paired${requested}`, 'type')).toMatchObject({
            kind: 'internal', normalizedPath: `src/types/paired${declaration}`,
        });
    });

    it('在大小写不匹配时返回明确诊断', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        writeFixture(rootDir, 'src/Actual.ts');
        const resolver = createModuleResolver({ rootDir, enforceCaseSensitive: true });

        const result = resolver.resolve(importer, './actual');

        expect(result.kind).toBe('unresolved');
        expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain('MODULE_PATH_CASE_MISMATCH');
        expect(result.diagnostics[0]?.importer).toBe(path.resolve(importer).split(path.sep).join('/'));
    });

    it('在同优先级别名指向多个文件时返回歧义诊断', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        writeFixture(rootDir, 'src/first/item.ts');
        writeFixture(rootDir, 'src/second/item.ts');
        const resolver = createModuleResolver({
            rootDir,
            aliases: [
                { find: '@', replacement: path.join(rootDir, 'src/first') },
                { find: '@', replacement: path.join(rootDir, 'src/second') },
            ],
        });

        const result = resolver.resolve(importer, '@/item');

        expect(result.kind).toBe('ambiguous');
        expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain('MODULE_ALIAS_AMBIGUOUS');
        expect(result.candidates).toHaveLength(2);
    });

    it('保留外部包身份并识别 Node 内置模块', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        const resolver = createModuleResolver({ rootDir });

        const scoped = resolver.resolve(importer, '@vue/compiler-sfc');
        const nodeBuiltin = resolver.resolve(importer, 'node:path');

        expect(scoped.kind).toBe('external');
        expect(scoped.packageName).toBe('@vue/compiler-sfc');
        expect(nodeBuiltin.kind).toBe('external');
        expect(nodeBuiltin.packageName).toBe('node:path');
        expect(nodeBuiltin.isNodeBuiltin).toBe(true);
        expect(resolver.resolve(importer, 'fs/promises').isNodeBuiltin).toBe(true);
        expect(resolver.resolve(importer, 'events').isNodeBuiltin).toBe(true);
        expect(resolver.resolve(importer, 'events/events.js')).toMatchObject({
            kind: 'external',
            packageName: 'events',
            packageSubpath: 'events.js',
            isNodeBuiltin: false,
        });
    });

    it('支持 Windows 反斜杠风格相对说明符并保持统一解析', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        const targetFile = writeFixture(rootDir, 'src/widgets/Panel.vue', '<template />');
        const resolver = createModuleResolver({ rootDir });

        const result = resolver.resolve(importer, '.\\widgets\\Panel');
        expect(result.kind).toBe('internal');
        expect(result.resolvedPath).toBe(path.resolve(targetFile).split(path.sep).join('/'));
        expect(result.normalizedPath).toBe('src/widgets/Panel.vue');
    });

    it('在非 Windows 平台对 Windows 盘符绝对路径返回 unresolved 诊断', () => {
        const rootDir = createFixture();
        const importer = writeFixture(rootDir, 'src/entry.ts');
        const resolver = createModuleResolver({ rootDir });

        const originalPlatform = process.platform;
        try {
            Object.defineProperty(process, 'platform', { value: 'linux' });
            const result = resolver.resolve(importer, 'C:/some/file.ts');
            expect(result.kind).toBe('unresolved');
            expect(result.diagnostics.map((d) => d.code)).toContain('MODULE_NOT_FOUND');
        } finally {
            Object.defineProperty(process, 'platform', { value: originalPlatform });
        }
    });
});

describe('SfcAstEngine module analysis adapter', () => {
    it('分别记录类型、重导出、静态动态引用并报告不可静态动态引用', () => {
        const importer = '/tmp/module-resolver-fixture/component.vue';
        const source = `<script setup lang="ts">
import type { Item } from './types'
export type { Item } from './types'
const load = () => import('./lazy')
const loadDynamic = (name: string) => import(name)
</script>`;

        const result = analyzeModuleSource(source, importer);
        const kinds = result.analysis.references.map((reference) => reference.kind);

        expect(kinds).toEqual(['import-declaration', 'export-declaration', 'dynamic-import']);
        expect(result.analysis.references[0]?.isTypeOnly).toBe(true);
        expect(result.analysis.references[1]?.isTypeOnly).toBe(true);
        expect(result.analysis.references[2]?.isDynamic).toBe(true);
        expect(result.analysis.diagnostics.map((diagnostic) => diagnostic.code)).toContain('AST_DYNAMIC_IMPORT_NON_LITERAL');
        expect(result.analysis.completeness).toBe('partial');
    });
});
