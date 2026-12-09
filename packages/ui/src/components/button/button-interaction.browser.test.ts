import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick, reactive } from 'vue'
import { mount } from '@/test/browser-mount'
import Button from './Button.vue'

describe('Button 键盘激活', () => {
    it('原生按钮在挂载当下即可响应点击', async () => {
        await nextTick()
        const attachedAt = Date.now()
        const now = vi.spyOn(Date, 'now').mockReturnValue(attachedAt)
        const clicked = vi.fn()
        const wrapper = mount(Button, { props: { onClick: clicked } })
        try {
            const button = wrapper.element as HTMLButtonElement
            button.click()
            expect(clicked).toHaveBeenCalledTimes(1)
        } finally {
            now.mockRestore()
            wrapper.unmount()
        }
    })

    it.each([
        { disabled: true, loading: false, state: '禁用' },
        { disabled: false, loading: true, state: '加载中' },
    ])('拦截 $state asChild 链接的点击，恢复后触发根和插槽监听器', async ({ disabled, loading }) => {
        const rootClick = vi.fn<(event: MouseEvent) => void>()
        const slotClick = vi.fn<(event: MouseEvent) => void>()
        const capturedClick = vi.fn()
        const originalHash = location.hash
        const state = reactive({ disabled, loading })
        const wrapper = mount({
            render: () => h('div', h(Button, {
                asChild: true,
                disabled: state.disabled,
                loading: state.loading,
                onClick: rootClick,
            }, {
                default: () => h('a', {
                    href: '#button-interaction',
                    onClick: slotClick,
                    onClickCapture: capturedClick,
                }, '继续'),
            })),
        })
        try {
            const link = wrapper.element.querySelector('a')!
            link.focus()
            expect(document.activeElement).toBe(link)
            await userEvent.keyboard('{Enter}')

            expect(rootClick).not.toHaveBeenCalled()
            expect(slotClick).not.toHaveBeenCalled()
            expect(capturedClick).not.toHaveBeenCalled()
            expect(location.hash).toBe(originalHash)
            expect(link.getAttribute('aria-disabled')).toBe('true')
            expect(link.hasAttribute('disabled')).toBe(false)

            state.disabled = false
            state.loading = false
            await nextTick()

            const enabledLink = wrapper.element.querySelector('a')!
            enabledLink.focus()
            await userEvent.keyboard('{Enter}')

            expect(enabledLink.hasAttribute('aria-disabled')).toBe(false)
            expect(rootClick).toHaveBeenCalledTimes(1)
            expect(slotClick).toHaveBeenCalledTimes(1)
            expect(capturedClick).toHaveBeenCalledTimes(1)
            expect(rootClick.mock.calls[0][0].isTrusted).toBe(true)
            expect(slotClick.mock.calls[0][0].isTrusted).toBe(true)
        } finally {
            wrapper.unmount()
            if (location.hash !== originalHash) {
                history.replaceState(history.state, '', `${location.pathname}${location.search}${originalHash}`)
            }
        }
    })

    it('由原生 disabled 禁止按钮聚焦和键盘激活', async () => {
        const clicked = vi.fn()
        const wrapper = mount(Button, { props: { disabled: true, onClick: clicked } })
        try {
            const button = wrapper.element as HTMLButtonElement
            expect(button.disabled).toBe(true)
            expect(button.hasAttribute('aria-disabled')).toBe(false)
            button.focus()
            expect(document.activeElement).not.toBe(button)
            await userEvent.keyboard('{Enter}')
            expect(clicked).not.toHaveBeenCalled()
        } finally {
            wrapper.unmount()
        }
    })
})
