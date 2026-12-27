import { mount } from '@vue/test-utils'
import { h, defineComponent, nextTick } from 'vue'
import { vi } from 'vitest'
import CodeBlock from './CodeBlock.vue'
import { CODE_BLOCK_LINE_HEIGHT_REM } from './code-block-variants'
import { loadLanguage, isLanguageLoaded } from './prism-languages'

// 渲染函数包装器：仅在 showSlot 时向 CodeBlock 传递 default 插槽。
// 与 `<template v-if>` 不同（后者 slot 函数恒存在），此处能真实地让
// `slots.default` 在挂载后从存在变为缺失，用于验证插槽移除后的补算路径。
const SlotToggleWrapper = defineComponent({
    props: { showSlot: { type: Boolean, default: true } },
    setup(props) {
        return () => h(
            CodeBlock,
            { code: 'const x = 1', language: 'rust' },
            props.showSlot ? { default: () => h('span', 'custom') } : undefined,
        )
    },
})

describe('CodeBlock', () => {
    it('renders code content', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'console.log("hello")' },
        })
        expect(wrapper.find('pre').exists()).toBe(true)
        expect(wrapper.find('code').exists()).toBe(true)
        expect(wrapper.find('code').text()).toBe('console.log("hello")')
    })

    it('renders multiline code content', () => {
        const code = 'line1\nline2\nline3'
        const wrapper = mount(CodeBlock, {
            props: { code },
        })
        expect(wrapper.find('code').text()).toBe(code)
    })

    it('applies default root classes', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'test' },
        })
        const classes = wrapper.classes()
        expect(classes).toContain('border-3')
        expect(classes).toContain('border-brutal')
        expect(classes).toContain('shadow-brutal')
        expect(classes).toContain('rounded-brutal')
    })

    it('shows language badge with default plaintext', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'test' },
        })
        const badge = wrapper.find('[class*="bg-brutal-accent"]')
        expect(badge.exists()).toBe(true)
        expect(badge.text()).toBe('plaintext')
    })

    it('shows language badge with custom language', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'test', language: 'typescript' },
        })
        const badge = wrapper.find('[class*="bg-brutal-accent"]')
        expect(badge.text()).toBe('typescript')
    })

    it('does not show filename by default', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'test' },
        })
        expect(wrapper.text()).not.toContain('index.ts')
    })

    it('shows filename when provided', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'test', filename: 'index.ts' },
        })
        expect(wrapper.text()).toContain('index.ts')
    })

    it('does not show line numbers by default', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'line1\nline2\nline3' },
        })
        const lineNumbersCol = wrapper.find('[class*="border-r-3"]')
        expect(lineNumbersCol.exists()).toBe(false)
    })

    it('shows line numbers when enabled', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'line1\nline2\nline3', showLineNumbers: true },
        })
        const lineNumbersCol = wrapper.find('[class*="border-r-3"]')
        expect(lineNumbersCol.exists()).toBe(true)
        const lineSpans = lineNumbersCol.findAll('span')
        expect(lineSpans).toHaveLength(3)
        expect(lineSpans[0].text()).toBe('1')
        expect(lineSpans[1].text()).toBe('2')
        expect(lineSpans[2].text()).toBe('3')
    })

    it('renders copy button', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'test' },
        })
        const button = wrapper.find('button')
        expect(button.exists()).toBe(true)
    })

    it('renders slot content when provided', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'fallback' },
            slots: { default: '<span class="slot-content">Custom Code</span>' },
        })
        expect(wrapper.find('.slot-content').exists()).toBe(true)
        expect(wrapper.find('.slot-content').text()).toBe('Custom Code')
    })

    it('merges custom class prop', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'test', class: 'custom-class' },
        })
        expect(wrapper.classes()).toContain('custom-class')
    })

    it('escapes HTML entities in plaintext mode', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: '<script>alert("xss")</script>' },
        })
        const codeEl = wrapper.find('code')
        expect(codeEl.text()).toContain('<script>')
        expect(wrapper.find('script').exists()).toBe(false)
    })

    it('applies syntax highlighting for known language', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'const x = 1', language: 'javascript' },
        })
        await vi.waitFor(() => {
            expect(wrapper.find('.token').exists()).toBe(true)
        })
        expect(wrapper.find('.token.keyword').exists()).toBe(true)
    })

    it('falls back to plaintext for unknown language', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: '+++---', language: 'brainfuck' },
        })
        await vi.waitFor(() => {
            expect(wrapper.find('code').text()).toBe('+++---')
        })
        expect(wrapper.find('.token').exists()).toBe(false)
    })

    it('loads shell-session when the canonical shell language is requested directly', async () => {
        await expect(loadLanguage('shell-session')).resolves.toBe('shell-session')
    })

    it('re-highlights when code prop changes', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'const x = 1', language: 'javascript' },
        })
        await vi.waitFor(() => {
            expect(wrapper.find('.token').exists()).toBe(true)
        })
        await wrapper.setProps({ code: 'let y = 2' } as any)
        await vi.waitFor(() => {
            expect(wrapper.find('code').text()).toContain('let y = 2')
        })
    })

    it('re-highlights when language prop changes', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'const x = 1', language: 'javascript' },
        })
        await vi.waitFor(() => {
            expect(wrapper.find('.token').exists()).toBe(true)
        })
        await wrapper.setProps({ language: 'typescript' } as any)
        await vi.waitFor(() => {
            expect(wrapper.find('code').classes()).toContain('language-typescript')
        })
    })

    it('shows no line numbers for empty code', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: '', showLineNumbers: true },
        })
        const lineNumbersCol = wrapper.find('[class*="border-r-3"]')
        expect(lineNumbersCol.findAll('span')).toHaveLength(0)
    })

    it('does not show a phantom line number for trailing newline', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'a\nb\n', showLineNumbers: true },
        })
        const lineNumbersCol = wrapper.find('[class*="border-r-3"]')
        expect(lineNumbersCol.findAll('span')).toHaveLength(2)
    })

    it('does not load language or highlight when default slot is present', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'const x = 1', language: 'python' },
            slots: { default: '<span class="slot-content">Custom Code</span>' },
        })
        await nextTick()
        // 存在插槽时走 <slot /> 分支，语言不应被加载、highlightedHtml 不应被计算
        expect(isLanguageLoaded('python')).toBe(false)
        expect(wrapper.find('.token').exists()).toBe(false)
        expect(wrapper.find('.slot-content').exists()).toBe(true)
    })

    it('语法模块加载期间即显示当前源码，按需高亮始终保留可见行', async () => {
        const wrapper = mount(CodeBlock, { props: { code: 'old' } })
        const code = 'var title = "<Poster>"\nvar next = 2'
        await wrapper.setProps({ language: 'go', code, maxLines: 1 })
        const preview = 'var title = "<Poster>"'
        expect(wrapper.get('code').element.textContent).toBe(preview)
        expect(wrapper.find('poster').exists()).toBe(false)
        await vi.waitFor(() => expect(wrapper.find('.token.keyword').exists()).toBe(true))
        expect(wrapper.get('code').element.textContent).toBe(preview)
        await wrapper.get('[aria-expanded]').trigger('click')
        expect(wrapper.get('code').element.textContent).toBe(code)
    })

    it('re-highlights when default slot is removed', async () => {
        const wrapper = mount(SlotToggleWrapper)
        await nextTick()
        expect(isLanguageLoaded('rust')).toBe(false)

        await wrapper.setProps({ showSlot: false })
        await vi.waitFor(() => {
            expect(isLanguageLoaded('rust')).toBe(true)
        })
        expect(wrapper.find('.token').exists()).toBe(true)
    })
})

describe('CodeBlock maxLines', () => {
    const multilineCode = 'line1\nline2\nline3\nline4\nline5'

    it.each(['\n', '\r', '\r\n'])('折叠时按 %j 分行，保留可见空白行和完整复制文本', async separator => {
        const code = ['alpha', '', 'omega', ''].join(separator)
        const wrapper = mount(CodeBlock, { props: { code, maxLines: 2, showLineNumbers: true } })
        const view = wrapper.get('code')
        expect(view.element.textContent).toBe('alpha\n\n')
        expect(wrapper.findAll('[aria-hidden="true"] > span')).toHaveLength(2)
        expect(wrapper.getComponent({ name: 'CopyToClipboard' }).props('text')).toBe(code)
        await wrapper.get('[aria-expanded]').trigger('click')
        expect(view.element.textContent).toBe('alpha\n\nomega\n')
        expect(wrapper.findAll('[aria-hidden="true"] > span')).toHaveLength(3)
    })

    it.each([0, -1, 1.5, Number.NaN])('行数上限为 %s 时完整显示', maxLines => {
        const wrapper = mount(CodeBlock, { props: { code: multilineCode, maxLines } })
        expect(wrapper.find('[aria-expanded]').exists()).toBe(false)
        expect(wrapper.get('code').element.textContent).toBe(multilineCode)
    })

    it('同一文件更新保留展开状态，切换文件或恢复可折叠时按行数预览', async () => {
        const wrapper = mount(CodeBlock, { props: { code: multilineCode, maxLines: 2, filename: 'before.js' } })
        const button = () => wrapper.get('[aria-expanded]')
        await button().trigger('click')
        await wrapper.setProps({ code: multilineCode + '\nline6' })
        expect(button().attributes('aria-expanded')).toBe('true')
        await wrapper.setProps({ filename: 'after.js' })
        expect(button().attributes('aria-expanded')).toBe('false')
        await button().trigger('click')
        await wrapper.setProps({ code: 'ready' })
        expect(wrapper.find('[aria-expanded]').exists()).toBe(false)
        await wrapper.setProps({ code: multilineCode })
        expect(button().attributes('aria-expanded')).toBe('false')
    })

    it('自定义插槽接收当前可见的源码', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 2 },
            slots: { default: ({ code }: { code: string }) => h('span', code) },
        })
        expect(wrapper.get('code span').element.textContent).toBe('line1\nline2')
        await wrapper.get('[aria-expanded]').trigger('click')
        expect(wrapper.get('code span').element.textContent).toBe(multilineCode)
    })

    it('does not show toggle button when maxLines is not set', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode },
        })
        const toggleContainer = wrapper.find('button[aria-expanded]')
        expect(toggleContainer.exists()).toBe(false)
    })

    it('does not show toggle button when lines <= maxLines', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'line1\nline2\nline3', maxLines: 5 },
        })
        const toggleContainer = wrapper.find('button[aria-expanded]')
        expect(toggleContainer.exists()).toBe(false)
    })

    it('shows expand button when lines > maxLines', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3 },
        })
        const toggleContainer = wrapper.find('button[aria-expanded]')
        expect(toggleContainer.exists()).toBe(true)
        expect(toggleContainer.get('.col-start-1:not(.invisible)').text()).toBe('展开')
    })

    it('clips code area with maxHeight when collapsed', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3 },
        })
        const pre = wrapper.find('pre')
        const style = pre.attributes('style') || ''
        expect(style).toContain('max-height')
        expect(style).toContain('overflow: hidden')
    })

    it('uses one line height for code, line numbers, and the requested visible line count', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: 'line1\nline2\nline3\nline4', maxLines: 3, showLineNumbers: true },
        })
        const pre = wrapper.find('pre')
        const lineNumbers = wrapper.find('[class*="border-r-3"]')
        const expectedLineHeight = `${CODE_BLOCK_LINE_HEIGHT_REM}rem`
        const expectedMaxHeight = `${3 * CODE_BLOCK_LINE_HEIGHT_REM}rem`

        expect(pre.find('code').attributes('style')).toContain(`line-height: ${expectedLineHeight}`)
        expect(pre.attributes('style')).toContain(`line-height: ${expectedLineHeight}`)
        expect(pre.attributes('style')).toContain(`max-height: ${expectedMaxHeight}`)
        expect(lineNumbers.attributes('style')).toContain(`line-height: ${expectedLineHeight}`)
        expect(lineNumbers.attributes('style')).toContain(`max-height: ${expectedMaxHeight}`)
    })

    it('removes clip style when expanded', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3 },
        })
        const toggleButton = wrapper.find('button[aria-expanded]')
        await toggleButton.trigger('click')

        const pre = wrapper.find('pre')
        const style = pre.attributes('style') || ''
        expect(style).not.toContain('max-height')
    })

    it('changes button text to collapse when expanded', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3 },
        })
        const toggleButton = wrapper.find('button[aria-expanded]')
        expect(toggleButton.get('.col-start-1:not(.invisible)').text()).toBe('展开')
        await toggleButton.trigger('click')
        expect(toggleButton.get('.col-start-1:not(.invisible)').text()).toBe('收起')
    })

    it('sets aria-expanded false when collapsed', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3 },
        })
        const toggleButton = wrapper.find('button[aria-expanded]')
        expect(toggleButton.attributes('aria-expanded')).toBe('false')
    })

    it('sets aria-expanded true when expanded', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3 },
        })
        const toggleButton = wrapper.find('button[aria-expanded]')
        await toggleButton.trigger('click')
        expect(toggleButton.attributes('aria-expanded')).toBe('true')
    })

    it('clips line numbers column when collapsed', () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3, showLineNumbers: true },
        })
        const lineNumbersCol = wrapper.find('[class*="border-r-3"]')
        const style = lineNumbersCol.attributes('style') || ''
        expect(style).toContain('max-height')
    })

    it('collapses again when toggle clicked twice', async () => {
        const wrapper = mount(CodeBlock, {
            props: { code: multilineCode, maxLines: 3 },
        })
        const toggleButton = wrapper.find('button[aria-expanded]')

        await toggleButton.trigger('click')
        expect(toggleButton.get('.col-start-1:not(.invisible)').text()).toBe('收起')

        await toggleButton.trigger('click')
        expect(toggleButton.get('.col-start-1:not(.invisible)').text()).toBe('展开')

        const pre = wrapper.find('pre')
        const style = pre.attributes('style') || ''
        expect(style).toContain('max-height')
    })
})
