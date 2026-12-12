import { describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { provideTheme } from '@/composables/useTheme'
import { mount } from '@/test/browser-mount'
import ColorModeSwitcher from './ColorModeSwitcher.vue'

describe('ColorModeSwitcher 系统主题', () => {
    it.each(['button', 'icon'] as const)('在 %s 模式用键盘从实际主题开始切换', async display => {
        const host = document.createElement('div')
        document.body.append(host)
        const systemIsDark = window.matchMedia('(prefers-color-scheme: dark)').matches
        const initialLabel = systemIsDark ? '深色' : '浅色'
        const alternateLabel = systemIsDark ? '浅色' : '深色'
        const alternateMode = systemIsDark ? 'light' : 'dark'
        const initialMode = systemIsDark ? 'dark' : 'light'
        const state = { colorMode: 'system' }
        const wrapper = mount(defineComponent({
            setup() {
                const { colorMode } = provideTheme({ target: host, defaultColorMode: 'system' })
                return () => {
                    state.colorMode = colorMode.value
                    return h(ColorModeSwitcher, { display, showSystem: false })
                }
            },
        }), { attachTo: host })
        try {
            const button = page.getByRole('button')
            await expect.element(button).toHaveAccessibleName(new RegExp(initialLabel))
            expect(state.colorMode).toBe('system')
            expect(host.classList.contains('dark')).toBe(systemIsDark)
            host.tabIndex = -1
            host.focus()
            await userEvent.tab()
            await expect.element(button).toHaveFocus()

            await userEvent.keyboard('{Enter}')
            await expect.element(button).toHaveAccessibleName(new RegExp(alternateLabel))
            expect(state.colorMode).toBe(alternateMode)
            expect(host.classList.contains('dark')).toBe(!systemIsDark)

            await userEvent.keyboard(' ')
            await expect.element(button).toHaveAccessibleName(new RegExp(initialLabel))
            expect(state.colorMode).toBe(initialMode)
            expect(host.classList.contains('dark')).toBe(systemIsDark)
        } finally {
            wrapper.unmount()
            host.remove()
        }
    })
})
