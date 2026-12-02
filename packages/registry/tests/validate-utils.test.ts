import { describe, expect, it } from 'vitest'
import { projectPublicIndexExports } from '../../shared/src/ast/public-index-projection.js'
import {
    buildDependencyGraph,
    classifyRegistryImport,
    findRegistryDependencyCycles,
    findUnknownRegistryReferences,
    formatDependencyGraphDot,
    formatDependencyGraphJson,
    formatRegistryDependencyGraph,
    REGISTRY_MANIFEST_SCHEMA_URL,
    validateComponentSourceFiles,
    validateDocsComponentPageCoverage,
    validateDocsDemoCoverage,
    validateGeneratedItemMatchesMetadata,
    validateRegistryItemDelivery,
    validateRegistryItemInternalImports,
    validateRegistryItemNames,
    validateRegistryManifestConsistency,
    validateRegistryPublicIndexProjection,
    type RegistryBuildManifestSnapshot,
} from '../scripts/validate-utils'
import type { RegistryIndexItem } from 'brutx-shared-vue'

describe('validate-registry helpers', () => {
    it.each([
        [['button', 'dialog'], ['dialog'], ['Missing registry items: button']],
        [['dialog', 'button'], [], ['Missing registry items: button, dialog']],
        [['button', 'dialog'], ['button', 'dialog', 'custom'], ['Unexpected registry items: custom']],
        [['button', 'dialog'], ['dialog', 'button'], []],
        [['button'], ['custom'], ['Missing registry items: button', 'Unexpected registry items: custom']],
    ])('compares expected registry items %j with snapshot items %j', (expected, actual, errors) => {
        expect(validateRegistryItemNames(expected, actual)).toEqual(errors)
    })

    it('projects namespaces, star exports and declaration bindings', () => {
        const source = [
            "export * from './values'",
            "export type * from './types'",
            "export * as helpers from './helpers'",
            'export class Widget {}',
            'export const { first, nested: { second } } = source',
            'export const [third, ...rest] = values',
            'export default function component() {}',
            'export = legacy',
        ].join('\n')

        expect(projectPublicIndexExports(source)).toEqual([
            'commonjs:default',
            'namespace:helpers',
            'type:*:./types',
            'type:Widget',
            'value:*:./values',
            'value:Widget',
            'value:default',
            'value:first',
            'value:rest',
            'value:second',
            'value:third',
        ])
    })

    it('finds registry dependencies that do not reference known items', () => {
        expect(findUnknownRegistryReferences([
            { name: 'button', registryDependencies: [] },
            { name: 'dialog', registryDependencies: ['button', 'missing'] },
        ])).toEqual([
            { component: 'dialog', dependency: 'missing' },
        ])
    })

    it('finds dependency cycles across registry items', () => {
        expect(findRegistryDependencyCycles([
            { name: 'a', registryDependencies: ['b'] },
            { name: 'b', registryDependencies: ['c'] },
            { name: 'c', registryDependencies: ['a'] },
            { name: 'd', registryDependencies: ['a'] },
        ])).toEqual([
            ['a', 'b', 'c', 'a'],
        ])
    })

    it('ignores acyclic dependency graphs', () => {
        expect(findRegistryDependencyCycles([
            { name: 'button', registryDependencies: [] },
            { name: 'dialog', registryDependencies: ['button'] },
            { name: 'popover', registryDependencies: ['button'] },
        ])).toEqual([])
    })

    it('formats a sorted registry dependency graph', () => {
        expect(formatRegistryDependencyGraph([
            { name: 'dialog', registryDependencies: ['button', 'popover'] },
            { name: 'button', registryDependencies: [] },
            { name: 'alert-dialog', registryDependencies: ['dialog', 'button'] },
        ])).toEqual([
            'alert-dialog -> button, dialog',
            'button -> (none)',
            'dialog -> button, popover',
        ])
    })

    it('accepts a manifest that matches index items', () => {
        expect(validateRegistryManifestConsistency(createManifest({
            items: {
                button: {
                    integrity: 'sha256-button',
                    fileCount: 1,
                    dependencies: [],
                    registryDependencies: [],
                    category: 'action',
                    examples: [],
                    status: 'stable',
                },
                dialog: {
                    integrity: 'sha256-dialog',
                    fileCount: 2,
                    dependencies: ['reka-ui', '@vueuse/core'],
                    registryDependencies: ['button'],
                    category: 'overlay',
                    examples: ['dialog-demo'],
                    status: 'deprecated',
                    replacement: 'modal',
                },
            },
        }), createIndex([
            createIndexItem('button', {
                integrity: 'sha256-button',
                fileCount: 1,
                dependencies: [],
                registryDependencies: [],
                category: 'action',
                examples: [],
                status: 'stable',
            }),
            createIndexItem('dialog', {
                integrity: 'sha256-dialog',
                fileCount: 2,
                dependencies: ['@vueuse/core', 'reka-ui'],
                registryDependencies: ['button'],
                category: 'overlay',
                examples: ['dialog-demo'],
                status: 'deprecated',
                replacement: 'modal',
            }),
        ]))).toEqual([])
    })

    it('reports manifest schema and registry version drift', () => {
        expect(validateRegistryManifestConsistency(createManifest({
            schemaVersion: 2,
            registryVersion: '0.0.0',
            itemCount: 0,
            items: {},
        }), createIndex([], {
            schemaVersion: 1,
            registryVersion: '0.1.0',
        }))).toEqual([
            'schemaVersion 2 does not match index schemaVersion 1',
            'registryVersion "0.0.0" does not match index registryVersion "0.1.0"',
        ])
    })

    it('reports manifest item count, missing items, and extra items', () => {
        expect(validateRegistryManifestConsistency(createManifest({
            itemCount: 3,
            items: {
                button: {
                    integrity: 'sha256-button',
                    fileCount: 1,
                    dependencies: [],
                    registryDependencies: [],
                },
                ghost: {
                    integrity: 'sha256-ghost',
                    fileCount: 1,
                    dependencies: [],
                    registryDependencies: [],
                },
            },
        }), createIndex([
            createIndexItem('button', { integrity: 'sha256-button', fileCount: 1 }),
            createIndexItem('dialog', { integrity: 'sha256-dialog', fileCount: 1 }),
        ]))).toEqual([
            'itemCount 3 does not match index item count 2',
            'missing item "dialog"',
            'extra item "ghost"',
        ])
    })

    it('reports manifest metadata drift for matching items', () => {
        expect(validateRegistryManifestConsistency(createManifest({
            items: {
                dialog: {
                    integrity: 'sha256-old',
                    fileCount: 1,
                    dependencies: ['old-dep'],
                    registryDependencies: ['old-component'],
                    category: 'layout',
                    examples: ['old-example'],
                    status: 'stable',
                    replacement: 'legacy-dialog',
                },
            },
        }), createIndex([
            createIndexItem('dialog', {
                integrity: 'sha256-new',
                fileCount: 2,
                dependencies: ['new-dep'],
                registryDependencies: ['button'],
                category: 'overlay',
                examples: ['dialog-demo'],
                status: 'deprecated',
                replacement: 'modal',
            }),
        ]))).toEqual([
            'item "dialog" integrity mismatch',
            'item "dialog" fileCount 1 does not match index file count 2',
            'item "dialog" dependencies mismatch',
            'item "dialog" registryDependencies mismatch',
            'item "dialog" examples mismatch',
            'item "dialog" category mismatch',
            'item "dialog" status mismatch',
            'item "dialog" replacement mismatch',
        ])
    })

    it('reports manifest top-level contract drift', () => {
        expect(validateRegistryManifestConsistency(createManifest({
            $schema: 'https://example.test/registry-manifest.schema.json',
            name: 'brutx-next',
            buildTimestamp: 'not-a-date',
            gitCommit: '',
            items: {
                dialog: {
                    integrity: 'sha256-dialog',
                    fileCount: 1,
                    dependencies: [],
                    registryDependencies: [],
                },
                button: {
                    integrity: 'sha256-button',
                    fileCount: 1,
                    dependencies: [],
                    registryDependencies: [],
                },
            },
        }), createIndex([
            createIndexItem('button', { integrity: 'sha256-button', fileCount: 1 }),
            createIndexItem('dialog', { integrity: 'sha256-dialog', fileCount: 1 }),
        ]))).toEqual([
            `$schema "https://example.test/registry-manifest.schema.json" does not match expected "${REGISTRY_MANIFEST_SCHEMA_URL}"`,
            'name "brutx-next" does not match index name "brutx-vue"',
            'buildTimestamp "not-a-date" is not a valid date-time',
            'gitCommit must be null or a non-empty string',
            'manifest items must be sorted by name',
        ])
    })

    it('validates component metadata against source file inventory', () => {
        expect(validateComponentSourceFiles('button', {
            name: 'button',
            description: 'Button component',
            dependencies: [],
            category: 'action',
            examples: [],
            files: ['Button.vue', 'button-variants.ts'],
            composables: ['useButton.ts'],
            directives: ['button.ts'],
        }, {
            componentFiles: new Set(['Button.vue', 'button-variants.ts']),
            composables: new Set(['useButton.ts']),
            directives: new Set(['button.ts']),
        })).toEqual([])
    })

    it('reports unsafe, duplicate, and missing metadata source files', () => {
        expect(validateComponentSourceFiles('button', {
            name: 'wrong-button',
            description: 'Button component',
            dependencies: [],
            category: 'action',
            examples: [],
            files: ['Button.vue', 'Button.vue', '../escape.ts', 'Missing.vue'],
            composables: ['missingComposable.ts'],
            directives: ['missingDirective.ts'],
        }, {
            componentFiles: new Set(['Button.vue']),
            composables: new Set(),
            directives: new Set(),
        })).toEqual([
            '[button] registry metadata entry name "wrong-button" does not match its key',
            '[button] duplicate component file "Button.vue"',
            '[button] component file "../escape.ts" must be a portable relative file path',
            '[button] declared component file "Missing.vue" does not exist in source',
            '[button] declared composable "missingComposable.ts" does not exist in source',
            '[button] declared directive "missingDirective.ts" does not exist in source',
        ])
    })

    it('validates docs component page coverage with aliases and exemptions', () => {
        expect(validateDocsComponentPageCoverage({
            locale: 'en',
            componentNames: ['button', 'color-picker', 'legacy-card'],
            pageSlugs: new Set(['button', 'color-picker']),
            aliases: {
                'color-picker': 'color-picker',
            },
            exemptions: new Set(['legacy-card']),
        })).toEqual([])
    })

    it('reports missing and unknown docs component pages', () => {
        expect(validateDocsComponentPageCoverage({
            locale: 'zh',
            componentNames: ['button', 'tree-select'],
            pageSlugs: new Set(['button', 'ghost']),
        })).toEqual([
            '[docs:zh] Missing docs page for "tree-select" at "tree-select.md"',
            '[docs:zh] Docs page "ghost.md" does not map to registry metadata',
        ])
    })

    it('validates generated registry item metadata against shared metadata', () => {
        const item = createRegistryItem('button', {
            title: 'Button',
            description: 'Button component',
            dependencies: ['reka-ui'],
            category: 'action',
            examples: ['button-demo'],
            files: [
                'components/ui/button/Button.vue',
                'components/ui/button/button-variants.ts',
                'composables/useButton.ts',
            ],
        })

        expect(validateGeneratedItemMatchesMetadata(item, {
            name: 'button',
            title: 'Button',
            description: 'Button component',
            dependencies: ['reka-ui'],
            category: 'action',
            examples: ['button-demo'],
            files: ['Button.vue', 'button-variants.ts'],
            composables: ['useButton.ts'],
        })).toEqual([])
    })

    it('reports generated registry item drift from shared metadata', () => {
        const item = createRegistryItem('button', {
            title: 'Old Button',
            description: 'Old description',
            dependencies: ['old-dep'],
            category: 'layout',
            examples: ['old-demo'],
            status: 'stable',
            replacement: 'old-button',
            files: ['components/ui/button/Button.vue'],
        })

        expect(validateGeneratedItemMatchesMetadata(item, {
            name: 'button',
            title: 'Button',
            description: 'Button component',
            dependencies: ['reka-ui'],
            category: 'action',
            examples: ['button-demo'],
            status: 'legacy',
            replacement: 'new-button',
            files: ['Button.vue', 'button-variants.ts'],
        })).toEqual([
            'title does not match registry metadata',
            'description does not match registry metadata',
            'item "button" dependencies mismatch',
            'item "button" examples mismatch',
            'category does not match registry metadata',
            'status does not match registry metadata',
            'replacement does not match registry metadata',
            'declared file "components/ui/button/button-variants.ts" is missing from generated registry item',
        ])
    })

    it('matches generated public index exports to the current UI index projection', () => {
        const currentIndex = [
            "export { default as Button } from './Button.vue'",
            "export { buttonVariants as buttonVariants } from './button-variants'",
            "export type { ButtonProps as ButtonProps } from './button-types'",
        ].join('\n')
        const item = createRegistryItem('button', {
            files: ['components/ui/button/index.ts'],
        })
        item.files[0].content = [
            "export type { ButtonProps } from './button-types'",
            "export { buttonVariants } from './button-variants'",
            "export { default as Button } from './Button.vue'",
        ].join('\n')

        expect(validateRegistryPublicIndexProjection(item, currentIndex)).toEqual([])
    })

    it('reports missing and stale public index exports', () => {
        const currentIndex = [
            "export { default as Button } from './Button.vue'",
            "export type { ButtonProps } from './button-types'",
        ].join('\n')
        const item = createRegistryItem('button', {
            files: ['components/ui/button/index.ts'],
        })
        item.files[0].content = [
            "export { default as Button } from './Button.vue'",
            'export const staleExport = true',
        ].join('\n')

        expect(validateRegistryPublicIndexProjection(item, currentIndex)).toEqual([
            'public index export projection does not match current UI index (expected [type:ButtonProps, value:Button], received [value:Button, value:staleExport])',
        ])
    })

    it('reports generated registry items without a public index', () => {
        const item = createRegistryItem('button', {
            files: ['components/ui/button/Button.vue'],
        })

        expect(validateRegistryPublicIndexProjection(item, "export { default as Button } from './Button.vue'")).toEqual([
            'public index "components/ui/button/index.ts" is missing from generated registry item',
        ])
    })

    it('reports missing files for internal alias imports in generated registry items', () => {
        const item = createRegistryItem('dialog', {
            description: 'Dialog component',
            files: [
                'components/ui/dialog/DialogContent.vue',
                'components/ui/dialog/dialog-variants.ts',
                'lib/modal-variants.ts',
                'composables/useDialog.ts',
            ],
        })
        item.files[0].content = "import { dialogContentVariants } from '@/components/ui/dialog/dialog-variants'\n"
        item.files[1].content = "import { baseModalContentClasses } from '@/lib/modal-variants'\n"
        item.files[2].content = "import { brutalPress } from '@/lib/brutal-interaction-variants'\n"
        item.files[3].content = "import { useLocale } from '@/composables/useLocale'\n"

        expect(validateRegistryItemInternalImports(item)).toEqual([
            expect.stringMatching(/modal-variants\.ts:1:\d+.*imports runtime module "@\/lib\/brutal-interaction-variants"/u),
            expect.stringMatching(/useDialog\.ts:1:\d+.*imports runtime module "@\/composables\/useLocale"/u),
        ])
    })

    it('accepts exact template resources delivered by the referencing entry', () => {
        const item = createRegistryItem('button', {
            description: 'Button',
            files: ['components/ui/button/Button.vue', 'assets/icon dark.svg', 'components/ui/card/icon.svg'],
        })
        item.files[0].content = '<template><img srcset="@/assets/icon%20dark.svg?url#mark 1x, ../card/icon.svg 2x"></template>'

        expect(validateRegistryItemDelivery(item)).toEqual([])

        item.files.pop()
        expect(validateRegistryItemDelivery(item)).toEqual([
            expect.stringContaining('references template asset "../card/icon.svg"'),
        ])

        const dependency = createRegistryItem('card', {
            description: 'Card',
            files: ['components/ui/card/icon.svg'],
        })
        expect(validateRegistryItemDelivery({ ...item, registryDependencies: ['card'] }, new Map([[dependency.name, dependency]]))).toEqual([])
    })

    it('requires an owned template to reference delivered resources in eligible paths', () => {
        const item = createRegistryItem('button', {
            description: 'Button',
            files: [
                'components/ui/button/Button.vue',
                'other/icon.svg',
                'assets/unreferenced.svg',
                'components/ui/card/Extra.vue',
                'components/ui/card/unreferenced.svg',
            ],
        })
        item.files[0].content = '<template><img src="@/other/icon.svg"></template>'
        item.files[3].content = '<template><img src="./unreferenced.svg"></template>'

        expect(validateRegistryItemDelivery(item)).toEqual([
            expect.stringContaining('File path "other/icon.svg"'),
            expect.stringContaining('File path "assets/unreferenced.svg"'),
            expect.stringContaining('File path "components/ui/card/Extra.vue"'),
            expect.stringContaining('File path "components/ui/card/unreferenced.svg"'),
        ])
    })

    it('requires copied shared types for source typechecking', () => {
        const item = createRegistryItem('tree-select', { files: ['components/ui/tree-select/index.ts'] })
        item.files[0].content = "export type TreeNode = import('@/types/tree').TreeNode\n"
        expect(validateRegistryItemInternalImports(item)).toEqual([
            expect.stringContaining('file "components/ui/tree-select/index.ts:1:31" references type module "@/types/tree"'),
        ])
        item.files.push({ path: 'types/tree.ts', content: 'export interface TreeNode { key: string }', type: 'registry:lib' })
        expect(validateRegistryItemInternalImports(item)).toEqual([])
    })

    it('requires runtime npm packages in the transitive installation and preserves manual declarations', () => {
        const item = {
            ...createRegistryItem('dialog', {
                description: 'Dialog',
                files: ['components/ui/dialog/index.ts', 'composables/useDialog.d.mts'],
                dependencies: ['@types/example'],
            }),
            registryDependencies: ['card'],
        }
        item.files[0].content = [
            "import 'vue'",
            "import 'clsx'",
            "import 'node:path'",
            "import type { Shape } from '@example/type-only'",
            "export type Palette = import('@example/other-types').Palette",
            "export { type Token } from '@example/theme/types'",
            "export const load = () => import('@example/renderer/runtime.js')",
        ].join('\n')
        item.files[1].content = "export { Shape } from '@example/declaration-export'"
        const card = {
            ...createRegistryItem('card', { description: 'Card', files: [] }),
            registryDependencies: ['button'],
        }
        const button = createRegistryItem('button', {
            description: 'Button',
            files: [],
            dependencies: ['@example/renderer@1.2.3', '@example/theme@next'],
        })
        const items = new Map([[card.name, card], [button.name, button]])

        expect(validateRegistryItemDelivery(item, new Map([[card.name, card]]))).toEqual([
            expect.stringMatching(/dialog\/index\.ts:6:\d+.*@example\/theme\/types.*npm package "@example\/theme"/u),
            expect.stringMatching(/dialog\/index\.ts:7:\d+.*@example\/renderer\/runtime\.js.*npm package "@example\/renderer"/u),
        ])
        expect(validateRegistryItemDelivery(item, items)).toEqual([])
        expect(button.dependencies).toEqual(['@example/renderer@1.2.3', '@example/theme@next'])
        expect(item.dependencies).toEqual(['@types/example'])
    })

    it('requires npm package subpaths alongside builtins and locally bound require calls', () => {
        const item = createRegistryItem('dialog', { description: 'Dialog', files: ['components/ui/dialog/Dialog.vue'] })
        item.files[0].content = [
            '<script setup lang="ts">',
            "import 'node:fs'",
            "import 'fs/promises'",
            "import 'events/events.js'",
            'const require = (key: string) => key',
            "const value = require('application-key')",
            '</script>',
            '<template><div>{{ value }}</div></template>',
        ].join('\n')
        expect(validateRegistryItemDelivery(item)).toEqual([
            expect.stringMatching(/Dialog\.vue:4:\d+.*events\/events\.js.*npm package "events"/u),
        ])
        expect(validateRegistryItemDelivery({ ...item, dependencies: ['events@3.3.0'] })).toEqual([])
    })

    it.each([['.js', '.d.ts'], ['.mjs', '.d.mts'], ['.cjs', '.d.cts']])('checks declarations reached through %s specifiers', (requested, declaration) => {
        const item = createRegistryItem('tree-select', {
            description: 'Tree select',
            files: ['components/ui/tree-select/index.ts', `types/tree${declaration}`],
        })
        item.files[0].content = `export type TreeNode = import('@/types/tree${requested}').TreeNode\n`
        expect(validateRegistryItemInternalImports(item)).toEqual([])

        item.files[0].content = `export { tree } from '@/types/tree${requested}'\n`
        expect(validateRegistryItemInternalImports(item)).toEqual([
            expect.stringContaining(`imports runtime module "@/types/tree${requested}"`),
        ])

        item.files[0].content = `export type { TreeNode } from '@/types/tree${requested}'\n`
        item.files.pop()
        expect(validateRegistryItemInternalImports(item)).toEqual([
            expect.stringContaining(`references type module "@/types/tree${requested}"`),
        ])
    })

    it.each(['import', 'export'])('requires an executable module for inline type %s bindings', keyword => {
        const item = {
            ...createRegistryItem('dialog', { description: 'Dialog', files: ['components/ui/dialog/index.ts'] }),
            registryDependencies: ['button'],
        }
        item.files[0].content = `${keyword} { type Shape } from '@/components/ui/button/shape.js'`
        const button = createRegistryItem('button', { description: 'Button', files: ['components/ui/button/shape.d.ts'] })
        const items = new Map([[button.name, button]])

        expect(validateRegistryItemInternalImports(item, items)).toEqual([
            expect.stringMatching(/dialog\/index\.ts:1:\d+.*requires runtime module.*button\/shape\.js.*verbatimModuleSyntax/u),
        ])

        button.files.push({ path: 'components/ui/button/shape.js', type: 'registry:ui', content: 'export {}' })
        expect(validateRegistryItemInternalImports(item, items)).toEqual([])
        expect(validateRegistryItemInternalImports({ ...item, registryDependencies: [] }, items)).toEqual(expect.arrayContaining([
            expect.stringContaining('"button" is not declared in registryDependencies'),
        ]))
    })

    it('requires same-component alias imports and resolves types delivered by the locale entry', () => {
        const item = createRegistryItem('dialog', {
            description: 'Dialog component',
            files: [
                'components/ui/dialog/DialogContent.vue',
                'composables/useLocale.ts',
            ],
        })
        item.files[0].content = "import { dialogContentVariants } from '@/components/ui/dialog/dialog-variants'\n"
        item.files[1].content = [
            "import { zhCN } from '@/locales/zh-CN'",
            "import type { Locale } from '@/locales/types'",
        ].join('\n')
        item.registryDependencies = ['locale-zh-cn']
        const locale = createRegistryItem('locale-zh-cn', { description: 'Locale', files: ['locales/zh-CN.ts', 'locales/types.ts'] })

        expect(validateRegistryItemInternalImports(item, new Map([[locale.name, locale]]))).toEqual([
            expect.stringMatching(/DialogContent\.vue:1:\d+.*imports runtime module "@\/components\/ui\/dialog\/dialog-variants"/u),
        ])
    })

    it('ignores utils imports but validates cross-component imports against registryDependencies', () => {
        const item = createRegistryItem('dialog', {
            description: 'Dialog component',
            files: [
                'components/ui/dialog/DialogContent.vue',
            ],
        })
        item.files[0].content = [
            "import { cn } from '@/lib/utils'",
            "import Button from '@/components/ui/button/Button.vue'",
        ].join('\n')

        expect(validateRegistryItemInternalImports(item)).toEqual([
            expect.stringContaining('imports "@/components/ui/button/Button.vue", but "button" is not declared in registryDependencies'),
            expect.stringContaining('imports runtime module "@/components/ui/button/Button.vue"'),
        ])
    })

    it('passes cross-component imports when declared in registryDependencies', () => {
        const item = createRegistryItem('dialog', {
            description: 'Dialog component',
            files: [
                'components/ui/dialog/DialogContent.vue',
            ],
        })
        item.files[0].content = "import Button from '@/components/ui/button/Button.vue'\n"
        item.registryDependencies = ['button']

        const button = createRegistryItem('button', { files: ['components/ui/button/Button.vue'] })
        expect(validateRegistryItemInternalImports(item, new Map([[button.name, button]]))).toEqual([])
    })

    it('reports known direct component aliases left in generated registry files', () => {
        const item = createRegistryItem('popconfirm', {
            description: 'Popconfirm component',
            files: [
                'components/ui/popconfirm/Popconfirm.vue',
            ],
        })
        item.files[0].content = [
            "import { Popover } from '@/components/popover'",
            "import type { ButtonProps } from '@/components/button/types'",
            "import Missing from '@/components/missing-widget'",
        ].join('\n')
        item.registryDependencies = ['button', 'popover']

        const errors = validateRegistryItemInternalImports(item)
        expect(errors).toEqual([
            expect.stringContaining('imports "@/components/popover", but known component aliases'),
            expect.stringContaining('imports "@/components/button/types", but known component aliases'),
            expect.stringContaining('imports runtime module "@/components/missing-widget"'),
        ])
    })

    it('checks type-only cross-component imports against the transitive installation files', () => {
        const item = createRegistryItem('dialog', {
            description: 'Dialog component',
            files: [
                'components/ui/dialog/DialogContent.vue',
            ],
        })
        item.files[0].content = "import type { ButtonVariant } from '../button/types'\n"
        const button = createRegistryItem('button', { description: 'Button', files: ['components/ui/button/types.ts'] })
        const card = {
            ...createRegistryItem('card', { description: 'Card', files: ['components/ui/card/Card.vue'] }),
            registryDependencies: ['button'],
        }
        const items = new Map([[button.name, button], [card.name, card]])
        const expectedError = [expect.stringContaining('references type module "../button/types"')]

        expect(validateRegistryItemInternalImports(item, items)).toEqual(expectedError)
        item.registryDependencies = ['card']
        expect(validateRegistryItemInternalImports(item, items)).toEqual([])
        button.files.length = 0
        expect(validateRegistryItemInternalImports(item, items)).toEqual(expectedError)
    })

    it.each(['@/components/ui/card/badge.svg?url', '../card/badge.svg?url'])('requires %s in the declared installation closure', (asset) => {
        const item = createRegistryItem('dialog', { files: ['components/ui/dialog/Dialog.vue'] })
        const card = createRegistryItem('card', { files: ['components/ui/card/Card.vue'] })
        const button = createRegistryItem('button', { files: ['lib/formatter.ts'] })
        const items = new Map([[card.name, card], [button.name, button]])
        item.registryDependencies = ['card']
        card.registryDependencies = ['button']
        item.files[0].content = `<script setup>
            import Card from '@/components/ui/card/Card.vue'
            import { format } from '@/lib/formatter.js'
            import icon from '${asset}'
        </script>`

        expect(validateRegistryItemDelivery(item, items)).toEqual([
            expect.stringContaining(`imports runtime module "${asset}"`),
        ])

        card.files.push({ path: 'components/ui/card/badge.svg', type: 'registry:ui', content: '<svg />' })
        expect(validateRegistryItemDelivery(item, items)).toEqual([])
        button.files.length = 0
        expect(validateRegistryItemDelivery(item, items)).toEqual([
            expect.stringMatching(/Dialog\.vue:\d+:\d+.*@\/lib\/formatter\.js/u),
        ])
    })

    it.each(['@/components/ui/button/use-button', '../button/use-button'])('requires a direct component dependency for mixed imports from %s', (specifier) => {
        const item = createRegistryItem('dialog', {
            description: 'Dialog component',
            files: [
                'components/ui/dialog/DialogContent.vue',
            ],
        })
        item.files[0].content = `import { type ButtonVariant, useButton } from '${specifier}'\n`
        item.registryDependencies = ['card']
        const card = createRegistryItem('card', { files: ['components/ui/card/Card.vue'] })
        card.registryDependencies = ['button']
        const button = createRegistryItem('button', { files: ['components/ui/button/use-button.ts'] })
        const items = new Map([[card.name, card], [button.name, button]])

        expect(validateRegistryItemInternalImports(item, items)).toEqual([
            expect.stringContaining(`imports "${specifier}", but "button" is not declared in registryDependencies`),
        ])
    })
})

describe('classifyRegistryImport', () => {
    it('classifies cross-component @/components/ui imports as registry-component', () => {
        const result = classifyRegistryImport('@/components/ui/button/Button.vue', 'dialog', false, false)
        expect(result).toEqual({
            specifier: '@/components/ui/button/Button.vue',
            kind: 'registry-component',
            componentName: 'button',
            isTypeOnly: false,
            isDynamic: false,
        })
    })

    it('classifies internal component files as registry-shared', () => {
        const result = classifyRegistryImport('@/components/ui/dialog/DialogContent.vue', 'dialog', false, false)
        expect(result.kind).toBe('registry-shared')
        expect(result.componentName).toBeUndefined()
    })

    it('classifies composables / lib / directives / locales as registry-shared', () => {
        expect(classifyRegistryImport('@/composables/useLocale', 'dialog', false, false).kind).toBe('registry-shared')
        expect(classifyRegistryImport('@/lib/utils', 'dialog', false, false).kind).toBe('registry-shared')
        expect(classifyRegistryImport('@/directives/scroll', 'dialog', false, false).kind).toBe('registry-shared')
        expect(classifyRegistryImport('@/locales/zh-cn', 'dialog', false, false).kind).toBe('registry-shared')
    })

    it('classifies bare specifiers as npm', () => {
        expect(classifyRegistryImport('vue', 'dialog', false, false).kind).toBe('npm')
        expect(classifyRegistryImport('reka-ui', 'dialog', false, false).kind).toBe('npm')
        expect(classifyRegistryImport('@vueuse/core', 'dialog', false, false).kind).toBe('npm')
        expect(classifyRegistryImport('@lucide/vue', 'dialog', false, false).kind).toBe('npm')
    })

    it('classifies CSS / SCSS / Less imports as style-asset', () => {
        expect(classifyRegistryImport('./style.css', 'dialog', false, false).kind).toBe('style-asset')
        expect(classifyRegistryImport('@/components/ui/dialog/theme.scss', 'dialog', false, false).kind).toBe('style-asset')
        expect(classifyRegistryImport('tailwindcss/index.css', 'dialog', false, false).kind).toBe('style-asset')
    })

    it('preserves isTypeOnly and isDynamic flags from the AST extraction', () => {
        const typeOnly = classifyRegistryImport('@/components/ui/button/types', 'dialog', true, false)
        expect(typeOnly.isTypeOnly).toBe(true)
        expect(typeOnly.isDynamic).toBe(false)
        expect(typeOnly.kind).toBe('registry-component')

        const dynamic = classifyRegistryImport('@/components/ui/button/Button.vue', 'dialog', false, true)
        expect(dynamic.isTypeOnly).toBe(false)
        expect(dynamic.isDynamic).toBe(true)
    })

    it('classifies relative cross-component imports (source-tree form)', () => {
        const result = classifyRegistryImport('../button/Button.vue', 'dialog', false, false)
        expect(result.kind).toBe('registry-component')
        expect(result.componentName).toBe('button')
    })

    it('classifies relative composables / lib imports (source-tree form)', () => {
        expect(classifyRegistryImport('../composables/useLocale', 'dialog', false, false).kind).toBe('registry-shared')
        expect(classifyRegistryImport('../lib/utils', 'dialog', false, false).kind).toBe('registry-shared')
        expect(classifyRegistryImport('./types', 'dialog', false, false).kind).toBe('registry-shared')
    })
})

describe('buildDependencyGraph / formatDependencyGraphDot / formatDependencyGraphJson', () => {
    const items = [
        { name: 'alert-dialog', registryDependencies: ['button', 'dialog'] },
        { name: 'button', registryDependencies: [] },
        { name: 'dialog', registryDependencies: ['button'] },
        { name: 'popover', registryDependencies: ['button'] },
    ]

    it('builds nodes for every item and edges for every cross-component dep', () => {
        const graph = buildDependencyGraph(items)
        const nodeNames = graph.nodes.map(n => n.name)
        expect(nodeNames).toEqual(['alert-dialog', 'button', 'dialog', 'popover'])
    })

    it('filters out non-component deps like locale-zh-cn', () => {
        const graph = buildDependencyGraph([
            { name: 'combobox', registryDependencies: ['button', 'locale-zh-cn'] },
            { name: 'button', registryDependencies: [] },
        ])
        expect(graph.edges).toEqual([{ from: 'combobox', to: 'button' }])
    })

    it('filters out unknown dep names (not in node set)', () => {
        const graph = buildDependencyGraph([
            { name: 'a', registryDependencies: ['b', 'missing'] },
            { name: 'b', registryDependencies: [] },
        ])
        expect(graph.edges).toEqual([{ from: 'a', to: 'b' }])
    })

    it('filters out self-edges', () => {
        const graph = buildDependencyGraph([
            { name: 'a', registryDependencies: ['a'] },
        ])
        expect(graph.edges).toEqual([])
    })

    it('deduplicates repeated deps within one item', () => {
        const graph = buildDependencyGraph([
            { name: 'a', registryDependencies: ['b', 'b', 'b'] },
            { name: 'b', registryDependencies: [] },
        ])
        expect(graph.edges).toEqual([{ from: 'a', to: 'b' }])
    })

    it('computes in-degree and out-degree correctly', () => {
        const graph = buildDependencyGraph(items)
        const byName = new Map(graph.nodes.map(n => [n.name, n]))
        // alert-dialog -> button, dialog
        expect(byName.get('alert-dialog')).toEqual({ name: 'alert-dialog', outDegree: 2, inDegree: 0 })
        // button <- alert-dialog, dialog, popover
        expect(byName.get('button')).toEqual({ name: 'button', outDegree: 0, inDegree: 3 })
        // dialog <- alert-dialog, dialog -> button
        expect(byName.get('dialog')).toEqual({ name: 'dialog', outDegree: 1, inDegree: 1 })
        // popover -> button
        expect(byName.get('popover')).toEqual({ name: 'popover', outDegree: 1, inDegree: 0 })
    })

    it('emits DOT in deterministic alphabetical order', () => {
        const dot = formatDependencyGraphDot(items)
        const lines = dot.split('\n')
        expect(lines[0]).toBe('digraph registry {')
        expect(lines[1]).toBe('  rankdir=LR;')
        expect(lines[2]).toBe('  node [shape=box, fontname="Helvetica"];')
        // Nodes come before edges, in alphabetical order
        expect(lines[3]).toBe('  "alert-dialog";')
        // Edges sorted by (from, to)
        const edgeLines = lines.filter(l => l.includes('->'))
        expect(edgeLines).toEqual([
            '  "alert-dialog" -> "button";',
            '  "alert-dialog" -> "dialog";',
            '  "dialog" -> "button";',
            '  "popover" -> "button";',
        ])
        expect(lines[lines.length - 1]).toBe('}')
    })

    it('emits JSON in stable shape', () => {
        const json = formatDependencyGraphJson(items)
        expect(json).toEqual({
            nodes: [
                { name: 'alert-dialog', outDegree: 2, inDegree: 0 },
                { name: 'button', outDegree: 0, inDegree: 3 },
                { name: 'dialog', outDegree: 1, inDegree: 1 },
                { name: 'popover', outDegree: 1, inDegree: 0 },
            ],
            edges: [
                { from: 'alert-dialog', to: 'button' },
                { from: 'alert-dialog', to: 'dialog' },
                { from: 'dialog', to: 'button' },
                { from: 'popover', to: 'button' },
            ],
        })
    })

    it('handles empty input', () => {
        const graph = buildDependencyGraph([])
        expect(graph).toEqual({ nodes: [], edges: [] })
        expect(formatDependencyGraphDot([])).toBe('digraph registry {\n  rankdir=LR;\n  node [shape=box, fontname="Helvetica"];\n}')
    })

    it('preserves cycles in DOT output', () => {
        const cycle = [
            { name: 'a', registryDependencies: ['b'] },
            { name: 'b', registryDependencies: ['a'] },
        ]
        const dot = formatDependencyGraphDot(cycle)
        const edgeLines = dot.split('\n').filter(l => l.includes('->'))
        expect(edgeLines).toContain('  "a" -> "b";')
        expect(edgeLines).toContain('  "b" -> "a";')
    })
})

function createIndex(
    items: RegistryIndexItem[],
    overrides: {
        schemaVersion?: number
        registryVersion?: string
    } = {}
) {
    return {
        name: 'brutx-vue',
        schemaVersion: overrides.schemaVersion ?? 1,
        registryVersion: overrides.registryVersion ?? '0.1.0',
        items,
    }
}

function createManifest(overrides: Partial<RegistryBuildManifestSnapshot>): RegistryBuildManifestSnapshot {
    const items = overrides.items ?? {}

    return {
        $schema: REGISTRY_MANIFEST_SCHEMA_URL,
        name: 'brutx-vue',
        schemaVersion: 1,
        registryVersion: '0.1.0',
        buildTimestamp: null,
        gitCommit: null,
        itemCount: Object.keys(items).length,
        items,
        ...overrides,
    }
}

function createIndexItem(
    name: string,
    overrides: {
        integrity: string
        fileCount: number
        dependencies?: string[]
        registryDependencies?: string[]
        category?: RegistryIndexItem['category']
        examples?: string[]
        status?: RegistryIndexItem['status']
        replacement?: string
    }
): RegistryIndexItem {
    return {
        name,
        type: 'registry:component',
        title: name,
        description: `${name} component`,
        category: overrides.category,
        examples: overrides.examples,
        dependencies: overrides.dependencies ?? [],
        registryDependencies: overrides.registryDependencies ?? [],
        files: Array.from({ length: overrides.fileCount }, (_, index) => ({
            path: `components/ui/${name}/${index}.vue`,
            type: 'registry:component',
        })),
        tailwind: {},
        cssVars: {},
        integrity: overrides.integrity,
        status: overrides.status,
        replacement: overrides.replacement,
    }
}

function createRegistryItem(
    name: string,
    overrides: {
        title?: string
        description: string
        dependencies?: string[]
        category?: RegistryIndexItem['category']
        examples?: string[]
        status?: RegistryIndexItem['status']
        replacement?: string
        files: string[]
    }
) {
    return {
        name,
        type: 'registry:ui' as const,
        title: overrides.title ?? name,
        description: overrides.description,
        category: overrides.category,
        examples: overrides.examples,
        dependencies: overrides.dependencies ?? [],
        registryDependencies: [],
        files: overrides.files.map(file => ({
            path: file,
            content: `${file} content`,
            type: 'registry:ui' as const,
        })),
        tailwind: {},
        cssVars: {},
        integrity: 'sha256-test',
        status: overrides.status,
        replacement: overrides.replacement,
    }
}

describe('validateDocsDemoCoverage', () => {
    it('passes when all components have corresponding demo files', () => {
        const errors = validateDocsDemoCoverage({
            componentNames: ['button', 'message-box', 'card-3d'],
            demoFiles: new Set(['ButtonDemo.vue', 'MessageBoxDemo.vue', 'Card3DDemo.vue']),
        })
        expect(errors).toEqual([])
    })

    it('flags missing demo components when expected .vue file is absent', () => {
        const errors = validateDocsDemoCoverage({
            componentNames: ['button', 'message-box'],
            demoFiles: new Set(['ButtonDemo.vue']),
        })
        expect(errors).toEqual([
            '[demo] Missing demo component for "message-box" (expected "MessageBoxDemo.vue")',
        ])
    })

    it('honors aliases and exemptions', () => {
        const errors = validateDocsDemoCoverage({
            componentNames: ['kanban', 'input-adornment'],
            demoFiles: new Set(['KanbanBoardDemo.vue']),
            aliases: {
                kanban: 'kanban-board',
            },
            exemptions: new Set(['input-adornment']),
        })
        expect(errors).toEqual([])
    })
})
