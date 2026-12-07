import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
    parseModuleExports,
    validateApiContractSourceExports,
    type ApiContract,
    type PublicExport,
} from './api-contract.js'

const fixtureRoots: string[] = []

function createFixture(files: Record<string, string>): string {
    const root = mkdtempSync(path.join(os.tmpdir(), 'brutx-api-contract-'))
    fixtureRoots.push(root)
    for (const [relativePath, content] of Object.entries(files)) {
        const target = path.join(root, relativePath)
        mkdirSync(path.dirname(target), { recursive: true })
        writeFileSync(target, content, 'utf8')
    }
    return root
}

function fixtureContract(exports: readonly PublicExport[]): ApiContract {
    return {
        modules: [
            { id: 'fixture', source: 'src', owner: 'fixture', layer: 'runtime/helper', public: true },
        ],
        entries: [
            { id: 'root', subpath: '.', kind: 'root', moduleIds: ['fixture'], exports },
        ],
        registry: [],
    }
}

afterEach(() => {
    for (const root of fixtureRoots.splice(0)) rmSync(root, { recursive: true, force: true })
})

describe('API contract symbol parser', () => {
    it('parses named, aliased, type-only and star exports without resolving files', () => {
        const result = parseModuleExports(`
            const value = 1
            interface Options {}
            export { value as publicValue }
            export type { Options }
            export * from './nested'
        `, 'module.ts')

        expect(result).toEqual(expect.arrayContaining([
            { sourceName: 'value', publicName: 'publicValue', kind: 'value', moduleSpecifier: undefined },
            { sourceName: 'Options', publicName: 'Options', kind: 'type', moduleSpecifier: undefined },
            { sourceName: '*', publicName: '*', kind: 'value', moduleSpecifier: './nested', isStar: true },
        ]))
    })

    it('records the SFC default and normal script exports separately', () => {
        const result = parseModuleExports(`
            <script lang="ts">
            export interface WidgetOptions {}
            export const widgetVersion = 1
            </script>
            <script setup lang="ts">
            const internalState = 1
            </script>
        `, 'Widget.vue')

        expect(result).toEqual(expect.arrayContaining([
            { sourceName: 'default', publicName: 'default', kind: 'value' },
            { sourceName: 'WidgetOptions', publicName: 'WidgetOptions', kind: 'type', moduleSpecifier: undefined },
            { sourceName: 'widgetVersion', publicName: 'widgetVersion', kind: 'value', moduleSpecifier: undefined },
        ]))
        expect(result.map((item) => item.publicName)).not.toContain('internalState')
    })

    it('validates recursive re-exports and ignores script setup local props', () => {
        const root = createFixture({
            'src/index.ts': `
                export { value as publicValue } from './barrel'
                export type { Options } from './barrel'
                export { default as Widget } from './Widget.vue'
                export type { WidgetPublic } from './Widget.vue'
            `,
            'src/barrel.ts': `export * from './public'`,
            'src/public.ts': `export const value = 1\nexport interface Options {}`,
            'src/Widget.vue': `
                <script setup lang="ts">
                interface LocalProps { hidden: boolean }
                </script>
                <script lang="ts">
                export interface WidgetPublic { visible: boolean }
                </script>
                <template><div /></template>
            `,
        })

        const issues = validateApiContractSourceExports(fixtureContract([
            { source: './barrel', sourceName: 'value', publicName: 'publicValue', kind: 'value' },
            { source: './barrel', sourceName: 'Options', publicName: 'Options', kind: 'type' },
            { source: './Widget.vue', sourceName: 'default', publicName: 'Widget', kind: 'value' },
            { source: './Widget.vue', sourceName: 'WidgetPublic', publicName: 'WidgetPublic', kind: 'type' },
        ]), { packageRoot: root })

        expect(issues).toEqual([])

        const localPropsIssues = validateApiContractSourceExports(fixtureContract([
            { source: './Widget.vue', sourceName: 'LocalProps', publicName: 'LocalProps', kind: 'type' },
        ]), { packageRoot: root })
        expect(localPropsIssues).toEqual(expect.arrayContaining([
            expect.objectContaining({ code: 'PUBLIC_EXPORT_NOT_FOUND', sourceName: 'LocalProps' }),
        ]))
    })

    it('按任意检查顺序解析循环重导出的两个入口', () => {
        const packageRoot = createFixture({
            'src/left.mjs': `export * from './right.mjs'\nexport const left = 1`,
            'src/right.mjs': `export * from './left.mjs'\nexport const right = 2`,
        })
        const exports = [
            { source: './left.mjs', sourceName: 'right', publicName: 'right', kind: 'value' },
            { source: './right.mjs', sourceName: 'left', publicName: 'left', kind: 'value' },
        ] satisfies PublicExport[]

        expect(validateApiContractSourceExports(fixtureContract(exports), { packageRoot })).toEqual([])
        expect(validateApiContractSourceExports(fixtureContract([...exports].reverse()), { packageRoot })).toEqual([])
    })

    it('展开外部声明的循环星号重导出与跨包别名', () => {
        const packageRoot = createFixture({
            'src/public.ts': `export type { Item } from 'fixture-declarations'`,
            'node_modules/fixture-declarations/package.json': JSON.stringify({ types: './index.d.ts' }),
            'node_modules/fixture-declarations/index.d.ts': `export * from './item.js'\nexport interface Options {}`,
            'node_modules/fixture-declarations/item.d.ts': `
                export * from './index.js'
                export type { Original as Item } from 'fixture-item'
                export default function internal(): void
            `,
            'node_modules/fixture-declarations/node_modules/fixture-item/package.json': JSON.stringify({ types: './index.d.ts' }),
            'node_modules/fixture-declarations/node_modules/fixture-item/index.d.ts': 'export interface Original {}',
        })
        const exports = [
            { source: './public', sourceName: 'Item', publicName: 'LocalItem', kind: 'type' },
            { source: 'fixture-declarations', sourceName: 'Item', publicName: 'Item', kind: 'type' },
            { source: 'fixture-declarations', sourceName: 'Options', publicName: 'Options', kind: 'type' },
            { source: 'fixture-declarations', sourceName: 'default', publicName: 'internal', kind: 'value' },
        ] satisfies PublicExport[]

        const issues = validateApiContractSourceExports(fixtureContract(exports), { packageRoot })
        expect(issues.map(({ code, sourceName }) => [code, sourceName])).toEqual([
            ['PUBLIC_EXPORT_NOT_FOUND', 'default'],
        ])
    })

    it('按包 exports 的类型条件解析声明子路径', () => {
        const packageRoot = createFixture({
            'node_modules/fixture-subpath/package.json': JSON.stringify({
                types: './index.d.ts',
                exports: {
                    '.': { types: './index.d.ts', default: './index.cjs' },
                    './child': { types: './child.d.cts', default: './dist/child.cjs' },
                    './package.json': './package.json',
                },
            }),
            'node_modules/fixture-subpath/index.d.ts': 'export interface RootOnly {}',
            'node_modules/fixture-subpath/index.cjs': '',
            'node_modules/fixture-subpath/child.d.cts': `export * from './nested.cjs'`,
            'node_modules/fixture-subpath/nested.d.cts': 'export interface ChildOnly {}',
            'node_modules/fixture-subpath/dist/child.cjs': '',
        })
        const exports = [
            { source: 'fixture-subpath', sourceName: 'RootOnly', publicName: 'RootOnly', kind: 'type' },
            { source: 'fixture-subpath/child', sourceName: 'ChildOnly', publicName: 'ChildOnly', kind: 'type' },
            { source: 'fixture-subpath/child', sourceName: 'RootOnly', publicName: 'RootOnly', kind: 'type' },
        ] satisfies PublicExport[]

        const issues = validateApiContractSourceExports(fixtureContract(exports), { packageRoot })
        expect(issues.map(({ code, sourceName }) => [code, sourceName])).toEqual([
            ['PUBLIC_EXPORT_NOT_FOUND', 'RootOnly'],
        ])
    })

    it('核对手写语言入口的全部导出名称和种类', () => {
        const packageRoot = createFixture({
            'src/locales/index.ts': `
                export { defaultLocale as en } from './languages'
                export type { LocaleShape as Locale } from './languages'
                export type { LocaleClass as TypeOnlyLocale } from './languages'
                export { UnexpectedLocale } from './languages'
                export * as unexpectedNamespace from './languages'
                export function unexpectedHelper() {}
                export const { message: unexpectedMessage } = { message: "hello" }
            `,
            'src/locales/languages.ts': `
                export const defaultLocale = {}
                export const ja = {}
                export interface LocaleShape {}
                export interface UnexpectedLocale {}
                export class LocaleClass {}
            `,
        })
        const exports = [
            { source: './languages', sourceName: 'defaultLocale', publicName: 'en', kind: 'value' },
            { source: './languages', sourceName: 'LocaleShape', publicName: 'Locale', kind: 'type' },
            { source: './languages', sourceName: 'ja', publicName: 'ja', kind: 'value' },
            { source: './languages', sourceName: 'LocaleShape', publicName: 'JapaneseLocale', kind: 'type' },
            { source: './languages', sourceName: 'LocaleClass', publicName: 'TypeOnlyLocale', kind: 'value' },
        ] satisfies PublicExport[]
        const contract = fixtureContract(exports)
        const locales = { ...contract.entries[0], id: 'locales', subpath: './locales', kind: 'locales' } as const

        const issues = validateApiContractSourceExports({ ...contract, entries: [locales] }, { packageRoot })
        expect(issues.map(({ code, publicName, kind }) => [code, publicName, kind])).toEqual([
            ['ENTRY_EXPORT_MISSING', 'ja', 'value'],
            ['ENTRY_EXPORT_MISSING', 'JapaneseLocale', 'type'],
            ['ENTRY_EXPORT_KIND_MISMATCH', 'TypeOnlyLocale', 'value'],
            ['ENTRY_EXPORT_UNDECLARED', 'UnexpectedLocale', 'type'],
            ['ENTRY_EXPORT_UNDECLARED', 'unexpectedNamespace', 'value'],
            ['ENTRY_EXPORT_UNDECLARED', 'unexpectedHelper', 'value'],
            ['ENTRY_EXPORT_UNDECLARED', 'unexpectedMessage', 'value'],
        ])
    })

    it('reports a wrong-case source through the resolver', () => {
        const root = createFixture({
            'src/index.ts': `export { value as publicValue } from './public'`,
            'src/Public.ts': `export const value = 1`,
        })

        const issues = validateApiContractSourceExports(fixtureContract([
            { source: './public', sourceName: 'value', publicName: 'publicValue', kind: 'value' },
        ]), { packageRoot: root })

        expect(issues).toEqual(expect.arrayContaining([
            expect.objectContaining({ code: 'ENTRY_SOURCE_UNRESOLVED' }),
        ]))
    })

    it('reports a deleted named export and unresolved recursive re-export', () => {
        const missingExportRoot = createFixture({
            'src/index.ts': `export { value as publicValue } from './public'`,
            'src/public.ts': `export const other = 1`,
        })
        const missingExportIssues = validateApiContractSourceExports(fixtureContract([
            { source: './public', sourceName: 'value', publicName: 'publicValue', kind: 'value' },
        ]), { packageRoot: missingExportRoot })
        expect(missingExportIssues).toEqual(expect.arrayContaining([
            expect.objectContaining({ code: 'PUBLIC_EXPORT_NOT_FOUND', sourceName: 'value' }),
        ]))

        const reexportRoot = createFixture({
            'src/index.ts': `export { value as publicValue } from './barrel'`,
            'src/barrel.ts': `export { value } from './missing'`,
        })
        const reexportIssues = validateApiContractSourceExports(fixtureContract([
            { source: './barrel', sourceName: 'value', publicName: 'publicValue', kind: 'value' },
        ]), { packageRoot: reexportRoot })
        expect(reexportIssues).toEqual(expect.arrayContaining([
            expect.objectContaining({ code: 'PUBLIC_EXPORT_REEXPORT_UNRESOLVED' }),
        ]))

        const handEditedRoot = createFixture({
            'src/index.ts': `export { leaked } from './public'`,
            'src/public.ts': `const privateValue = 1\nexport { leaked }`,
        })
        const handEditedIssues = validateApiContractSourceExports(fixtureContract([
            { source: './public', sourceName: 'leaked', publicName: 'leaked', kind: 'value' },
        ]), { packageRoot: handEditedRoot })
        expect(handEditedIssues).toEqual(expect.arrayContaining([
            expect.objectContaining({ code: 'PUBLIC_EXPORT_NOT_FOUND', sourceName: 'leaked' }),
        ]))
    })
})
