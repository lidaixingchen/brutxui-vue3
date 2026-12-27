import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import '../../../dist/styles.css'
import CodeBlock from './CodeBlock.vue'

const NARROW_WIDTH = '18rem'
const SIDEBAR_WIDTH = '10rem'
const COPY_FEEDBACK_WIDTH = '12rem'
const SOURCE = 'const welcome = "Hello Brutalist Design";\nconsole.log(welcome);\nexport { welcome };'
const FILENAME = 'welcome.js'
let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('CodeBlock 源码排版', () => {
    it.each(['ltr', 'rtl'] as const)('%s 窄栏中的语言标签与复制反馈分别占据完整空间', async dir => {
        const copyText = vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Permission denied'))
        const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
        try {
            wrapper = mount({
                setup() {
                    provideLocale(en)
                    return () => h('div', { dir, style: { width: SIDEBAR_WIDTH } }, [
                        h(CodeBlock, { code: SOURCE, language: 'typescript', filename: FILENAME }),
                    ])
                },
            })
            const copy = wrapper.element.querySelector('button')!
            const header = copy.parentElement!
            const language = header.firstElementChild!.firstElementChild!
            const available = () => {
                const label = language.getBoundingClientRect()
                const control = copy.getBoundingClientRect()
                return label.bottom <= control.top || label.right <= control.left || control.right <= label.left
            }
            expect(available()).toBe(true)
            const host = wrapper.element as HTMLElement
            host.style.width = COPY_FEEDBACK_WIDTH
            const initialHeight = header.offsetHeight
            const initialWidth = copy.offsetWidth
            await userEvent.click(copy)
            await expect.element(copy).toHaveAccessibleName('Copy failed')
            expect(header.offsetHeight).toBe(initialHeight)
            expect(copy.offsetWidth).toBe(initialWidth)
            expect(available()).toBe(true)
            expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth)
            expect(copy.scrollHeight).toBeLessThanOrEqual(copy.clientHeight)
        } finally {
            copyText.mockRestore()
            errors.mockRestore()
        }
    })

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
        expect(source.textContent).toBe(SOURCE.split('\n').slice(0, 2).join('\n'))
        expect(source.scrollHeight).toBe(source.clientHeight)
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
