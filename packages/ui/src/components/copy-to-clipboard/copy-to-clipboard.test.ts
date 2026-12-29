import { mount } from '@vue/test-utils'
import { vi } from 'vitest'
import CopyToClipboard from './CopyToClipboard.vue'
import { h, nextTick } from 'vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const writeText = vi.fn()
const denied = new Error('Permission denied')

describe('CopyToClipboard', () => {
    beforeEach(() => {
        writeText.mockReset().mockResolvedValue(undefined)
        vi.stubGlobal('navigator', { clipboard: { writeText } })
        vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('renders a button element', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        expect(wrapper.find('button').exists()).toBe(true)
        expect(wrapper.find('button').attributes('type')).toBe('button')
    })

    it('原生描述跟随按钮更新，调用方监听和复制操作各执行一次', async () => {
        const first = vi.fn()
        const second = vi.fn()
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'catalog', 'aria-describedby': 'file' },
            attrs: { onClick: first },
        })
        await nextTick()
        const button = wrapper.get('button')
        expect(button.attributes('aria-describedby')).toBe('file')
        await button.trigger('click')
        expect(first).toHaveBeenCalledOnce()
        expect(writeText).toHaveBeenCalledOnce()

        await wrapper.setProps({ 'aria-describedby': 'chapter', onClick: second })
        expect(button.attributes('aria-describedby')).toBe('chapter')
        await button.trigger('click')
        expect(first).toHaveBeenCalledOnce()
        expect(second).toHaveBeenCalledOnce()
        expect(writeText).toHaveBeenCalledTimes(2)
    })

    it('shows Copy text by default', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Copy')
    })

    it('applies custom class', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello', class: 'custom-class' },
            ...localeProvide,
        })
        expect(wrapper.find('button').classes()).toContain('custom-class')
    })

    it('将图标按钮的名称、描述和监听器传到操作控件，保留独立的状态播报', async () => {
        const click = vi.fn()
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'pnpm add brutx-ui-vue' },
            attrs: {
                id: 'copy-command',
                title: '复制命令',
                'aria-label': '复制命令',
                'aria-describedby': 'command',
                onClick: click,
            },
            slots: { default: () => h('svg', { 'aria-hidden': true }) },
        })
        await nextTick()
        const button = wrapper.get('button')
        expect(button.attributes('id')).toBe('copy-command')
        expect(button.attributes('title')).toBe('复制命令')
        expect(button.attributes('aria-label')).toBe('复制命令')
        expect(button.attributes('aria-describedby')).toBe('command')
        await button.trigger('click')
        expect(click).toHaveBeenCalledTimes(1)
        expect(writeText).toHaveBeenCalledTimes(1)
        const status = wrapper.get('[role="status"]')
        expect(status.attributes('title')).toBeUndefined()
        expect(status.attributes('aria-label')).toBeUndefined()
        expect(status.text()).toBe('已复制')
        wrapper.unmount()
    })

    it('显式禁用期间停止复制，恢复后可以使用相同按钮', async () => {
        const wrapper = mount(CopyToClipboard, { props: { text: '内容', disabled: true } })
        await nextTick()
        const button = wrapper.get('button')
        expect(button.element.disabled).toBe(true)
        button.element.click()
        expect(writeText).not.toHaveBeenCalled()
        await wrapper.setProps({ disabled: false })
        button.element.click()
        expect(writeText).toHaveBeenCalledWith('内容')
        wrapper.unmount()
    })

    it('applies idle variant classes by default', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        const button = wrapper.find('button')
        expect(button.classes()).toContain('bg-brutal-bg')
        expect(button.classes()).toContain('border-3')
        expect(button.classes()).toContain('border-brutal')
        expect(button.classes()).toContain('shadow-brutal')
    })

    it('renders slot content', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            slots: {
                default: '<span>Custom slot</span>',
            },
            ...localeProvide,
        })
        expect(wrapper.text()).toContain('Custom slot')
    })

    it('applies default variant classes', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        const button = wrapper.find('button')
        expect(button.classes()).toContain('bg-brutal-bg')
        expect(button.classes()).toContain('text-brutal-fg')
    })

    it('applies primary variant classes', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello', variant: 'primary' },
            ...localeProvide,
        })
        const button = wrapper.find('button')
        expect(button.classes()).toContain('bg-brutal-primary')
        expect(button.classes()).toContain('text-brutal-primary-foreground')
    })

    it('applies outline variant classes', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello', variant: 'outline' },
            ...localeProvide,
        })
        const button = wrapper.find('button')
        expect(button.classes()).toContain('bg-transparent')
        expect(button.classes()).toContain('text-brutal-fg')
    })

    it('applies sm size classes', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello', size: 'sm' },
            ...localeProvide,
        })
        expect(wrapper.find('button').classes()).toContain('min-h-9')
    })

    it('applies default size classes', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        expect(wrapper.find('button').classes()).toContain('min-h-11')
    })

    it('applies lg size classes', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello', size: 'lg' },
            ...localeProvide,
        })
        expect(wrapper.find('button').classes()).toContain('min-h-14')
    })

    it('uses success text, colors, and pressed styles after a successful copy', async () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello', variant: 'primary' },
            ...localeProvide,
        })
        await nextTick()
        const button = wrapper.get('button')
        await button.trigger('click')
        await nextTick()
        expect(button.text()).toBe('Copied')
        expect(button.classes()).toContain('bg-brutal-success')
        expect(button.classes()).toContain('text-brutal-success-foreground')
        expect(button.classes()).not.toContain('bg-brutal-primary')
        expect(button.classes()).toContain('transition-none')
        expect(button.classes()).not.toContain('transition-all')
        expect(wrapper.get('[role="status"]').text()).toBe('Copied')
        wrapper.unmount()
    })

    it('shows failure feedback and switches to success after the next successful copy', async () => {
        writeText.mockRejectedValueOnce(denied)
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        await nextTick()
        const button = wrapper.get('button')
        const status = wrapper.get('[role="status"]')
        await button.trigger('click')
        await nextTick()
        expect(button.text()).toBe('Copy failed')
        expect(button.classes()).toContain('bg-brutal-destructive')
        expect(status.text()).toBe('Copy failed')

        await button.trigger('click')
        await nextTick()
        expect(button.text()).toBe('Copied')
        expect(button.classes()).toContain('bg-brutal-success')
        expect(status.text()).toBe('Copied')
        wrapper.unmount()
    })

    it('shares mutually exclusive feedback across the slot, styles, and status announcement', async () => {
        vi.useFakeTimers()
        writeText.mockResolvedValueOnce(undefined).mockRejectedValueOnce(denied)

        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            slots: {
                default: ({ copied, failed }) => h('span', `slot:${copied}:${failed}`),
            },
            ...localeProvide,
        })
        await nextTick()
        const button = wrapper.get('button')
        const status = wrapper.get('[role="status"]')
        const failureDuration = 150

        try {
            await button.trigger('click')
            await nextTick()
            expect(button.text()).toBe('slot:true:false')
            expect(status.text()).toBe('Copied')

            await wrapper.setProps({ duration: failureDuration })
            await button.trigger('click')
            await nextTick()
            expect(button.text()).toBe('slot:false:true')
            expect(button.classes()).toContain('bg-brutal-destructive')
            expect(status.text()).toBe('Copy failed')

            await vi.advanceTimersByTimeAsync(failureDuration)
            expect(button.text()).toBe('slot:false:false')
            expect(button.classes()).toContain('bg-brutal-bg')
            expect(status.text()).toBe('')
        } finally {
            wrapper.unmount()
            vi.useRealTimers()
        }
    })

    it('renders a visually-hidden live region for copy status', () => {
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        const status = wrapper.find('[role="status"]')
        expect(status.exists()).toBe(true)
        expect(status.classes()).toContain('sr-only')
    })

    it('切换文本时清空已完成的反馈，并保留原按钮', async () => {
        const wrapper = mount(CopyToClipboard, { props: { text: '第一段' } })
        await nextTick()
        const button = wrapper.get('button')
        await button.trigger('click')
        await nextTick()
        expect(button.text()).toBe('已复制')
        await wrapper.setProps({ text: '第二段' })
        expect(wrapper.get('button').element).toBe(button.element)
        expect(button.text()).toBe('复制')
        expect(wrapper.get('[role="status"]').text()).toBe('')
        await button.trigger('click')
        expect(writeText).toHaveBeenLastCalledWith('第二段')
        wrapper.unmount()
    })

    it('更换文本后忽略前一次迟到的结果，切回原文仍保持空闲', async () => {
        let finish!: () => void
        const pending = new Promise<void>(resolve => { finish = resolve })
        writeText.mockReturnValueOnce(pending)
        const wrapper = mount(CopyToClipboard, {
            props: { text: '第一段' },
            slots: { default: ({ copied, failed }) => h('span', `${copied}:${failed}`) },
        })
        await nextTick()
        const button = wrapper.get('button')
        await button.trigger('click')
        expect(writeText).toHaveBeenCalledWith('第一段')
        await wrapper.setProps({ text: '第二段' })
        await wrapper.setProps({ text: '第一段' })
        finish()
        await pending
        await nextTick()
        expect(button.text()).toBe('false:false')
        expect(button.classes()).toContain('bg-brutal-bg')
        expect(wrapper.get('[role="status"]').text()).toBe('')
        wrapper.unmount()
    })

    it('has disabled attribute when clipboard not supported', async () => {
        vi.stubGlobal('navigator', {})
        const wrapper = mount(CopyToClipboard, {
            props: { text: 'hello' },
            ...localeProvide,
        })
        await nextTick()
        expect(wrapper.get('button').attributes('disabled')).toBeDefined()
    })
})
