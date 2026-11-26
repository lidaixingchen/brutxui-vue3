import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import type { ApiContract } from 'brutx-shared-vue/api-contract'
import { COMPONENT_METADATA } from 'brutx-shared-vue'
import { checkComponentDocCoverage } from '../../../../scripts/docs/component-doc-coverage.js'
import { API_CONTRACT } from '../../api-contract.js'
import { collectApiCatalog, serializeApiCatalog } from './catalog.js'

const ROOT = path.resolve(__dirname, '../../../..')

function createTemporaryRoot(): string {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-component-doc-coverage-'))
}

function changeButton(change: (entry: ApiContract['entries'][number]) => ApiContract['entries'][number]): ApiContract {
    return { ...API_CONTRACT, entries: API_CONTRACT.entries.map(entry => entry.id === 'component:button' ? change(entry) : entry) }
}

describe('公开组件文档清单', () => {
    it('全部中英文组件页均能解析到契约，索引页不参与迁移', () => {
        const catalog = collectApiCatalog(ROOT, API_CONTRACT)
        const pages = catalog.groups.flatMap(group => group.pages)
        const expected = ['components', 'en/components'].flatMap(directory => fs.readdirSync(`${ROOT}/apps/docs/${directory}`).filter(file => file.endsWith('.md') && file !== 'index.md').map(file => `apps/docs/${directory}/${file}`))
        expect(pages.map(page => page.file).sort()).toEqual(expected.sort())
        expect(catalog.diagnostics.filter(item => item.ruleId.startsWith('API_PAGE_'))).toEqual([])
    })

    it('复用元信息中的页面别名和组件分类', () => {
        const catalog = collectApiCatalog(ROOT, API_CONTRACT)
        expect(catalog.groups.find(group => group.id === 'component:kanban')?.slug).toBe('kanban-board')
        for (const group of catalog.groups.filter(item => item.scope === 'block')) {
            expect(group.pages).toEqual([])
            expect(COMPONENT_METADATA[group.id.replace('component:', '')].kind).toBe('block')
        }
    })

    it('规范覆盖检查包含组件与区块并要求真实双语页面精确匹配', () => {
        const blockName = Object.keys(COMPONENT_METADATA).find(name => COMPONENT_METADATA[name].kind === 'block' && COMPONENT_METADATA[name].docsHidden !== true)
        expect(blockName).toBeDefined()
        const canonical = checkComponentDocCoverage(ROOT)
        const blockPages = canonical.pages.filter(page => page.componentName === blockName)
        expect(blockPages.map(page => page.file)).toEqual([
            `apps/docs/blocks/${COMPONENT_METADATA[blockName!].docsSlug ?? blockName}.md`,
            `apps/docs/en/blocks/${COMPONENT_METADATA[blockName!].docsSlug ?? blockName}.md`,
        ])
        expect(blockPages.every(page => page.exists)).toBe(true)
        expect(canonical.diagnostics).toEqual([])

        const root = createTemporaryRoot()
        const zhDirectory = path.join(root, 'apps/docs/components')
        const enDirectory = path.join(root, 'apps/docs/en/components')
        fs.mkdirSync(zhDirectory, { recursive: true })
        fs.mkdirSync(enDirectory, { recursive: true })

        try {
            const missingPages = checkComponentDocCoverage(root, ['button'])
            expect(missingPages.diagnostics.map(item => item.file)).toEqual([
                'apps/docs/components/button.md',
                'apps/docs/en/components/button.md',
            ])
            expect(checkComponentDocCoverage(root, ['unregistered-component']).unresolvedComponentNames).toEqual(['unregistered-component'])

            fs.writeFileSync(path.join(zhDirectory, 'Button.md'), '')
            fs.writeFileSync(path.join(enDirectory, 'button.md'), '')
            const mismatchedCase = checkComponentDocCoverage(root, ['button'])
            expect(mismatchedCase.pages.map(page => page.exists)).toEqual([false, true])
            expect(mismatchedCase.diagnostics.map(item => item.file)).toEqual(['apps/docs/components/button.md'])
        } finally {
            fs.rmSync(root, { recursive: true, force: true })
        }
    })

    it('公开组件页的大小写错误继续报缺页且保留未映射页诊断', () => {
        const root = createTemporaryRoot()
        const zhDirectory = path.join(root, 'apps/docs/components')
        const enDirectory = path.join(root, 'apps/docs/en/components')
        const componentDirectory = path.join(root, 'packages/ui/src/components/button')
        fs.mkdirSync(zhDirectory, { recursive: true })
        fs.mkdirSync(enDirectory, { recursive: true })
        fs.mkdirSync(componentDirectory, { recursive: true })
        fs.writeFileSync(path.join(zhDirectory, 'Button.md'), '')
        fs.writeFileSync(path.join(enDirectory, 'button.md'), '')
        fs.writeFileSync(path.join(componentDirectory, 'Button.vue'), '')

        try {
            const buttonEntry = API_CONTRACT.entries.find(entry => entry.id === 'component:button')!
            const contract = { ...API_CONTRACT, entries: [buttonEntry] }
            const catalog = collectApiCatalog(root, contract)
            const button = catalog.groups.find(group => group.id === 'component:button')!

            expect(button.pages.map(page => page.exists)).toEqual([false, true])
            expect(catalog.diagnostics).toContainEqual(expect.objectContaining({
                ruleId: 'API_PAGE_MISSING',
                file: 'apps/docs/components/button.md',
            }))
            expect(catalog.diagnostics).toContainEqual(expect.objectContaining({
                ruleId: 'API_PAGE_UNMAPPED',
                file: 'apps/docs/components/Button.md',
            }))
        } finally {
            fs.rmSync(root, { recursive: true, force: true })
        }
    })

    it('文档主成员独立于按名称排列的公开导出', () => {
        const dialog = collectApiCatalog(ROOT, API_CONTRACT).groups.find(group => group.id === 'component:dialog')!
        expect(dialog.primaryMemberId).toBe('component:dialog/DialogContent')
        expect(dialog.members[0].name).toBe('DialogContent')
        expect(dialog.members.some(member => member.name === 'DialogRoot')).toBe(false)
    })

    it('保留公开别名的实际来源，不收录仅存在于目录的组件', () => {
        const contract = changeButton(entry => ({ ...entry, exports: entry.exports.map(item => item.publicName === 'Button' ? { ...item, publicName: 'ActionButton' } : item) }))
        const catalog = collectApiCatalog(ROOT, contract)
        const group = catalog.groups.find(item => item.id === 'component:button')!
        expect(group.members.map(member => member.name)).toEqual(['ActionButton'])
        expect(group.members[0].source).toBe('packages/ui/src/components/button/Button.vue')
        expect(catalog.diagnostics.some(item => item.ruleId === 'API_PRIMARY_MEMBER_MISSING' && item.groupId === group.id)).toBe(true)
    })

    it.each(['SelectTestFixture.vue', 'OverlayLayerTestFixture.vue'])('公开测试夹具 %s 产生来源诊断并保留在清单中', (fixtureFile) => {
        const contract = changeButton(entry => ({ ...entry, exports: [...entry.exports, { source: `../../test/fixtures/${fixtureFile}`, sourceName: 'default', publicName: 'PublicFixture', kind: 'value' }] }))
        const catalog = collectApiCatalog(ROOT, contract)
        const fixture = catalog.groups.find(group => group.id === 'component:button')!.members.find(member => member.name === 'PublicFixture')
        expect(fixture?.classification).toBe('test-fixture')
        expect(catalog.diagnostics).toContainEqual(expect.objectContaining({ ruleId: 'API_PUBLIC_TEST_FIXTURE', member: 'PublicFixture', file: `packages/ui/src/test/fixtures/${fixtureFile}` }))
    })

    it('缺失公开成员源码时报告准确来源', () => {
        const contract = changeButton(entry => ({ ...entry, exports: [...entry.exports, { source: './Absent.vue', sourceName: 'default', publicName: 'Absent', kind: 'value' }] }))
        expect(collectApiCatalog(ROOT, contract).diagnostics).toContainEqual(expect.objectContaining({ ruleId: 'API_SOURCE_MISSING', file: 'packages/ui/src/components/button/Absent.vue' }))
    })

    it('迁移验收记录按双语页面投影到生成目录', () => {
        const group = collectApiCatalog(ROOT, API_CONTRACT).groups.find(item => item.id === 'component:button')!
        expect(group.pages.every(page => page.presentation === 'component-api' && page.migration === 'complete' && page.pending.length === 0)).toBe(true)
    })

    it('函数式消息页与组件 API 分开分类，且不伪造容器成员', () => {
        const catalog = collectApiCatalog(ROOT, API_CONTRACT)
        const group = catalog.groups.find(item => item.id === 'component:message')!
        expect(group.scope).toBe('functional-page')
        expect(group.functionalApi).toEqual({
            groupId: 'composable:useMessage',
            entry: 'useMessage',
            members: ['info', 'success', 'warning', 'error', 'show'],
        })
        expect(group.members.map(member => member.name)).toEqual(['MessageContainer'])
        expect(group.pages.every(page => page.presentation === 'functional-api' && page.migration === 'complete')).toBe(true)
        expect(catalog.diagnostics.filter(item => item.groupId === group.id)).toEqual([])
    })

    it('同一输入重复生成具有相同内容', () => {
        expect(serializeApiCatalog(collectApiCatalog(ROOT, API_CONTRACT))).toBe(serializeApiCatalog(collectApiCatalog(ROOT, API_CONTRACT)))
    })
})
