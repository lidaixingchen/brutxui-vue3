import { describe, expect, it } from 'vitest';
import { SfcAstEngine } from './sfc-ast-engine.js';

describe('SfcAstEngine', () => {
    it('finds and rewrites CSS URL tokens at their authored offsets', () => {
        const css = String.raw`
/* url(./comment.svg) */
.badge {
    content: "url(./string.svg)";
    background: uRL(  art/badge\(large\).svg?mode=print#mark  );
    mask: url("./badge\22 small.svg" /* url(fake.svg) */);
    cursor: url(#mark), url(data:image/svg+xml,raw), url(//cdn.test/p.svg), url(https://cdn.test/p.svg), auto;
}`;
        const source = '<template><div /></template>\n<style scoped lang="postcss" src="./print.pcss?theme=dark&amp;mode=print"></style>\n'
            + '<style lang="scss">.other { background: url(./preprocessed.svg); }</style>\n'
            + `<style scoped lang="postcss">${css}</style>`;
        const analysis = SfcAstEngine.analyzeModules(source, 'Badge.vue');
        expect(analysis.completeness).toBe('complete');
        const expected = [
            ['style-asset', 'art/badge(large).svg?mode=print#mark'],
            ['style-asset', './badge"small.svg'],
            ['style-src', './print.pcss?theme=dark&mode=print'],
        ];
        expect(analysis.dependencies.map(({ kind, specifier }) => [kind, specifier])).toEqual(expected);
        expect(analysis.references.map(({ kind, specifier }) => [kind, specifier])).toEqual(expected);
        expect(SfcAstEngine.extractModuleSpecifiers(source, 'Badge.vue')).toEqual([]);
        const code = SfcAstEngine.transformImports(source, ref => {
            if (ref.kind === 'style-src') return '../styles/print.css?theme=dark&mode=print';
            if (ref.specifier.startsWith('art/')) return './new badge.svg?mode=print#mark';
            return './new"badge.svg';
        }, 'Badge.vue');
        expect(code).toContain(String.raw`uRL(  ./new\20 badge.svg?mode=print#mark  )`);
        expect(code).toContain(String.raw`url("./new\22 badge.svg" /* url(fake.svg) */)`);
        expect(code).toContain('src="../styles/print.css?theme=dark&amp;mode=print"');
        expect(code).toContain('url(./preprocessed.svg)');
        expect(code).toContain('content: "url(./string.svg)";');
        expect(SfcAstEngine.analyzeModules(css, 'badge.css').references).toHaveLength(2);
    });

    it('preserves supplementary characters and exact CSS token ranges before and after rewriting', () => {
        const literals = [
            './emoji😀.svg?theme=😀#mark',
            '"./emoji😀.svg"',
            String.raw`'./emoji\1F600 .svg'`,
            './following.svg',
        ];
        const css = '/* 😀 */\n.badge { background: ' + literals.map(literal => `url(${literal})`).join(', ') + '; }';
        const references = SfcAstEngine.analyzeModules(css, 'badge.pcss').references;
        expect(references.map(ref => ref.specifier)).toEqual([
            './emoji😀.svg?theme=😀#mark', './emoji😀.svg', './emoji😀.svg', './following.svg',
        ]);
        expect(references.map(ref => css.slice(ref.range.startOffset, ref.range.endOffset))).toEqual(literals);
        const transformed = SfcAstEngine.transformImports(css, ref => ref.specifier.replace('./', '../'), 'badge.pcss');
        expect(transformed).toBe('/* 😀 */\n.badge { background: url(../emoji😀.svg?theme=😀#mark), '
            + 'url("../emoji😀.svg"), url(\'../emoji😀.svg\'), url(../following.svg); }');
    });

    describe('parse', () => {
        it('identifies plain TS/JS source code based on filename', () => {
            const code = 'export const a: number = 1;\nimport { ref } from "vue";';
            const desc = SfcAstEngine.parse(code, 'utils.ts');
            expect(desc.isSfc).toBe(false);
            expect(desc.script).toBeUndefined();
            expect(desc.scriptSetup).toBeUndefined();
            expect(desc.styles).toHaveLength(0);
        });

        it('parses standard Vue SFC with script setup and style', () => {
            const code = `
<template>
    <button>{{ text }}</button>
</template>

<script setup lang="ts">
import { ref } from 'vue';
const text = ref('hello');
</script>

<style scoped>
button { color: red; }
</style>
`.trim();

            const desc = SfcAstEngine.parse(code, 'button.vue');
            expect(desc.isSfc).toBe(true);
            expect(desc.scriptSetup).toBeDefined();
            expect(desc.scriptSetup?.lang).toBe('ts');
            expect(desc.scriptSetup?.setup).toBe(true);
            expect(desc.scriptSetup?.content).toContain('const text = ref');
            expect(desc.templateContent).toContain('<button>{{ text }}</button>');
            expect(desc.styles).toHaveLength(1);
            expect(desc.styles[0]?.scoped).toBe(true);
        });

        it('correctly parses Vue 3.3+ generic attributes with nested brackets', () => {
            const code = `
<template>
    <div>{{ item }}</div>
</template>

<script setup lang="ts" generic="T extends Record<string, unknown>, K extends keyof T = keyof T">
import { defineProps } from 'vue';
defineProps<{ item: T; keyName: K }>();
</script>
`.trim();

            const desc = SfcAstEngine.parse(code, 'generic-component.vue');
            expect(desc.isSfc).toBe(true);
            expect(desc.scriptSetup).toBeDefined();
            expect(desc.scriptSetup?.generic).toBe('T extends Record<string, unknown>, K extends keyof T = keyof T');
            expect(desc.scriptSetup?.content).toContain('defineProps<{ item: T; keyName: K }>()');
        });

        it('ignores pseudo-script tags inside HTML comments', () => {
            const code = `
<template>
    <!-- <script>const dummy = true;</script> -->
    <div>Real content</div>
</template>

<script setup lang="ts">
export const real = 123;
</script>
`.trim();

            const desc = SfcAstEngine.parse(code, 'comment.vue');
            expect(desc.isSfc).toBe(true);
            expect(desc.scriptSetup).toBeDefined();
            expect(desc.scriptSetup?.content.trim()).toBe('export const real = 123;');
            expect(desc.script).toBeUndefined();
        });

        it('supports both normal <script> and <script setup> in the same SFC', () => {
            const code = `
<script lang="ts">
export interface ButtonOption {
    label: string;
}
</script>

<script setup lang="ts">
import { ref } from 'vue';
const count = ref(0);
</script>
`.trim();

            const desc = SfcAstEngine.parse(code, 'dual-script.vue');
            expect(desc.isSfc).toBe(true);
            expect(desc.script).toBeDefined();
            expect(desc.script?.setup).toBe(false);
            expect(desc.script?.content).toContain('export interface ButtonOption');
            expect(desc.scriptSetup).toBeDefined();
            expect(desc.scriptSetup?.setup).toBe(true);
        });

        it('does not treat plain TS containing HTML strings as SFC', () => {
            const code = `const template = '<template><div>hello</div></template>';\nimport { foo } from 'bar';`;
            const desc = SfcAstEngine.parse(code, 'constants.ts');
            expect(desc.isSfc).toBe(false);
        });
    });

    describe('analyzeModules & extractModuleSpecifiers', () => {
        it('finds and rewrites local static template assets with Vue default attributes', () => {
            const source = [
                '<template>',
                '  <!-- <img src="./comment.svg"> -->',
                '  <img src=./cover.svg srcset="data:image/svg+xml;base64,SVG 1x, ./large.svg?raw&amp;color=blue 2x, //example.com/remote.svg 3x">',
                '  <video src="./clip.txt" poster="./poster.svg">',
                "    <source src='./fallback.txt' srcset='./wide.svg 1000w, ./narrow.svg 500w'>",
                '  </video>',
                '  <svg><image href="./symbols.svg?raw#mark" /><use xlink:href="@/lib/shared.svg#shape" /><use href="#local" /></svg>',
                "  <img :src=\"'./bound.svg'\" src='https://example.com/remote.svg'>",
                '  <img src="/public.svg"><img src="blob:example"><img src="data:image/svg+xml,DATA">',
                '  <CustomImage src="./custom.svg" />',
                '</template>',
            ].join('\n');
            const dependencies = SfcAstEngine.extractModuleSpecifiers(source);
            expect(dependencies.map(dependency => dependency.specifier)).toEqual([
                './cover.svg', './large.svg?raw&color=blue', './clip.txt', './poster.svg', './fallback.txt',
                './wide.svg', './narrow.svg', './symbols.svg?raw#mark', '@/lib/shared.svg#shape', '/public.svg',
            ]);
            expect(dependencies.every(dependency => dependency.isTemplateAsset && !dependency.isTypeOnly)).toBe(true);

            const rewritten = SfcAstEngine.transformImports(source, ({ specifier }) => specifier.replace('./', '@/assets/'));
            expect(rewritten).toContain('src="@/assets/cover.svg"');
            expect(rewritten).toContain('srcset="data:image/svg+xml;base64,SVG 1x, @/assets/large.svg?raw&amp;color=blue 2x, //example.com/remote.svg 3x"');
            expect(rewritten).toContain("srcset='@/assets/wide.svg 1000w, @/assets/narrow.svg 500w'");
            expect(rewritten).toContain('href="@/assets/symbols.svg?raw#mark"');
            expect(rewritten).toContain('<use href="#local" />');
            expect(rewritten).toContain("'./bound.svg'");
        });

        it.each([
            'data:image/svg+xml,%3Csvg%20viewBox=%220,0,10,10%22/%3E 1x, ./large.svg?raw&amp;color=blue 2x',
            'data:image/svg+xml,%3Csvg%20viewBox=%220,0,10,10%22/%3E, ./large.svg?raw&amp;color=blue 2x',
        ])('preserves data URLs with commas in template srcset: %s', srcset => {
            const source = `<template><img srcset="${srcset}" /></template>`;
            const { dependencies } = SfcAstEngine.analyzeModules(source);
            expect(dependencies.map(dependency => dependency.specifier)).toEqual(['./large.svg?raw&color=blue']);
            expect(SfcAstEngine.transformImports(source, () => '@/assets/large.svg?raw&color=blue'))
                .toBe(source.replace('./large.svg', '@/assets/large.svg'));
        });

        it('collects local srcset URLs with embedded commas and preserves candidate delimiters', () => {
            const source = '<template><img srcset="./one,a.svg, ./two.svg 2x,./three.svg 3x" /></template>';
            const { dependencies } = SfcAstEngine.analyzeModules(source);
            expect(dependencies.map(dependency => dependency.specifier)).toEqual(['./one,a.svg', './two.svg', './three.svg']);
            expect(SfcAstEngine.transformImports(source, ({ specifier }) => specifier.replace('./', '@/assets/')))
                .toBe('<template><img srcset="@/assets/one%2Ca.svg, @/assets/two.svg 2x,@/assets/three.svg 3x" /></template>');
        });

        it.each([false, true])('keeps type-only script dependencies independent of assets with style first: %s', styleFirst => {
            const specifier = '@visual/badge';
            const script = `<script setup lang="ts">import type { Badge } from '${specifier}';</script>`;
            const template = `<template><img src="${specifier}" /></template>`;
            const style = `<style>img { background: url(${specifier}); }</style><style src="${specifier}"></style>`;
            const source = (styleFirst ? [style, script, template] : [template, script, style]).join('\n');

            const { dependencies } = SfcAstEngine.analyzeModules(source);
            expect(dependencies).toMatchObject([
                { kind: 'script-type', specifier, isTypeOnly: true },
                { kind: 'template-asset', specifier, isTypeOnly: false },
                { kind: 'style-asset', specifier, isTypeOnly: false },
                { kind: 'style-src', specifier, isTypeOnly: false },
            ]);
        });

        it.each([
            { outer: '"', inner: "'" },
            { outer: "'", inner: '"' },
        ])('rewrites generic constraints and defaults inside a $outer quoted attribute', ({ outer, inner }) => {
            const source = [
                '<!-- <script setup generic="T extends import(\'./comment\').T"></script> -->',
                `<script setup lang="ts" data-label="A &amp; B" generic=${outer}T extends Record<string, import(${inner}./shape${inner}).Shape>,`,
                `    K = typeof import(${inner}./factory${inner}).make${outer}>`,
                'type Shape = import("./body").Shape;',
                'defineProps<{ value: T, key: K }>();',
                '</script>',
            ].join('\n');
            const analysis = SfcAstEngine.analyzeModules(source, 'Generic.vue');
            expect(analysis.completeness).toBe('complete');
            expect(analysis.dependencies).toMatchObject(['./body', './shape', './factory'].map(specifier => ({
                kind: 'script-type', specifier, isTypeOnly: true, isDynamic: false,
            })));
            for (const { specifier, quoteChar, range } of analysis.references) {
                expect(source.slice(range.startOffset, range.endOffset)).toBe(`${quoteChar}${specifier}${quoteChar}`);
            }
            const rewritten = SfcAstEngine.transformImports(source, ({ specifier }) => `@/types/${specifier.slice(2)}`, 'Generic.vue');
            expect(rewritten).toBe(source.replace('./shape', '@/types/shape').replace('./factory', '@/types/factory').replace('./body', '@/types/body'));
        });

        it('keeps rewritten generic specifiers valid in both TypeScript and Vue HTML', () => {
            const source = '<script setup lang="ts" generic="T extends import(\'./shape\').Shape">'
                + 'defineProps<{ value: T }>();</script>';
            const specifier = './shape"with&amp;entities';
            const rewritten = SfcAstEngine.transform(source, () => specifier);
            expect(rewritten.diagnostics).toEqual([]);
            expect(rewritten.code).toContain(String.raw`generic="T extends import('./shape\u0022with\u0026amp;entities').Shape"`);
            expect(SfcAstEngine.extractModuleSpecifiers(rewritten.code).map(ref => ref.specifier)).toEqual([specifier]);
        });

        it('rewrites entity-encoded generic references in decoded attribute order', () => {
            const source = '<script setup lang="ts" generic="T extends import(&quot;./a&amp;b&quot;).A &amp; import(&#39;./other&#39;).B">'
                + 'defineProps<{ value: T }>();</script>';
            expect(SfcAstEngine.extractModuleSpecifiers(source).map(({ specifier }) => specifier)).toEqual(['./a&b', './other']);
            const rewritten = SfcAstEngine.transform(source, ({ specifier }) => specifier === './other' ? `./a"b` : './new&name');
            expect(rewritten.diagnostics).toEqual([]);
            expect(rewritten.code).toContain('generic="T extends import(&quot;./new&amp;name&quot;).A &amp; import(\'./a&quot;b\').B"');
            expect(SfcAstEngine.extractModuleSpecifiers(rewritten.code).map(({ specifier }) => specifier)).toEqual(['./new&name', './a"b']);
        });

        it.each(['source.js', 'source.jsx', 'source.vue'])('rewrites JSDoc import query nodes in %s', filename => {
            const script = [
                '/* @type {import("./ignored-block").Shape} */',
                '// @type {import("./ignored-line").Shape}',
                '/** A description containing import("./ignored-description").Shape.',
                ' * @typedef {import("./shape").Shape} Shape',
                ' */',
                '/** @param {Shape} value @returns {typeof import(\'./factory\').make} */',
                'export function demo(value) { return value.make; }',
                'export const hint = \'import("./ignored-string").Shape\';',
                '/** @typedef {import("./trailing").Shape} Trailing */',
            ].join('\n');
            const source = filename.endsWith('.vue') ? `<script>\n${script}\n</script>` : script;
            const analysis = SfcAstEngine.analyzeModules(source, filename);
            expect(analysis.completeness).toBe('complete');
            expect(analysis.references.map(({ specifier }) => specifier)).toEqual(['./shape', './factory', './trailing']);
            expect(analysis.dependencies.every(({ kind, isTypeOnly }) => kind === 'script-type' && isTypeOnly)).toBe(true);
            const result = SfcAstEngine.transform(source, ({ specifier }) => `@/types/${specifier.slice(2)}`, filename);
            expect(result.diagnostics).toEqual([]);
            expect(result.code).toBe(source.replace('./shape', '@/types/shape').replace('./factory', '@/types/factory').replace('./trailing', '@/types/trailing'));
        });

        it('keeps a rewritten JSDoc specifier inside the comment', () => {
            const source = '/** @type {import("./shape").Shape} */\nexport const value = {};';
            const specifier = './*/shape';
            const rewritten = SfcAstEngine.transform(source, () => specifier, 'source.js');
            expect(rewritten.code).toBe(source.replace('./shape', String.raw`./\u002a/shape`));
            expect(SfcAstEngine.extractModuleSpecifiers(rewritten.code, 'source.js').map(ref => ref.specifier)).toEqual([specifier]);
        });

        it('classifies static value and type-only imports', () => {
            const code = `
import { type PropType, defineComponent } from 'vue';
import type { ButtonProps } from './button-types';
import { type A, type B } from './all-types';
import { loader } from '@/lib/utils';
export { themeConfig } from '@/lib/theme';
export type { Theme } from '@/lib/theme';
`.trim();

            const analysis = SfcAstEngine.analyzeModules(code, 'test.ts');
            const map = new Map(analysis.dependencies.map(s => [s.specifier, s]));

            expect(map.get('vue')).toMatchObject({ specifier: 'vue', isTypeOnly: false, isDynamic: false });
            expect(map.get('./button-types')).toMatchObject({ specifier: './button-types', isTypeOnly: true, isDynamic: false });
            expect(map.get('./all-types')).toMatchObject({ specifier: './all-types', isTypeOnly: true, isDynamic: false, hasVerbatimSideEffect: true });
            expect(map.get('@/lib/utils')).toMatchObject({ specifier: '@/lib/utils', isTypeOnly: false, isDynamic: false });
            expect(analysis.dependencies.filter(item => item.specifier === '@/lib/theme')).toMatchObject([
                { kind: 'script-runtime', isTypeOnly: false, isDynamic: false },
                { kind: 'script-type', isTypeOnly: true, isDynamic: false },
            ]);

            // 验证 verbatimModuleSyntax 边界
            const allTypesRef = analysis.references.find(r => r.specifier === './all-types');
            expect(allTypesRef?.hasVerbatimSideEffect).toBe(true);
            const buttonTypesRef = analysis.references.find(r => r.specifier === './button-types');
            expect(buttonTypesRef?.hasVerbatimSideEffect).toBe(false);
        });

        it.each(['.d.ts', '.d.mts', '.d.cts'])('uses type resolution for references in %s files', extension => {
            const source = [
                'import { Value } from "./types.js";',
                'import "./augment.js";',
                'export { Value } from "./types.js";',
                'export { type Label } from "./label.js";',
                'import Namespace = require("./namespace.cjs");',
                'export declare const value: typeof Namespace;',
            ].join('\n');
            const analysis = SfcAstEngine.analyzeModules(source, `consumer${extension}`);
            expect(analysis.dependencies).toMatchObject([
                { kind: 'script-type', specifier: './types.js', isTypeOnly: true, hasVerbatimSideEffect: false },
                { kind: 'script-type', specifier: './augment.js', isTypeOnly: true, hasVerbatimSideEffect: false },
                { kind: 'script-type', specifier: './label.js', isTypeOnly: true, hasVerbatimSideEffect: false },
                { kind: 'script-type', specifier: './namespace.cjs', isTypeOnly: true, hasVerbatimSideEffect: false },
            ]);
            expect(analysis.references).toHaveLength(5);
        });

        it('identifies dynamic imports', () => {
            const code = `
const mod = await import('@/components/lazy-modal');
const dynamic = import(\`@/lib/dynamic-helper\`);
`.trim();

            const specifiers = SfcAstEngine.extractModuleSpecifiers(code, 'test.ts');
            expect(specifiers).toContainEqual(expect.objectContaining({ specifier: '@/components/lazy-modal', isTypeOnly: false, isDynamic: true }));
            expect(specifiers).toContainEqual(expect.objectContaining({ specifier: '@/lib/dynamic-helper', isTypeOnly: false, isDynamic: true }));
        });

        it('classifies and rewrites TypeScript import types without changing runtime import classification', () => {
            const code = [
                '<script setup lang="ts">',
                'type Shape = import("./shape").Shape;',
                "type Factory = typeof import('./factory').make;",
                "type Mixed = typeof import('./mixed');",
                "const mixed = import('./mixed');",
                '</script>',
            ].join('\n');
            const analysis = SfcAstEngine.analyzeModules(code, 'types.vue');
            const dependencies = new Map(analysis.dependencies.map(item => [item.specifier, item]));
            expect(dependencies.get('./shape')).toMatchObject({ isTypeOnly: true, isDynamic: false });
            expect(dependencies.get('./factory')).toMatchObject({ isTypeOnly: true, isDynamic: false });
            expect(analysis.dependencies.filter(item => item.specifier === './mixed')).toMatchObject([
                { kind: 'script-type', isTypeOnly: true, isDynamic: false },
                { kind: 'script-runtime', isTypeOnly: false, isDynamic: true },
            ]);
            expect(analysis.references[0]).toMatchObject({ kind: 'import-type', range: { startLine: 2 } });

            const rewritten = SfcAstEngine.transformImports(code, ref => ref.isTypeOnly ? ref.specifier.replace('./', '@/types/') : undefined, 'types.vue');
            expect(rewritten).toContain('type Shape = import("@/types/shape").Shape;');
            expect(rewritten).toContain("type Factory = typeof import('@/types/factory').make;");
            expect(rewritten).toContain("const mixed = import('./mixed');");

            const legacy = "import type Shape = require('./shape');";
            expect(SfcAstEngine.extractModuleSpecifiers(legacy, 'types.ts')).toMatchObject([
                { specifier: './shape', isTypeOnly: true, isDynamic: false },
            ]);
        });

        it('marks non-literal dynamic import as partial completeness', () => {
            const code = `const modName = 'pkg';\nconst mod = await import(modName);`;
            const analysis = SfcAstEngine.analyzeModules(code, 'dynamic.ts');
            expect(analysis.completeness).toBe('partial');
            expect(analysis.diagnostics.some(d => d.code === 'AST_DYNAMIC_IMPORT_NON_LITERAL')).toBe(true);
        });

        it('marks CommonJS require calls as candidate references with partial completeness', () => {
            const code = `const fs = require('fs');`;
            const analysis = SfcAstEngine.analyzeModules(code, 'cjs.js');
            expect(analysis.completeness).toBe('partial');
            expect(analysis.references.some(r => r.kind === 'require' && r.specifier === 'fs')).toBe(true);
        });

        it('uses lexical value bindings to distinguish local require calls from CommonJS', () => {
            const code = [
                'export const setup = (require: (key: string) => unknown) => require("parameter-key");',
                'declare const require: (id: string) => unknown;',
                '{ const { require } = rules; require("block-key"); }',
                'const runtime = require("runtime-package");',
            ].join('\n');
            const analysis = SfcAstEngine.analyzeModules(code, './src/runtime.cts');
            expect(analysis.completeness).toBe('partial');
            expect(analysis.references).toMatchObject([{ kind: 'require', specifier: 'runtime-package' }]);
            expect(analysis.diagnostics.filter(d => d.code === 'AST_REQUIRE_CANDIDATE')).toHaveLength(1);
        });

        it('recognizes module-scope bindings in Vue script setup', () => {
            const code = [
                '<script lang="ts">',
                'import { lookup as require } from "./lookup";',
                '</script>',
                '<script setup lang="ts">',
                'const value = require("application-key");',
                '</script>',
                '<template><span>{{ value }}</span></template>',
            ].join('\n');
            const analysis = SfcAstEngine.analyzeModules(code, 'Lookup.vue');
            expect(analysis.completeness).toBe('complete');
            expect(analysis.references).toMatchObject([{ kind: 'import-declaration', specifier: './lookup' }]);
        });

        it('reports invalid completeness on SFC syntax errors', () => {
            const brokenSfc = `<template><div unclosed></template>`;
            const analysis = SfcAstEngine.analyzeModules(brokenSfc, 'broken.vue');
            expect(analysis.completeness).toBe('invalid');
            expect(analysis.diagnostics.some(d => d.code === 'SFC_PARSE_ERROR')).toBe(true);
        });

        it('reports error diagnostic and invalid completeness on unsupported script lang', () => {
            const code = `<script lang="coffeescript">\nimport a from 'a';\n</script>`;
            const analysis = SfcAstEngine.analyzeModules(code, 'coffee.vue');
            expect(analysis.completeness).toBe('invalid');
            expect(analysis.diagnostics.some(d => d.code === 'AST_UNKNOWN_SCRIPT_LANG')).toBe(true);
        });

        it('extracts module specifiers across dual <script> blocks in SFC', () => {
            const code = `
<script lang="ts">
import { defineComponent } from 'vue';
import type { CommonProps } from './types';
</script>

<script setup lang="ts">
import { ref } from 'vue';
import { useButton } from '@/composables/useButton';
</script>
`.trim();

            const specifiers = SfcAstEngine.extractModuleSpecifiers(code, 'component.vue');
            const map = new Map(specifiers.map(s => [s.specifier, s]));

            expect(map.get('vue')).toMatchObject({ specifier: 'vue', isTypeOnly: false, isDynamic: false });
            expect(map.get('./types')).toMatchObject({ specifier: './types', isTypeOnly: true, isDynamic: false });
            expect(map.get('@/composables/useButton')).toMatchObject({ specifier: '@/composables/useButton', isTypeOnly: false, isDynamic: false });
        });

        it('handles inline type-only imports correctly', () => {
            const code = `import { type VariantProps } from 'class-variance-authority';`;
            const items = SfcAstEngine.extractModuleSpecifiers(code, 'button.ts');
            expect(items).toContainEqual(expect.objectContaining({ specifier: 'class-variance-authority', isTypeOnly: true, isDynamic: false }));
        });

        it('handles mixed value and inline type imports', () => {
            const code = `import { type A, b } from 'mix';`;
            const items = SfcAstEngine.extractModuleSpecifiers(code, 'mix.ts');
            expect(items).toContainEqual(expect.objectContaining({ specifier: 'mix', isTypeOnly: false, isDynamic: false }));
        });

        it('handles default import mixed with inline type', () => {
            const code = `import d, { type Foo } from 'def';`;
            const items = SfcAstEngine.extractModuleSpecifiers(code, 'def.ts');
            expect(items).toContainEqual(expect.objectContaining({ specifier: 'def', isTypeOnly: false, isDynamic: false }));
        });

        it('handles export type re-exports', () => {
            const code = `export { type Foo } from './bar';\nexport type * from './star';`;
            const items = SfcAstEngine.extractModuleSpecifiers(code, 'export.ts');
            expect(items).toContainEqual(expect.objectContaining({ specifier: './bar', isTypeOnly: true, isDynamic: false }));
            expect(items).toContainEqual(expect.objectContaining({ specifier: './star', isTypeOnly: true, isDynamic: false }));
        });
    });

    describe('transformImports & transform', () => {
        it('preserves native single quotes, double quotes and template backticks', () => {
            const code = `
import { a } from 'pkg-a';
import { b } from "pkg-b";
const c = import(\`pkg-c\`);
`.trim();

            const transformed = SfcAstEngine.transformImports(code, ctx => {
                if (ctx.specifier === 'pkg-a') return 'alias-a';
                if (ctx.specifier === 'pkg-b') return 'alias-b';
                if (ctx.specifier === 'pkg-c') return 'alias-c';
                return ctx.specifier;
            }, 'test.ts');

            expect(transformed).toContain("import { a } from 'alias-a';");
            expect(transformed).toContain('import { b } from "alias-b";');
            expect(transformed).toContain('const c = import(`alias-c`);');
        });

        it('achieves character-level fidelity preserving JSDoc, inline comments and empty lines in SFC', () => {
            const code = `
<template>
    <div>test</div>
</template>

<script setup lang="ts">
/**
 * Leading comment
 */
import { ref } from 'vue'; // trailing inline comment

// Intermediary comment
import { utils } from '@/lib/utils';

const x = ref(1);
</script>
`.trim();

            const transformed = SfcAstEngine.transformImports(code, ctx => {
                if (ctx.specifier === '@/lib/utils') return '@/shared/utils';
                return ctx.specifier;
            }, 'button.vue');

            expect(transformed).toContain("/**\n * Leading comment\n */");
            expect(transformed).toContain("// trailing inline comment");
            expect(transformed).toContain("// Intermediary comment");
            expect(transformed).toContain("import { utils } from '@/shared/utils';");
            expect(transformed).toContain("<template>\n    <div>test</div>\n</template>");
        });

        it('transforms imports correctly in dual <script> SFC blocks', () => {
            const code = `
<script lang="ts">
import { a } from '@/lib/a';
</script>

<script setup lang="ts">
import { b } from '@/lib/b';
</script>
`.trim();

            const transformed = SfcAstEngine.transformImports(code, ctx => {
                return ctx.specifier.replace('@/lib/', '@/core/');
            }, 'dual.vue');

            expect(transformed).toContain("import { a } from '@/core/a';");
            expect(transformed).toContain("import { b } from '@/core/b';");
        });

        it('properly escapes quotes, backslashes and newlines in replacement specifiers', () => {
            const code = `import { a } from 'old-pkg';`;
            const transformed = SfcAstEngine.transformImports(code, () => {
                return "new'pkg\\path\nline";
            }, 'test.ts');

            expect(transformed).toBe(`import { a } from 'new\\'pkg\\\\path\\nline';`);
        });

        it('returns changed=false when no replacements are made', () => {
            const code = `import { a } from 'pkg';`;
            const result = SfcAstEngine.transform(code, ctx => ctx.specifier, 'test.ts');
            expect(result.changed).toBe(false);
            expect(result.code).toBe(code);
        });

        it('escapes quotes in replacement specifier to produce valid output', () => {
            const code = `import { a } from 'pkg';`;
            const result = SfcAstEngine.transform(code, () => {
                return "invalid'quote";
            }, 'test.ts');

            expect(result.changed).toBe(true);
            expect(result.code).toContain("invalid\\'quote");
        });

        it('blocks transform when source has invalid syntax', () => {
            const code = `import { a } from;`;
            const result = SfcAstEngine.transform(code, () => 'new-pkg', 'test.ts');
            expect(result.changed).toBe(false);
            expect(result.code).toBe(code);
            expect(result.diagnostics.length).toBeGreaterThan(0);
        });
    });
});
