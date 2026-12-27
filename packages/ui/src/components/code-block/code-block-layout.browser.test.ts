import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import '../../../dist/styles.css'
import CodeBlock from './CodeBlock.vue'

const NARROW_WIDTH = '18rem'
const SIDEBAR_WIDTH = '10rem'
const COPY_FEEDBACK_WIDTH = '12rem'
const SOURCE = 'const welcome = "Hello Brutalist Design";\nconsole.log(welcome);\nexport { welcome };'
const LONG_FILE_LINE_COUNT = 80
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
            const header = copy.parentElement!.parentElement!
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
        const toggle = wrapper.element.querySelector<HTMLButtonElement>('button[aria-expanded]')!
        await expect.element(toggle).toHaveFocus()
        await userEvent.tab()
        await expect.element(viewport).toHaveFocus()
        await userEvent.keyboard('{ArrowRight}')
        await expect.poll(() => viewport.scrollLeft).toBeGreaterThan(0)
        viewport.scrollLeft = viewport.scrollWidth
        expect(gutter.getBoundingClientRect().left).toBeGreaterThanOrEqual(viewport.getBoundingClientRect().left)
        expect(source.getBoundingClientRect().right).toBeLessThanOrEqual(viewport.getBoundingClientRect().right)
        expect(source.textContent).toBe(SOURCE.split('\n').slice(0, 2).join('\n'))
        expect(source.scrollHeight).toBe(source.clientHeight)
        await userEvent.tab({ shift: true })
        await userEvent.keyboard('{Enter}')
        await expect.element(toggle).toHaveAttribute('aria-expanded', 'true')
        expect(source.scrollHeight).toBe(source.clientHeight)
    })

    it('保留当前文件的横向阅读位置，切换文件后从行首开始', async () => {
        const filename = ref(FILENAME)
        const code = ref(SOURCE)
        wrapper = mount({
            render: () => h('div', { style: { width: NARROW_WIDTH } }, [
                h(CodeBlock, { code: code.value, filename: filename.value, showLineNumbers: true }),
            ]),
        })
        const viewport = wrapper.element.querySelector('pre')!.parentElement!
        await expect.element(viewport).toHaveAttribute('tabindex', '0')
        viewport.focus()
        viewport.scrollLeft = viewport.scrollWidth
        const progress = viewport.scrollLeft
        expect(progress).toBeGreaterThan(0)
        code.value = SOURCE + '\nconsole.log(edition);'
        await nextTick()
        expect(viewport.scrollLeft).toBe(progress)
        filename.value = 'poster.js'
        code.value = SOURCE.replaceAll('welcome', 'greeting')
        await nextTick()
        expect(viewport.scrollLeft).toBe(0)
        expect(document.activeElement).toBe(viewport)
    })

    it.each(['flex', 'inline-flex'])('%s 布局按栏宽为代码和顶栏操作分配空间', display => {
        wrapper = mount({
            render: () => h('div', { style: { width: NARROW_WIDTH } }, [
                h('div', { style: { display, maxWidth: '100%' } }, [
                    h(CodeBlock, { class: 'sample-code', code: SOURCE, filename: FILENAME, maxLines: 2, showLineNumbers: true }),
                ]),
            ]),
        })
        const block = wrapper.element.querySelector<HTMLElement>('.sample-code')!
        expect(block.offsetWidth).toBe(wrapper.element.clientWidth)
        expect(block.scrollWidth).toBe(block.clientWidth)
        for (const action of block.querySelectorAll('button')) {
            expect(action.scrollWidth).toBeLessThanOrEqual(action.clientWidth)
        }
    })

    it('切换长代码时顶栏按键保留焦点和位置，折叠后滚动范围只覆盖可见源码', async () => {
        const preview = 'x\ny'
        const hidden = 'const caption = "The neighborhood print studio and the riverside bookshop"'
        const full = [preview, hidden, ...Array.from({ length: LONG_FILE_LINE_COUNT }, () => 'entry')].join('\n')
        const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
        try {
            wrapper = mount({
                render: () => h('div', { style: { width: NARROW_WIDTH } }, [
                    h(CodeBlock, { code: full, filename: FILENAME, maxLines: 2, showLineNumbers: true }),
                ]),
            })
            const source = wrapper.element.querySelector('pre')!
            const viewport = source.parentElement!
            const copy = wrapper.element.querySelector('button')!
            const toggle = wrapper.element.querySelector<HTMLButtonElement>('button[aria-expanded]')!
            expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toBe(viewport)
            await expect.element(toggle).toHaveAccessibleDescription(FILENAME)
            await expect.element(copy).toHaveAccessibleDescription(FILENAME)
            await expect.element(toggle).toHaveAccessibleName('展开')
            expect(viewport.scrollWidth).toBe(viewport.clientWidth)
            expect(viewport.hasAttribute('tabindex')).toBe(false)
            await userEvent.click(copy)
            expect(write).toHaveBeenCalledWith(full)
            copy.focus()
            await userEvent.tab()
            await expect.element(toggle).toHaveFocus()
            const top = toggle.getBoundingClientRect().top
            await userEvent.keyboard('{Enter}')
            await expect.element(viewport).toHaveAttribute('tabindex', '0')
            await expect.element(toggle).toHaveFocus()
            await expect.element(toggle).toHaveAccessibleName('收起')
            expect(toggle.getBoundingClientRect().top).toBe(top)
            viewport.scrollLeft = viewport.scrollWidth
            await userEvent.keyboard(' ')
            await expect.element(toggle).toHaveAttribute('aria-expanded', 'false')
            await expect.poll(() => viewport.tabIndex).toBe(-1)
            expect(viewport.scrollLeft).toBe(0)
            expect(source.textContent).toBe(preview)
        } finally {
            write.mockRestore()
        }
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
