import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import CodeBlock from './CodeBlock.vue'

const NARROW_WIDTH = '18rem'
const SOURCE = 'const welcome = "Hello Brutalist Design";\nconsole.log(welcome);\nexport { welcome };'
const FILENAME = 'welcome.js'
let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('CodeBlock 源码排版', () => {
    it.each(['ltr', 'rtl'] as const)('%s 页面中折叠的长行可以用键盘读到末尾，行号始终在左边', async dir => {
        wrapper = mount({
            render: () => h('div', { dir, style: { width: NARROW_WIDTH } }, [
                h(CodeBlock, { code: SOURCE, filename: FILENAME, maxLines: 2, showLineNumbers: true }),
            ]),
        })
        const source = wrapper.element.querySelector('pre')!
        const viewport = source.parentElement!
        const gutter = source.previousElementSibling!
        const copy = wrapper.element.querySelector('button')!
        expect(getComputedStyle(copy).direction).toBe(dir)
        expect(getComputedStyle(source).direction).toBe('ltr')
        expect(source.getAttribute('tabindex')).toBe('-1')
        expect(gutter.getBoundingClientRect().right).toBeLessThan(source.getBoundingClientRect().left)
        expect(viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth)
        expect(source.scrollWidth).toBe(source.clientWidth)
        await expect.element(viewport).toHaveAttribute('tabindex', '0')
        await expect.element(viewport).toHaveAccessibleName(FILENAME)
        copy.focus()
        await userEvent.tab()
        await expect.element(viewport).toHaveFocus()
        await userEvent.keyboard('{ArrowRight}')
        await expect.poll(() => viewport.scrollLeft).toBeGreaterThan(0)
        viewport.scrollLeft = viewport.scrollWidth
        expect(gutter.getBoundingClientRect().left).toBeGreaterThanOrEqual(viewport.getBoundingClientRect().left)
        expect(source.getBoundingClientRect().right).toBeLessThanOrEqual(viewport.getBoundingClientRect().right)
        expect(source.scrollHeight).toBeGreaterThan(source.clientHeight)
        await userEvent.tab()
        await userEvent.keyboard('{Enter}')
        const toggle = wrapper.element.querySelector<HTMLButtonElement>('button[aria-expanded]')!
        await expect.element(toggle).toHaveAttribute('aria-expanded', 'true')
        expect(source.scrollHeight).toBe(source.clientHeight)
    })

    it('插槽切换长短行时仅在需要横向滚动时占用 Tab 顺序', async () => {
        const code = ref('let x')
        wrapper = mount({
            render: () => h('div', { dir: 'rtl', style: { width: NARROW_WIDTH } }, [
                h(CodeBlock, { code: code.value }, { default: () => h('span', code.value) }),
            ]),
        })
        const source = wrapper.element.querySelector('pre')!
        const viewport = source.parentElement!
        expect(source.getAttribute('tabindex')).toBe('-1')
        expect(viewport.hasAttribute('tabindex')).toBe(false)
        code.value = SOURCE
        await expect.element(viewport).toHaveAttribute('tabindex', '0')
        expect(getComputedStyle(source).direction).toBe('ltr')
        code.value = 'let x'
        await expect.element(viewport).not.toHaveAttribute('tabindex')
    })
})
