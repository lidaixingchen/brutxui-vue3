import { describe, expect, it, onTestFinished } from 'vitest'
import { page } from 'vitest/browser'
import { defineComponent, h } from 'vue'
import { mount } from '@/test/browser-mount'
import CopyToClipboard from './CopyToClipboard.vue'
import '../../../dist/styles.css'

const NARROW_WIDTH = '8rem'
const COMMAND = 'BrutxConfigurationOptions'

describe('复制按钮排版', () => {
    it.each(['sm', 'default', 'lg'] as const)('%s 长插槽内容在窄栏内完整换行', size => {
        const mounted = mount(defineComponent(() => () => h('div', { style: { width: NARROW_WIDTH } }, [
            h(CopyToClipboard, { text: COMMAND, size }, () => h('span', COMMAND)),
        ])))
        onTestFinished(mounted.unmount)
        const button = page.getByRole('button', { name: COMMAND }).element()
        const bounds = button.getBoundingClientRect()
        const text = page.getByText(COMMAND).element().getBoundingClientRect()
        expect(bounds.width).toBeLessThanOrEqual(button.parentElement!.clientWidth)
        expect(text.top).toBeGreaterThan(bounds.top)
        expect(text.bottom).toBeLessThan(bounds.bottom)
        expect(button.scrollWidth).toBe(button.clientWidth)
        expect(button.scrollHeight).toBe(button.clientHeight)
    })

    it('窄栏中的图标保持方形并完整落在边框内', () => {
        const mounted = mount(defineComponent(() => () => h('div', { style: { width: NARROW_WIDTH } }, [
            h(CopyToClipboard, { text: COMMAND, size: 'lg', iconSize: '2xl' }),
        ])))
        onTestFinished(mounted.unmount)
        const button = page.getByRole('button').element()
        const icon = button.querySelector('svg')!.getBoundingClientRect()
        expect(icon.width).toBe(icon.height)
        expect(icon.top).toBeGreaterThan(button.getBoundingClientRect().top)
        expect(button.scrollHeight).toBe(button.clientHeight)
    })
})
