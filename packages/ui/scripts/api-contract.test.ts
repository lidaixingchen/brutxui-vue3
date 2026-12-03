import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
    assertApiExportsManifestShape,
    buildApiExportsManifest,
    buildPublicEntryContent,
} from 'brutx-shared-vue/api-contract'
import { collectExportsOutput } from './generate-exports.js'
import { API_CONTRACT, API_CONTRACT_COUNTS, getApiEntry, projectComponentExports } from '../api-contract.js'
import { collectApiContractOutputs } from './generate-api-contract.js'
import { syncGeneratedOutputs } from './generate.js'

const INTERNAL_SELECTION_HELPERS = [
    'useClearableSelection',
    'useSelectableTrigger',
    'useSelectionDisplayText',
    'useTransferPanelSelection',
] as const

describe('UI API contract', () => {
    it('keeps the explicit entry inventory and symbol counts stable', () => {
        expect(API_CONTRACT_COUNTS).toEqual({
            components: 92,
            composables: 30,
            rootExports: 678,
            composableExports: 109,
            localeExports: 62,
        })
        expect(API_CONTRACT.entries.filter((entry) => entry.kind === 'component')).toHaveLength(92)
        expect(API_CONTRACT.entries.filter((entry) => entry.kind === 'composable')).toHaveLength(30)
        expect(API_CONTRACT.entries).toHaveLength(127)
        expect(API_CONTRACT.entries.filter((entry) => entry.kind === 'style').map((entry) => entry.subpath)).toEqual([
            './style.css',
            './preflight.css',
        ])
    })

    it('保留语言子入口的组件语言类型和公开运行时导出', () => {
        const locales = getApiEntry('locales')
        expect(locales.exports).toHaveLength(API_CONTRACT_COUNTS.localeExports)
        const rootNames = new Set(getApiEntry('root').exports.map(item => item.publicName))
        for (const name of ['SelectLocale', 'BacktopLocale', 'ImageLocale']) {
            expect(locales.exports).toContainEqual({ source: './types', sourceName: name, publicName: name, kind: 'type' })
            expect(rootNames.has(name)).toBe(false)
        }
        expect(locales.exports.filter(item => item.kind === 'value').map(item => item.publicName))
            .toEqual(['zhCN', 'en', 'mergeLocale'])
        expect(collectApiContractOutputs().some(output => output.relativePath === 'src/locales/index.ts')).toBe(false)
    })

    it('keeps selection helpers internal while retaining public business entry points', () => {
        const publicNames = API_CONTRACT.entries.flatMap((entry) => entry.exports.map((item) => item.publicName))
        for (const helper of INTERNAL_SELECTION_HELPERS) {
            expect(publicNames).not.toContain(helper)
            expect(API_CONTRACT.modules.find((module) => module.id === `composable:${helper}`)).toMatchObject({
                public: false,
                owner: 'component:selection',
                layer: 'runtime/helper',
            })
        }

        expect(publicNames).toEqual(expect.arrayContaining([
            'useClearable',
            'ComboboxOption',
            'CascaderOption',
            'TreeNode',
            'TransferDataItem',
        ]))
    })

    it('projects the loading component and directive as one named-only entry', () => {
        const loading = projectComponentExports('loading')
        expect(loading.exports.map((item) => item.publicName)).toEqual(['Loading', 'vLoading'])
        expect(getApiEntry('component:loading').moduleIds).toEqual(['component:loading', 'directive:loading'])

        const content = buildPublicEntryContent(loading.exports)
        expect(content).toContain("export { default as Loading } from './Loading.vue'")
        expect(content).toContain("export { vLoading } from '../../directives/loading'")
        expect(content).not.toContain('export *')
    })

    it('rejects duplicate projected names and does not discover extra files', () => {
        expect(() => buildPublicEntryContent([
            { source: './a', sourceName: 'value', publicName: 'Thing', kind: 'value' },
            { source: './b', sourceName: 'value', publicName: 'Thing', kind: 'value' },
        ])).toThrow(/Duplicate public export/)

        const outputs = collectApiContractOutputs()
        const outputPaths = outputs.map((output) => output.relativePath)
        expect(outputPaths).toContain('src/index.ts')
        expect(outputPaths).toContain('src/composables/index.ts')
        expect(outputPaths).not.toContain('src/entries/useClearableSelection.ts')
        expect(outputPaths).not.toContain('src/entries/useSelectableTrigger.ts')
        expect(outputs.find((output) => output.relativePath === 'src/index.ts')?.allowMissing).toBeFalsy()
        expect(outputs.find((output) => output.relativePath === 'src/composables/index.ts')?.allowMissing).toBeFalsy()
    })

    it('reports retired entries in check mode and removes them in write mode', () => {
        const packageRoot = mkdtempSync(path.join(tmpdir(), 'brutx-api-entries-'))
        const log = vi.spyOn(console, 'log').mockImplementation(() => {})
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
            const entriesDir = path.join(packageRoot, 'src', 'entries')
            mkdirSync(entriesDir, { recursive: true })
            mkdirSync(path.join(entriesDir, 'nested.ts'))
            const retiredEntry = buildPublicEntryContent([
                { source: '../composables/useDialogEnhanced', sourceName: 'useDialogEnhanced', publicName: 'useDialogEnhanced', kind: 'value' },
            ])
            const activeEntry = buildPublicEntryContent(getApiEntry('composable:useDialogGeometry').exports)
            const outputs = [{ relativePath: 'src/entries/useDialogGeometry.ts', content: activeEntry }]
            const retiredPath = path.join(entriesDir, 'useDialogEnhanced.ts')
            const preservedFiles = [
                ['useDialogGeometry.ts', activeEntry],
                ['handwritten.ts', 'export {}\n'],
                ['example.txt', retiredEntry],
                ['nested.ts/index.ts', retiredEntry],
            ] as const
            writeFileSync(retiredPath, retiredEntry)
            for (const [name, content] of preservedFiles) writeFileSync(path.join(entriesDir, name), content)

            expect(() => syncGeneratedOutputs(packageRoot, outputs, { check: true, verbose: false })).toThrow('UI 生成检查失败')
            expect(error).toHaveBeenCalledWith('  - src/entries/useDialogEnhanced.ts (stale)')
            expect(readFileSync(retiredPath, 'utf8')).toBe(retiredEntry)

            syncGeneratedOutputs(packageRoot, outputs, { check: false, verbose: false })
            expect(existsSync(retiredPath)).toBe(false)
            for (const [name, content] of preservedFiles) {
                expect(readFileSync(path.join(entriesDir, name), 'utf8')).toBe(content)
            }

            log.mockClear()
            syncGeneratedOutputs(packageRoot, outputs, { check: false, verbose: false })
            expect(log).not.toHaveBeenCalled()
        } finally {
            log.mockRestore()
            error.mockRestore()
            rmSync(packageRoot, { recursive: true })
        }
    })

    it('derives package exports and rejects a conflicting subpath in the manifest', () => {
        const manifest = buildApiExportsManifest(API_CONTRACT)
        const packageJson = JSON.parse(collectExportsOutput(manifest).content) as {
            exports: Record<string, unknown>
        }
        expect(Object.keys(packageJson.exports)).toEqual(manifest.entries.map((entry) => entry.subpath))
        expect(packageJson.exports['./composables']).toEqual({
            types: './dist/composables.d.ts',
            import: './dist/composables.js',
        })
        expect(packageJson.exports['./useToast']).toEqual({
            types: './dist/entries/useToast.d.ts',
            import: './dist/composables/useToast.js',
        })
        expect(packageJson.exports['./style.css']).toBe('./dist/styles.css')
        expect(packageJson.exports['./preflight.css']).toBe('./dist/preflight.css')
        expect(packageJson.exports['./useClearableSelection']).toBeUndefined()
        expect(packageJson.exports['./useDialogEnhanced']).toBeUndefined()

        const duplicate = {
            ...manifest,
            entries: [...manifest.entries, { ...manifest.entries[0], id: 'duplicate-entry' }],
        }
        expect(() => assertApiExportsManifestShape(duplicate)).toThrow(/Duplicate API (exports manifest|contract) subpath/)
    })
})
