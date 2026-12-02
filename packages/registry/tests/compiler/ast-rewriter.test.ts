import { getModuleDependencyKey } from 'brutx-shared-vue/ast';
import { describe, expect, it } from 'vitest';
import {
    analyzeModuleSource,
    assertKnownRegistryDeps,
    extractComponentFileDeps,
    extractDeps,
    extractModuleSpecifiers,
    extractRegistryDeps,
    extractUnknownRegistryDeps,
    getFileType,
    rewriteAnalyzedImports,
    rewriteImports,
} from '../../src/compiler/ast-rewriter.js';

describe('AstRewriter', () => {
    it('rewrites component imports to registry aliases correctly', () => {
        const code = [
            'import Button from \'../button/Button.vue\';',
            'import { useLocale } from \'../composables/useLocale\';',
            'import { cn } from \'../lib/utils\';',
            'import LocalPart from \'./LocalPart.vue\';',
        ].join('\n');

        const rewritten = rewriteImports(code, 'dialog');
        expect(rewritten).toContain('\'@/components/ui/button/Button.vue\'');
        expect(rewritten).toContain('\'@/composables/useLocale\'');
        expect(rewritten).toContain('\'@/lib/utils\'');
        expect(rewritten).toContain('\'@/components/ui/dialog/LocalPart.vue\'');
    });

    it('rewrites same-directory imports for composables with composable context', () => {
        const code = 'import { helper } from \'./helper\';';
        expect(rewriteImports(code, 'button', 'composable')).toBe('import { helper } from \'@/composables/helper\';');
    });

    it('preserves comments, indentation and does not touch template or style in Vue SFC', () => {
        const sfc = [
            '<template>',
            '  <div>',
            '    <!-- import Fake from "../button/Button.vue" -->',
            '    <p>Some text with ./LocalPart.vue</p>',
            '  </div>',
            '</template>',
            '',
            '<script setup lang="ts">',
            '// Note: keep this comment untouched',
            'import Button from \'../button/Button.vue\';',
            'import LocalPart from \'./LocalPart.vue\';',
            '</script>',
            '',
            '<style scoped>',
            '.btn { background: url("./bg.png"); }',
            '</style>',
        ].join('\n');

        const rewritten = rewriteImports(sfc, 'dialog');

        // Template and Style should remain completely unchanged
        expect(rewritten).toContain('<!-- import Fake from "../button/Button.vue" -->');
        expect(rewritten).toContain('<p>Some text with ./LocalPart.vue</p>');
        expect(rewritten).toContain('.btn { background: url("./bg.png"); }');

        // Script block rewritten precisely
        expect(rewritten).toContain('// Note: keep this comment untouched');
        expect(rewritten).toContain('import Button from \'@/components/ui/button/Button.vue\';');
        expect(rewritten).toContain('import LocalPart from \'@/components/ui/dialog/LocalPart.vue\';');
    });

    it('extracts library and registry dependencies from rewritten code', () => {
        const code = [
            'import { cn } from \'@/lib/utils\';',
            'import type { TableColumn } from \'@/lib/data-table-types\';',
            'export { useForwardProps } from \'@/composables/useForwardProps\';',
            'import { tableKey } from \'@/lib/table-key.ts\';',
            'import Button from \'@/components/ui/button/Button.vue\';',
            'import DataTable from \'@/components/ui/data-table/DataTable.vue\';',
            'await import(\'@/components/ui/popover/PopoverContent.vue\');',
        ].join('\n');

        expect(extractDeps(code, 'lib')).toEqual(['utils.ts', 'data-table-types.ts', 'table-key.ts']);
        expect(extractDeps(code, 'composables')).toEqual(['useForwardProps.ts']);
        expect(extractRegistryDeps(code, 'data-table')).toEqual(['button', 'popover']);
        expect(extractUnknownRegistryDeps(code)).toEqual([]);
    });

    it('reuses classified source facts while rewriting and separating type-only registry imports', () => {
        const source = [
            "import type { ButtonProps } from '../button/types';",
            "import { useLocale } from '../../composables/useLocale';",
            "const loadPopover = () => import('../popover/Popover.vue');",
        ].join('\n');
        const knownComponents = new Set(['button', 'dialog', 'popover']);
        const analyzed = analyzeModuleSource(source, '/src/components/dialog/Content.ts');
        const rewritten = rewriteAnalyzedImports(analyzed, 'dialog', 'component', knownComponents);

        expect(rewritten.code).toContain("from '@/components/ui/button/types'");
        expect(rewritten.code).toContain("from '@/composables/useLocale'");
        expect(rewritten.code).toContain("import('@/components/ui/popover/Popover.vue')");
        expect(extractRegistryDeps(rewritten, 'dialog', knownComponents)).toEqual(['popover']);
        expect(extractDeps(rewritten, 'composables')).toEqual(['useLocale.ts']);
        expect(() => assertKnownRegistryDeps(rewritten, 'dialog', 'Content.ts')).not.toThrow();
    });

    it('keeps dependency kinds when several references rewrite to the same specifier', () => {
        const source = [
            '<template><img src="@visual/badge" srcset="@visual/badge 1x, @visual/badge 2x" /></template>',
            '<script setup lang="ts">',
            'import type { Badge } from "@visual/badge";',
            'import { badge } from "./badge";',
            '</script>',
            '<style>img { background: url(@visual/badge); }</style>',
        ].join('\n');
        const target = '@/lib/badge.svg';
        const rewritten = rewriteAnalyzedImports(
            analyzeModuleSource(source),
            'button',
            'component',
            undefined,
            new Map([
                [getModuleDependencyKey('script-type', '@visual/badge'), target],
                [getModuleDependencyKey('script-runtime', './badge'), target],
                [getModuleDependencyKey('template-asset', '@visual/badge'), target],
                [getModuleDependencyKey('style-asset', '@visual/badge'), target],
            ]),
        );

        expect(rewritten.code).toBe(source.replaceAll('@visual/badge', target).replace('./badge', target));
        expect(rewritten.dependencies).toMatchObject([
            { kind: 'script-type', specifier: target, isTypeOnly: true },
            { kind: 'script-runtime', specifier: target, isTypeOnly: false },
            { kind: 'template-asset', specifier: target, isTypeOnly: false },
            { kind: 'style-asset', specifier: target, isTypeOnly: false },
        ]);
        expect(extractModuleSpecifiers(rewritten)).toEqual([target]);
    });

    it('normalizes known direct component aliases and extracts their dependencies', () => {
        const source = [
            "import Button from '@/components/button'",
            "import { PopoverContent } from '@/components/popover/PopoverContent.vue'",
            "import type { ButtonProps } from '@/components/button/types'",
        ].join('\n');
        const knownComponents = new Set(['button', 'dialog', 'popover']);
        const rewritten = rewriteAnalyzedImports(
            analyzeModuleSource(source, '/src/components/dialog/Content.vue'),
            'dialog',
            'component',
            knownComponents,
        );

        expect(rewritten.code).toContain("from '@/components/ui/button'");
        expect(rewritten.code).toContain("from '@/components/ui/popover/PopoverContent.vue'");
        expect(rewritten.code).toContain("from '@/components/ui/button/types'");
        expect(extractRegistryDeps(rewritten, 'dialog', knownComponents)).toEqual(['button', 'popover']);
        expect(rewritten.dependencies.find(dependency => dependency.isTypeOnly)).toMatchObject({
            specifier: '@/components/ui/button/types',
            isTypeOnly: true,
        });
    });

    it('extracts direct alias dependencies without rewriting and leaves unknown aliases unchanged', () => {
        const source = [
            "import Button from '@/components/button'",
            "import Missing from '@/components/missing-widget'",
        ].join('\n');
        const knownComponents = new Set(['button', 'dialog']);

        expect(extractRegistryDeps(source, 'dialog', knownComponents)).toEqual(['button']);
        expect(rewriteImports(source, 'dialog', 'component', knownComponents)).toContain(
            "from '@/components/missing-widget'",
        );
    });

    it('does not add a runtime dependency for a pure type-only direct component alias', () => {
        const source = "import type { ButtonProps } from '@/components/button/types'";
        const knownComponents = new Set(['button', 'dialog']);
        const rewritten = rewriteAnalyzedImports(
            analyzeModuleSource(source, '/src/components/dialog/types.ts'),
            'dialog',
            'component',
            knownComponents,
        );

        expect(rewritten.code).toContain("from '@/components/ui/button/types'");
        expect(rewritten.dependencies).toMatchObject([
            { specifier: '@/components/ui/button/types', isTypeOnly: true },
        ]);
        expect(extractRegistryDeps(rewritten, 'dialog', knownComponents)).toEqual([]);
    });

    it('finds unknown component imports and throws descriptive errors', () => {
        const code = [
            'import Button from \'@/components/ui/button/Button.vue\';',
            'import Missing from \'@/components/ui/missing-widget/MissingWidget.vue\';',
        ].join('\n');

        expect(extractUnknownRegistryDeps(code)).toEqual(['missing-widget']);
        expect(() => assertKnownRegistryDeps(code, 'dialog', 'DialogContent.vue'))
            .toThrow('Unknown registry component import(s) in "dialog" (DialogContent.vue): missing-widget');
    });

    it('extracts component internal files', () => {
        const code = [
            'import Header from \'@/components/ui/dialog/DialogHeader.vue\';',
            'import Footer from \'@/components/ui/dialog/DialogFooter.vue\';',
        ].join('\n');

        expect(extractComponentFileDeps(code, 'dialog')).toEqual(['DialogHeader.vue', 'DialogFooter.vue']);
    });

    it('resolves correct registry file types', () => {
        expect(getFileType('src/components/button/Button.vue')).toBe('registry:ui');
        expect(getFileType('src/composables/useLocale.ts')).toBe('registry:hook');
        expect(getFileType('src/lib/utils.ts')).toBe('registry:lib');
        expect(getFileType('src/directives/vClickOutside.ts')).toBe('registry:directive');
    });
});
