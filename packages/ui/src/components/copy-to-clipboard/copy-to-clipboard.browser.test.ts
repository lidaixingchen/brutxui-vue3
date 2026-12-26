import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { page } from 'vitest/browser'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import { mount } from '@/test/browser-mount'
import { renderToStringChecked, withSsrDiagnostics } from '@/test/ssr-render'
import CopyToClipboard from './CopyToClipboard.vue'
import '../../../dist/styles.css'

const NARROW_WIDTH = '8rem'
const COMMAND = 'BrutxConfigurationOptions'

it('水合后按浏览器能力启用复制入口，保留显式禁用的按钮', async () => {
    const Root = defineComponent(() => () => h('div', [
        h(CopyToClipboard, { text: COMMAND }),
        h(CopyToClipboard, { text: COMMAND, disabled: true }),
    ]))
    const host = document.createElement('div')
    vi.stubGlobal('navigator', {})
    try {
        host.innerHTML = await renderToStringChecked(createSSRApp(Root))
    } finally {
        vi.unstubAllGlobals()
    }
    document.body.appendChild(host)
    const app = createSSRApp(Root)
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined)
    try {
        const [button, disabled] = host.querySelectorAll('button')
        expect(button.disabled).toBe(true)
        await withSsrDiagnostics([app], async () => {
            app.mount(host)
            await nextTick()
        })
        expect(host.querySelector('button')).toBe(button)
        expect(button.disabled).toBe(false)
        expect(disabled.disabled).toBe(true)
        button.click()
        expect(write).toHaveBeenCalledWith(COMMAND)
    } finally {
        app.unmount()
        host.remove()
        write.mockRestore()
    }
})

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
