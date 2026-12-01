import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, resolveComponent } from 'vue'
import { createMarkdownRenderer, disposeMdItInstance } from '../../../apps/docs/node_modules/vitepress/dist/node/index.js'
import { createApiPagePlugin, createApiPageSearchOptions, getApiPageInvocations, parseApiPageMarkdown } from '../../../apps/docs/.vitepress/api-page'
import { splitApiSearchSections } from '../../../apps/docs/.vitepress/api-search-sections'
import type { ApiGroup } from '../../../apps/docs/.vitepress/api-types'
import { installApiSearchExcerpts } from '../../../apps/docs/.vitepress/theme/lib/api-search-excerpts'

interface ApiPageTestEnvironment extends Record<string, unknown> {
    path: string
    relativePath: string
    cleanUrls: boolean
    frontmatter?: Record<string, unknown>
    sfcBlocks?: {
        scripts: Array<{ content: string; contentStripped: string; tagOpen: string; tagClose: string }>
        scriptSetup: { content: string; contentStripped: string; tagOpen: string; tagClose: string } | null
    }
}

const catalog = {
    groups: [
        {
            id: 'component:button',
            slug: 'button',
            scope: 'component-page',
            members: [
                { id: 'component:button/Button', name: 'Button' },
                { id: 'component:button/ButtonGroup', name: 'ButtonGroup' },
            ],
        },
        {
            id: 'component:message',
            slug: 'message',
            scope: 'functional-page',
            functionalApi: { groupId: 'composable:useMessage', entry: 'useMessage', members: ['info', 'success', 'warning', 'error', 'show'] },
            members: [{ id: 'component:message/MessageContainer', name: 'MessageContainer' }],
        },
    ],
}

let temporaryRoot = ''
let docsRoot = ''
let generatedDir = ''
let catalogPath = ''
let pluginOptions: { catalogPath: string; generatedDir: string; docsRoot: string }

describe('VitePress 组件 API 页面编译与搜索', () => {
    beforeEach(async () => {
        temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-api-page-'))
        docsRoot = path.join(temporaryRoot, 'apps', 'docs')
        generatedDir = path.join(docsRoot, '.vitepress', 'api-generated')
        catalogPath = path.join(generatedDir, 'catalog.json')
        fs.mkdirSync(path.join(docsRoot, 'components'), { recursive: true })
        fs.mkdirSync(path.join(docsRoot, 'en', 'components'), { recursive: true })
        fs.mkdirSync(generatedDir, { recursive: true })
        fs.writeFileSync(catalogPath, JSON.stringify(catalog))
        writeGroup('zh-CN', '按钮标签')
        writeGroup('en', 'Button label')
        await disposeMdItInstance()
    })

    afterEach(() => {
        fs.rmSync(temporaryRoot, { recursive: true, force: true })
    })

    it('只把真实 Markdown 组件调用绑定到本页生成数据', async () => {
        const md = await createRenderer()
        const env = createEnvironment('components/button.md')
        const source = [
            '```vue',
            '<ComponentApi :name="missing" />',
            '```',
            '`<ComponentApi name="missing" />`',
            '<!-- <ComponentApi name="missing" /> -->',
            '',
            '<ComponentApi name="button" />',
        ].join('\n')
        md.render(source, env)
        md.render(source, env)

        expect(env.sfcBlocks?.scriptSetup?.content).toContain('import __brutxApiGroup0 from "../.vitepress/api-generated/button.zh-CN.json"')
        expect(env.sfcBlocks?.scriptSetup?.contentStripped).toContain('__brutxApiGroup0')
        expect(env.sfcBlocks?.scriptSetup?.contentStripped.match(/import __brutxApiGroup0/gu)).toHaveLength(1)
    })

    it('复用已解析目录，并在同尺寸快速更新后重新读取', async () => {
        const md = await createRenderer()
        const source: string = '<ComponentApi name="button" />'
        const originalCatalog: string = JSON.stringify(catalog)
        const updatedCatalog: string = originalCatalog
            .replace('"slug":"button"', '"slug":"butto"')
            .replace('"scope":"component-page"', '"scope":"functional-page"')
        const readFileSpy = vi.spyOn(fs, 'readFileSync')
        const countCatalogReads = (): number => readFileSpy.mock.calls.filter(([file]) => file === catalogPath).length

        try {
            md.render(source, createEnvironment('components/button.md'))
            md.render(source, createEnvironment('components/button.md'))
            expect(countCatalogReads()).toBe(1)
            expect(updatedCatalog).toHaveLength(originalCatalog.length)

            fs.writeFileSync(catalogPath, updatedCatalog)
            expect(() => md.render(source, createEnvironment('components/button.md')))
                .toThrow(/\[API_CALL_FUNCTIONAL_GROUP\]/u)
            expect(countCatalogReads()).toBe(2)
        } finally {
            readFileSpy.mockRestore()
        }
    })

    it('目录文件缺失或非法时保留诊断，并在文件恢复后重新读取', async () => {
        const md = await createRenderer()
        const source: string = '<ComponentApi name="button" />'

        fs.writeFileSync(catalogPath, '{')
        expect(() => md.render(source, createEnvironment('components/button.md')))
            .toThrow(/\[API_CATALOG_UNAVAILABLE\]/u)

        fs.writeFileSync(catalogPath, JSON.stringify(catalog))
        expect(() => md.render(source, createEnvironment('components/button.md'))).not.toThrow()

        fs.rmSync(catalogPath)
        expect(() => md.render(source, createEnvironment('components/button.md')))
            .toThrow(/\[API_CATALOG_UNAVAILABLE\]/u)

        fs.writeFileSync(catalogPath, JSON.stringify(catalog))
        expect(() => md.render(source, createEnvironment('components/button.md'))).not.toThrow()
    })

    it('静态导入按页面相对路径和当前语言解析', async () => {
        const md = await createRenderer()
        const zhEnvironment = createEnvironment('components/button.md')
        const enEnvironment = createEnvironment('en/components/button.md')
        md.render('<ComponentApi name="button" />', zhEnvironment)
        await disposeMdItInstance()
        const enMd = await createRenderer()
        enMd.render('<ComponentApi name="button" />', enEnvironment)

        expect(zhEnvironment.sfcBlocks?.scriptSetup?.content).toContain('../.vitepress/api-generated/button.zh-CN.json')
        expect(enEnvironment.sfcBlocks?.scriptSetup?.content).toContain('../../.vitepress/api-generated/button.en.json')
    })

    it('未知组、未知子组件和动态范围参数给出源码位置', async () => {
        const md = await createRenderer()

        expect(() => md.render(['# 组件', '', '<ComponentApi name="missing" />'].join('\n'), createEnvironment('components/button.md')))
            .toThrow(/apps\/docs\/components\/button\.md:3:\d+ \[API_CALL_GROUP_UNKNOWN\]/u)
        await disposeMdItInstance()

        const secondMd = await createRenderer()
        expect(() => secondMd.render('<ComponentApi name="button" subcomponent="Ghost" />', createEnvironment('components/button.md')))
            .toThrow(/\[API_CALL_SUBCOMPONENT_UNKNOWN\]/u)
        await disposeMdItInstance()

        const thirdMd = await createRenderer()
        expect(() => thirdMd.render('<ComponentApi :name="group" />', createEnvironment('components/button.md')))
            .toThrow(/\[API_CALL_DYNAMIC_PARAMETER\]/u)

        await disposeMdItInstance()
        const fourthMd = await createRenderer()
        expect(() => fourthMd.render('<ComponentApi name="button" :subcomponent="section" />', createEnvironment('components/button.md')))
            .toThrow(/\[API_CALL_DYNAMIC_PARAMETER\]/u)
    })

    it('函数式页面拒绝空的组件 API 面板', async () => {
        const md = await createRenderer()
        expect(() => md.render('<ComponentApi name="message" />', createEnvironment('components/message.md')))
            .toThrow(/\[API_CALL_FUNCTIONAL_GROUP\]/u)
    })

    it('在 Markdown token 中忽略嵌套注释和 code/pre 伪调用，保留真实调用', async () => {
        const md = await createRenderer()
        const source = [
            '<div>',
            '<!-- <ComponentApi name="missing" /> -->',
            '<Component<!--separator-->Api name="missing" />',
            '<pre><ComponentApi name="missing" /></pre>',
            '<code><ComponentApi name="missing" /></code>',
            '<!-- <section><!-- <ComponentApi name="missing" /> --></section> -->',
            '</div>',
            '',
            '<ComponentApi name="button" />',
        ].join('\n')
        const env = createEnvironment('components/button.md')

        const parsed = parseApiPageMarkdown(source, env, md)

        expect(parsed.calls.map(call => call.name)).toEqual(['button'])
    })

    it('本页生成数据缺失时使用组件调用位置报告错误', async () => {
        const md = await createRenderer()
        fs.rmSync(path.join(generatedDir, 'button.zh-CN.json'))

        expect(() => md.render('<ComponentApi name="button" />', createEnvironment('components/button.md')))
            .toThrow(/apps\/docs\/components\/button\.md:1:1 \[API_DATA_UNAVAILABLE\]/u)
    })

    it.each(['ButtonGroup', 'button-group'])('将 %s 解析为页面和搜索共用的子组件', async (subcomponent) => {
        const md = await createRenderer()
        const search = createApiPageSearchOptions(pluginOptions)
        const source = `<ComponentApi name="button" search subcomponent='${subcomponent}' instance="group" />`
        const relativePath = 'en/components/button.md'
        const env = createEnvironment(relativePath)
        const pageHtml = md.render(source, env)
        const sections = [...splitApiSearchSections(env.path, search._render(source, createEnvironment(relativePath), md))]

        expect(getApiPageInvocations(env)[0]?.subcomponent).toBe('ButtonGroup')
        expect(pageHtml).toMatch(/name="button"\s+subcomponent=(['"])ButtonGroup\1/u)
        expect(pageHtml).toContain('instance="group"')
        expect(env.sfcBlocks?.scriptSetup?.content).toContain('button.en.json')
        expect(sections.map(section => section.anchor)).toEqual(['group-api-component%3Abutton%2FButtonGroup-props-groupLabel'])
    })

    it('不索引 search=false 的 API 调用，也遵循页面级 search:false', async () => {
        const md = await createRenderer()
        const search = createApiPageSearchOptions(pluginOptions)
        const callHtml = search._render('<ComponentApi name="button" search="false" />', createEnvironment('components/button.md'), md)
        expect(callHtml).not.toContain('modelValue')
        expect(callHtml).not.toContain('search=')

        const pageHtml = search._render(
            ['---', 'search: false', '---', '', '# 不加入索引', '', '<ComponentApi name="button" />'].join('\n'),
            createEnvironment('components/button.md'),
            md,
        )
        expect(pageHtml).toBe('')
    })

    it('在调用位置替换搜索投影，并只补页面缺少的旧分类锚点', async () => {
        const md = await createRenderer()
        const search = createApiPageSearchOptions(pluginOptions)
        const source = [
            '# 页面',
            '',
            '<ComponentApi name="button" />',
            '',
            '## 页面结尾',
        ].join('\n')
        const env = createEnvironment('components/button.md')
        const sections = [...splitApiSearchSections(env.path, search._render(source, env, md))]

        expect(sections.find(section => section.anchor === 'api-component%3Abutton%2FButton-props-modelValue')?.titles)
            .toEqual(['页面', 'Button modelValue'])

        await disposeMdItInstance()
        const renderMd = await createRenderer()
        const pageHtml = renderMd.render([
            '# 页面',
            '',
            '<ComponentApi name="button" instance="first" />',
            '',
            '## 页面结尾',
            '',
            '<ComponentApi name="button" instance="second" />',
        ].join('\n'), createEnvironment('components/button.md'))
        expect(pageHtml.match(/id="props"/gu)).toHaveLength(1)
        expect(pageHtml.match(/id="events"/gu)).toHaveLength(1)
        expect(pageHtml.match(/id="slots"/gu)).toHaveLength(1)
        expect(pageHtml.match(/id="exposes"/gu)).toHaveLength(1)
        expect(pageHtml).toContain('instance="first"')
        expect(pageHtml).toContain('instance="second"')

        await disposeMdItInstance()
        const enMd = await createRenderer()
        const enHtml = enMd.render(
            '## API Reference\n\n<ComponentApi name="button" instance="first" />\n\n<ComponentApi name="button" instance="second" />',
            createEnvironment('en/components/button.md'),
        )
        for (const id of ['props', 'events', 'slots', 'exposes']) {
            expect(enHtml.match(new RegExp(`id="${id}"`, 'gu'))).toHaveLength(1)
        }
    })

    it('保留正文已有分类锚点且拒绝冲突的成员锚点', async () => {
        const md = await createRenderer()
        const html = md.render('## Props\n\n<ComponentApi name="button" />', createEnvironment('components/button.md'))
        expect(html.match(/id="props"/gu)).toHaveLength(1)

        await disposeMdItInstance()
        const collisionMd = await createRenderer()
        expect(() => collisionMd.render(
            '<a id="api-component%3Abutton%2FButton-props-modelValue"></a>\n\n<ComponentApi name="button" />',
            createEnvironment('components/button.md'),
        )).toThrow(/\[API_PAGE_ANCHOR_DUPLICATE\]/u)
    })

    it('搜索投影使用页面语言和展示成员锚点，重复调用要求 instance', async () => {
        const md = await createRenderer()
        const search = createApiPageSearchOptions(pluginOptions)
        const zhHtml = search._render(
            '<ComponentApi name="button" instance="first" />\n\n<ComponentApi name="button" instance="second" />',
            createEnvironment('components/button.md'),
            md,
        )
        const member = 'api-component%3Abutton%2FButton-props-modelValue'
        const zhSections = [...splitApiSearchSections('components/button.md', zhHtml)]
        const zhMember = zhSections.find(section => section.anchor === `first-${member}`)?.text
        for (const field of ['按钮标签', '备注', '运行时回退', '按实例调用工厂函数', 'Value summary', 'ButtonValue', 'export type', "'literal'", 'createValue()', 'resolvedValue']) {
            expect(zhMember).toContain(field)
        }
        expect(zhMember).not.toContain('example.com')
        expect(zhMember).not.toContain('Runtime fallback')
        expect(zhSections.map(section => section.anchor)).toContain(`second-${member}`)

        const enHtml = search._render(
            '<ComponentApi name="button" instance="first" />\n\n<ComponentApi name="button" instance="second" />',
            createEnvironment('en/components/button.md'),
            md,
        )

        expect(enHtml).toContain('Button label')
        expect(enHtml).not.toContain('按钮标签')
        expect(enHtml).toContain('Member note')
        expect(enHtml).toContain('Runtime fallback')
        expect(enHtml).toContain('Factory evaluated per instance')
        expect(enHtml).not.toContain('运行时回退')
        const enSections = [...splitApiSearchSections('en/components/button.md', enHtml)]
        expect(enSections.map(section => section.anchor)).toEqual(expect.arrayContaining([`first-${member}`, `second-${member}`]))
        expect(enHtml.match(/<script setup/gu)).toBeNull()

        await disposeMdItInstance()
        const duplicateMd = await createRenderer()
        expect(() => duplicateMd.render(
            '<ComponentApi name="button" />\n\n<ComponentApi name="button" />',
            createEnvironment('components/button.md'),
        )).toThrow(/\[API_CALL_INSTANCE_REQUIRED\]/u)

        await disposeMdItInstance()
        const sameInstanceMd = await createRenderer()
        expect(() => sameInstanceMd.render(
            '<ComponentApi name="button" instance="repeat" />\n\n<ComponentApi name="button" instance="repeat" />',
            createEnvironment('components/button.md'),
        )).toThrow(/\[API_CALL_INSTANCE_DUPLICATE\]/u)

        const generatedPath = path.join(generatedDir, 'button.zh-CN.json')
        const data = JSON.parse(fs.readFileSync(generatedPath, 'utf8'))
        data.components[1].members[0].id = data.components[0].members[0].id
        fs.writeFileSync(generatedPath, JSON.stringify(data))
        await disposeMdItInstance()
        const duplicateMemberMd = await createRenderer()
        expect(() => duplicateMemberMd.render('<ComponentApi name="button" />', createEnvironment('components/button.md')))
            .toThrow(/\[API_DATA_MEMBER_ID_DUPLICATE\]/u)
    })

    it('按纯文本索引中文短语与泛型签名', async () => {
        writeGroup('zh-CN', '接收当前表单的完整值对象，组件内部点击处理器会调用')
        const md = await createRenderer()
        const search = createApiPageSearchOptions(pluginOptions)
        const source = '# 页面\n\n## API\n\n<ComponentApi name="button" instance="first" />\n\n## 其他\n\n原有正文'
        const env = createEnvironment('components/button.md')
        const html = search._render(source, env, md)
        const sections = [...splitApiSearchSections(env.path, html)]
        const member = sections.find(section => section.anchor === 'first-api-component%3Abutton%2FButton-props-modelValue')

        expect(member?.titles).toEqual(['页面', 'API', 'Button modelValue'])
        expect(member?.text).toContain('export type ButtonValue = Record<string, unknown>')
        expect(member?.text).not.toContain('Record&lt;string')
        for (const phrase of ['完整值对象', '内部点击处理器']) {
            expect(member?.text.split(/\s+/u).some(term => term.startsWith(phrase))).toBe(true)
        }
        expect(sections.find(section => section.titles.at(-1) === '其他')?.text.trim()).toBe('原有正文')
    })

    it('同章多个面板独立索引成员，前后正文和提示均归入实际 Markdown 章节', async () => {
        const md = await createRenderer()
        const source = [
            '# 页面',
            '',
            '## API 参考',
            '',
            '面板前正文',
            '',
            '<ComponentApi name="button" subcomponent="Button" instance="first" />',
            '',
            '::: tip 复制失败反馈',
            '面板之间正文',
            ':::',
            '',
            '<ComponentApi name="button" subcomponent="ButtonGroup" instance="second" />',
            '',
            '面板后正文不沉底',
            '',
            '### 接续章节',
            '',
            '接续正文',
            '',
            '## 同级章节',
            '',
            '同级正文',
            '',
            '### 同级子章节',
            '',
            '同级子章节正文',
        ].join('\n')
        const env = createEnvironment('components/button.md')
        const html = createApiPageSearchOptions(pluginOptions)._render(source, env, md)
        const sections = [...splitApiSearchSections(env.path, html)]
        const section = sections.find(item => item.anchor === 'api-参考')
        const first = sections.find(item => item.anchor === 'first-api-component%3Abutton%2FButton-props-modelValue')
        const second = sections.find(item => item.anchor === 'second-api-component%3Abutton%2FButtonGroup-props-groupLabel')

        for (const prose of ['面板前正文', '复制失败反馈', '面板之间正文', '面板后正文不沉底']) {
            expect(sections.filter(item => item.text.includes(prose))).toEqual([section])
        }
        expect(section?.text).not.toContain('按钮标签')
        expect(first?.titles).toEqual(['页面', 'API 参考', 'Button modelValue'])
        expect(second?.titles).toEqual(['页面', 'API 参考', 'ButtonGroup groupLabel'])
        expect(sections.find(item => item.text.includes('接续正文'))?.titles).toEqual(['页面', 'API 参考', '接续章节'])
        expect(sections.find(item => item.text.includes('同级子章节正文'))?.titles).toEqual(['页面', '同级章节', '同级子章节'])
    })

    it('仅有面板的页面建立成员索引和独立锚点', async () => {
        const md = await createRenderer()
        const env = createEnvironment('en/components/button.md')
        const source = '<ComponentApi name="button" subcomponent="Button" instance="only" />'
        const html = createApiPageSearchOptions(pluginOptions)._render(source, env, md)
        const sections = [...splitApiSearchSections(env.path, html)]

        expect(sections).toEqual([expect.objectContaining({
            anchor: 'only-api-component%3Abutton%2FButton-props-modelValue',
            titles: ['Button modelValue'],
            text: expect.stringContaining('Button label'),
        })])
    })

    it('保持面板锚点唯一并区分真实面板、注释及代码示例', async () => {
        const md = await createRenderer()
        const env = createEnvironment('components/button.md')
        const source = [
            '<!--__brutx-api-search-0-->',
            '<!--__brutx-api-search-_0-->',
            '',
            '## 第一个面板',
            '',
            '<!-- <brutx-api-search-members index="0" /> -->',
            '<!-- <brutx-api-search-members index="5" /> -->',
            '<!-- <brutx-api-search-members><h3>注释标题 <a href="#fake">API</a></h3></brutx-api-search-members> -->',
            '',
            '```vue',
            '<brutx-api-search-members index="0" />',
            '<!--__brutx-api-search-__0-->',
            '<ComponentApi name="button" instance="first" />',
            '```',
            '',
            '<ComponentApi name="button" instance="first" subcomponent="Button" />',
            '',
            '## 第二个面板',
            '',
            '<brutx-api-search-members index="0" />',
            '',
            '<ComponentApi name="button" instance="second" subcomponent="Button" />',
        ].join('\n')
        const input = createApiPageSearchOptions(pluginOptions)._render(source, env, md)
        const sections = [...splitApiSearchSections(env.path, input)]

        expect(sections.map(section => section.anchor)).toEqual([
            '第一个面板',
            'first-api-component%3Abutton%2FButton-props-modelValue',
            '第二个面板',
            'second-api-component%3Abutton%2FButton-props-modelValue',
        ])
        expect(sections[1].titles).toEqual(['第一个面板', 'Button modelValue'])
        expect(sections[3].titles).toEqual(['第二个面板', 'Button modelValue'])
    })

    it('跳过静态隐藏的面板，保留静态可见与运行时可见的面板', async () => {
        const md = await createRenderer()
        const env = createEnvironment('components/button.md')
        const source = [
            '## API',
            '',
            '<ComponentApi name="button" subcomponent="Button" instance="disabled" v-if=" false " />',
            '<ComponentApi name="button" subcomponent="Button" instance="disabledElse" v-else-if="( ( false ) )" />',
            '',
            '<ComponentApi name="button" subcomponent="Button" instance="hidden" v-show="false" />',
            '',
            '<ComponentApi name="button" subcomponent="Button" instance="visible" v-if="true" />',
            '',
            '<ComponentApi name="button" subcomponent="Button" instance="dynamic" v-if="isVisible" />',
            '',
            '<ComponentApi name="button" subcomponent="Button" instance="truthy" v-if="\'false\'" />',
        ].join('\n')
        const inputs = vi.fn()
        const search = createApiPageSearchOptions(pluginOptions, { onRender: inputs, isDataAvailable: () => true })
        const sections = [...splitApiSearchSections(env.path, search._render(source, env, md))]

        expect(sections.filter(section => section.anchor?.includes('api-component')).map(section => section.anchor)).toEqual(
            ['visible', 'dynamic', 'truthy'].map(instance => `${instance}-api-component%3Abutton%2FButton-props-modelValue`),
        )
        expect(inputs.mock.calls[0][1]).toHaveLength(3)
    })

    it.each([
        ['zh-CN', '按钮标签', '备注'],
        ['en', 'Button label', 'Member note'],
    ])('在 %s 摘要应用中读取成员说明和备注，保留普通章节内容', (locale, description, note) => {
        const data: ApiGroup = JSON.parse(fs.readFileSync(path.join(generatedDir, `button.${locale}.json`), 'utf8'))
        const app = createApp({
            render: () => h('div', [
                h('h2', 'API'),
                h('p', '面板前正文'),
                h(resolveComponent('ComponentApi'), { data, subcomponent: 'Button', instance: 'detail' }),
                h('p', '面板后正文'),
            ]),
        })
        const excerpts = new Map<string, string>()
        const container = document.createElement('div')
        installApiSearchExcerpts(app, excerpts)
        app.mount(container)

        expect([...excerpts]).toEqual([[
            'detail-api-component%3Abutton%2FButton-props-modelValue',
            `<p>${description}</p><ul><li>${note}</li></ul>`,
        ]])
        expect(container.textContent).toBe('API面板前正文面板后正文')
        app.unmount()
    })

    it('成员摘要将泛型与 HTML 标签作为文字呈现', () => {
        const data: ApiGroup = JSON.parse(fs.readFileSync(path.join(generatedDir, 'button.en.json'), 'utf8'))
        const text = 'Uses Record<string, unknown> with <img src="example"> as text.'
        data.components[0].members[0].description = text
        const app = createApp({
            render: () => h(resolveComponent('ComponentApi'), { data, subcomponent: 'Button' }),
        })
        const excerpts = new Map<string, string>()
        installApiSearchExcerpts(app, excerpts)
        app.mount(document.createElement('div'))

        const summary = document.createElement('div')
        summary.innerHTML = excerpts.get('api-component%3Abutton%2FButton-props-modelValue') ?? ''
        expect(summary.querySelector('p')?.textContent).toBe(text)
        expect(summary.querySelector('img')).toBeNull()
        app.unmount()
    })
})

async function createRenderer() {
    pluginOptions = { catalogPath, generatedDir, docsRoot }
    return createMarkdownRenderer(docsRoot, { config: createApiPagePlugin(pluginOptions) }, '/', console)
}

function createEnvironment(relativePath: string): ApiPageTestEnvironment {
    return {
        path: path.join(docsRoot, relativePath),
        relativePath,
        cleanUrls: false,
    }
}

function writeGroup(locale: 'zh-CN' | 'en', buttonDescription: string): void {
    const group = {
        id: 'component:button',
        name: 'button',
        locale,
        components: [
            {
                id: 'component:button/Button',
                name: 'Button',
                source: { file: 'packages/ui/src/components/button/Button.vue' },
                members: [
                    {
                        id: 'api-component%3Abutton%2FButton-props-modelValue',
                        name: 'modelValue',
                        kind: 'props',
                        type: {
                            text: 'string',
                            displayText: 'Value summary',
                            literals: ["'literal'"],
                            references: [{ name: 'ButtonValue', text: 'export type ButtonValue = Record<string, unknown>', id: 'button-value' }],
                        },
                        description: `[${buttonDescription}](https://example.com)`,
                        notes: [locale === 'en' ? '`Member note`' : '`备注`'],
                        source: { file: 'Button.vue' },
                        default: {
                            declaration: { kind: 'factory', text: 'createValue()' },
                            resolution: { kind: 'resolved', text: 'resolvedValue' },
                            fallback: locale === 'en' ? 'Runtime fallback' : '运行时回退',
                        },
                    },
                ],
            },
            {
                id: 'component:button/ButtonGroup',
                name: 'ButtonGroup',
                source: { file: 'packages/ui/src/components/button/ButtonGroup.vue' },
                members: [
                    {
                        id: 'api-component%3Abutton%2FButtonGroup-props-groupLabel',
                        name: 'groupLabel',
                        kind: 'props',
                        type: { text: 'string', literals: [], references: [] },
                        description: '分组标签',
                        notes: [],
                        source: { file: 'ButtonGroup.vue' },
                    },
                ],
            },
        ],
    }
    fs.writeFileSync(path.join(generatedDir, `button.${locale}.json`), JSON.stringify(group))
}
