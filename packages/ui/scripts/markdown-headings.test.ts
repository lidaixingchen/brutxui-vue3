import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { createMarkdownRenderer, disposeMdItInstance } from '../../../apps/docs/node_modules/vitepress/dist/node/index.js'
import { markdownHeadings } from '../../../apps/docs/.vitepress/markdown-headings'

const DOCS_ROOT = path.resolve(import.meta.dirname, '../../../apps/docs')
afterAll(disposeMdItInstance)

describe('文档标题换行', () => {
    it('长组件名按单词边界断行并保留标题文本和链接', async () => {
        const md = await createMarkdownRenderer(DOCS_ROOT, { highlight: source => source, config: markdownHeadings })
        const source = '# NumberInput 数字输入框\n\n## NumberInput 属性\n\nNumberInput'
        const html = new DOMParser().parseFromString(md.render(source), 'text/html')
        const title = html.querySelector('h1')!
        expect(title.querySelector('wbr')?.previousSibling?.textContent).toBe('Number')
        expect(title.textContent).toContain('NumberInput 数字输入框')
        expect(title.id).toBe('numberinput-数字输入框')
        expect(title.querySelector('a')?.getAttribute('href')).toBe(`#${title.id}`)
        expect(html.querySelectorAll('h2 wbr, p wbr')).toHaveLength(0)
    })

    it('保留标题中的显式锚点、行内代码和标记属性', async () => {
        const md = await createMarkdownRenderer(DOCS_ROOT, { highlight: source => source, config: markdownHeadings })
        const source = '# <span title="ColorMode">ColorModeSwitcher</span> `getColor` {#theme}'
        const html = new DOMParser().parseFromString(md.render(source), 'text/html')
        const title = html.querySelector('h1')!
        expect(title.id).toBe('theme')
        expect(title.querySelector('span')?.getAttribute('title')).toBe('ColorMode')
        expect(title.querySelectorAll('span wbr')).toHaveLength(2)
        expect(title.querySelector('code')?.textContent).toBe('getColor')
        expect(title.querySelector('code wbr')).toBeNull()
    })
})
