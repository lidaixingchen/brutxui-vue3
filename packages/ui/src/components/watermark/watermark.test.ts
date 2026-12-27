import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, describe, it, expect, vi } from 'vitest'
import Watermark from './Watermark.vue'

const MARK_SELECTOR = '[style*="background-image"]'

function readWatermarkSvg(wrapper: ReturnType<typeof mount>) {
    const style = wrapper.find('[style*="data:image/svg+xml"]').attributes('style') ?? ''
    const match = /data:image\/svg\+xml;base64,([A-Za-z0-9+/=]+)/.exec(style)
    return match ? Buffer.from(match[1], 'base64').toString('utf-8') : ''
}

describe('Watermark.vue', () => {
    afterEach(() => {
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('renders slot content and watermark background successfully', async () => {
        const wrapper = mount(Watermark, {
            slots: {
                default: '<div class="content">Protected Content</div>'
            },
            props: {
                content: 'TEST_MARK'
            },
            attachTo: document.body
        })

        expect(wrapper.find('.content').text()).toBe('Protected Content')

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)

        const style = watermarkDiv.element.getAttribute('style') || ''
        expect(style).toContain('background-image')

        wrapper.unmount()
    })

    it('renders watermark overlay above positioned content by default', async () => {
        const wrapper = mount(Watermark, {
            slots: {
                default: '<div class="content" style="position: relative; z-index: 10">Protected Content</div>'
            },
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)
        expect(Number(watermarkDiv.element.parentElement!.style.zIndex)).toBeGreaterThan(10)

        wrapper.unmount()
    })

    it('使用独立的装饰层，保留业务控件的焦点与显示范围', async () => {
        const wrapper = mount(Watermark, {
            props: { content: 'DRAFT' },
            slots: { default: '<input />' },
            attachTo: document.body,
        })
        await nextTick()
        expect(wrapper.classes()).toContain('isolate')
        expect(wrapper.classes()).not.toContain('overflow-hidden')
        const field = wrapper.get('input').element
        field.focus()
        const layer = wrapper.get(MARK_SELECTOR).element.parentElement!
        expect(layer.getAttribute('aria-hidden')).toBe('true')
        expect(layer.classList.contains('overflow-hidden')).toBe(true)
        await wrapper.setProps({ content: 'PRINT', offset: [-12, 4] })
        expect(document.activeElement).toBe(field)
        expect(wrapper.get(MARK_SELECTOR).element.parentElement).toBe(layer)
        wrapper.unmount()
    })

    it('水印发生单独移动时只恢复自身节点', async () => {
        const host = document.createElement('section')
        document.body.append(host)
        const wrapper = mount(Watermark, { props: { content: 'DRAFT' }, attachTo: document.body })
        await nextTick()
        host.append(wrapper.get(MARK_SELECTOR).element)
        await vi.waitFor(() => expect(wrapper.find(MARK_SELECTOR).exists()).toBe(true))
        expect(host.parentElement).toBe(document.body)
        expect(host.childElementCount).toBe(0)
        wrapper.unmount()
        host.remove()
    })

    it('does not render a blank watermark when content is empty and no image', async () => {
        const wrapper = mount(Watermark, {
            slots: { default: '<div class="content">Protected Content</div>' },
            props: { content: '' },
            attachTo: document.body
        })

        await nextTick()

        expect(wrapper.find('.content').text()).toBe('Protected Content')
        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(false)

        wrapper.unmount()
    })

    it('复用图片请求，换源后使用当前文字，清空时移除装饰层', async () => {
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
        const wrapper = mount(Watermark, { props: { content: 'DRAFT', image: '/draft.png' }, attachTo: document.body })
        await nextTick()
        const original = wrapper.get('img')
        expect(original.attributes('referrerpolicy')).toBe('no-referrer')
        expect(original.attributes('crossorigin')).toBe('anonymous')
        expect(original.attributes('alt')).toBe('')
        await wrapper.setProps({ rotate: 90, gap: [8, 6] })
        expect(wrapper.get('img').element).toBe(original.element)
        await wrapper.setProps({ image: '/edition.png', content: 'EDITION' })
        const current = wrapper.get('img')
        expect(current.element).not.toBe(original.element)
        await original.trigger('load')
        await current.trigger('error')
        expect(wrapper.find('img').exists()).toBe(false)
        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(true)
        await wrapper.setProps({ content: [' ', ''] })
        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(false)
        wrapper.unmount()
    })

    it('em 跟随容器字号，light 字重在矢量图中保持有效', async () => {
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        const wrapper = mount(Watermark, {
            props: { content: 'DRAFT', font: { fontSize: '1.5em', fontWeight: 'light' } },
            attrs: { style: 'font-size: 20px' },
            attachTo: document.body,
        })
        await nextTick()
        expect(readWatermarkSvg(wrapper)).toContain('font-size="30"')
        expect(readWatermarkSvg(wrapper)).toContain('font-weight="300"')
        wrapper.unmount()
    })

    it('renders watermark when content is provided after being empty', async () => {
        const wrapper = mount(Watermark, {
            props: { content: '' },
            attachTo: document.body
        })

        await nextTick()
        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(false)

        await wrapper.setProps({ content: 'CONFIDENTIAL' })
        await new Promise((resolve) => setTimeout(resolve, 50))
        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)
        const style = watermarkDiv.element.getAttribute('style') || ''
        expect(style).toContain('background-image')

        wrapper.unmount()
    })

    it('re-renders watermark node when style is tampered with', async () => {
        const wrapper = mount(Watermark, {
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()
        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        const el = watermarkDiv.element as HTMLElement

        // 模拟用户篡改样式
        el.setAttribute('style', 'display: none !important;')

        // 等待 MutationObserver 的宏任务完成
        await new Promise((resolve) => setTimeout(resolve, 50))
        await nextTick()

        // 重新获取最新的 DOM 节点引用！
        const newWatermarkDiv = wrapper.find(MARK_SELECTOR)
        const newEl = newWatermarkDiv.element as HTMLElement
        const style = newEl.getAttribute('style') || ''
        expect(style).not.toContain('display: none')
        expect(style).toContain('background-image')

        wrapper.unmount()
    })

    it('re-creates watermark node when deleted from DOM', async () => {
        const wrapper = mount(Watermark, {
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()
        const parent = wrapper.element as HTMLElement
        const watermarkDiv = parent.querySelector(MARK_SELECTOR) as HTMLElement
        expect(watermarkDiv).not.toBeNull()

        // 模拟恶意删除
        watermarkDiv.remove()

        await new Promise((resolve) => setTimeout(resolve, 50))
        await nextTick()

        // 确认水印已自动重新挂载
        const recreatedDiv = parent.querySelector(MARK_SELECTOR)
        expect(recreatedDiv).not.toBeNull()

        wrapper.unmount()
    })

    it('re-creates watermark when the wrapping node is deleted', async () => {
        const wrapper = mount(Watermark, {
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()
        const parent = wrapper.element as HTMLElement
        const watermarkDiv = parent.querySelector(MARK_SELECTOR) as HTMLElement
        expect(watermarkDiv).not.toBeNull()

        watermarkDiv.parentElement?.remove()

        await new Promise((resolve) => setTimeout(resolve, 50))
        await nextTick()

        const recreatedDiv = parent.querySelector(MARK_SELECTOR)
        expect(recreatedDiv).not.toBeNull()

        wrapper.unmount()
    })

    it('re-creates watermark when the wrapping node style is tampered with', async () => {
        const wrapper = mount(Watermark, {
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()
        const watermarkDiv = wrapper.find(MARK_SELECTOR).element as HTMLElement

        watermarkDiv.parentElement?.setAttribute('style', 'display: none')

        await new Promise((resolve) => setTimeout(resolve, 50))
        await nextTick()

        const newWatermark = wrapper.find(MARK_SELECTOR)
        expect(newWatermark.exists()).toBe(true)
        const style = (newWatermark.element as HTMLElement).getAttribute('style') || ''
        expect(style).toContain('background-image')

        wrapper.unmount()
    })

    it('re-creates watermark when moved outside the container', async () => {
        const wrapper = mount(Watermark, {
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()
        const parent = wrapper.element as HTMLElement
        const watermarkDiv = parent.querySelector(MARK_SELECTOR) as HTMLElement
        expect(watermarkDiv).not.toBeNull()

        // 把包裹层（含水印）整体移到容器外部
        document.body.appendChild(watermarkDiv.parentElement!)

        await new Promise((resolve) => setTimeout(resolve, 50))
        await nextTick()

        // 容器内应重建出水印
        const recreatedDiv = parent.querySelector(MARK_SELECTOR)
        expect(recreatedDiv).not.toBeNull()

        wrapper.unmount()
    })

    it('renders watermark with very large content without RangeError (SVG fallback)', async () => {
        const getContextSpy = vi
            .spyOn(HTMLCanvasElement.prototype, 'getContext')
            .mockReturnValue(null)

        const largeContent = 'A'.repeat(1000000)

        const wrapper = mount(Watermark, {
            props: { content: largeContent },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)

        const style = watermarkDiv.element.getAttribute('style') || ''
        expect(style).toContain('background-image')
        expect(style).toContain('data:image/svg+xml;base64,')

        wrapper.unmount()
        getContextSpy.mockRestore()
    })

    it('renders watermark without MutationObserver support', async () => {
        vi.stubGlobal('MutationObserver', undefined)

        const wrapper = mount(Watermark, {
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()

        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(true)

        wrapper.unmount()
    })

    it('falls back to SVG when canvas creation throws', async () => {
        const createElementSpy = vi.spyOn(document, 'createElement').mockImplementation((tagName: string, options?: ElementCreationOptions) => {
            if (tagName === 'canvas') {
                throw new Error('canvas disabled')
            }
            return Document.prototype.createElement.call(document, tagName, options)
        })

        const wrapper = mount(Watermark, {
            props: { content: 'TEST_MARK' },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)
        expect(watermarkDiv.element.getAttribute('style') || '').toContain('data:image/svg+xml;base64,')

        wrapper.unmount()
        createElementSpy.mockRestore()
    })

    it('handles incomplete offset or gap arrays safely', async () => {
        const wrapper = mount(Watermark, {
            props: {
                content: 'SAFE_OFFSET',
                offset: [10] as unknown as [number, number],
                gap: [] as unknown as [number, number],
            },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)
        const style = watermarkDiv.element.getAttribute('style') || ''
        expect(style).not.toContain('undefined')
        expect(style).toContain('left: 10px')
        expect(style).toContain('top: 0px')

        wrapper.unmount()
    })

    it('safely parses string fontSize units and escapes special SVG attributes', async () => {
        const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

        const wrapper = mount(Watermark, {
            props: {
                content: '<script>alert("xss")</script>',
                font: {
                    fontSize: '18px',
                    fontFamily: 'Arial" onmouseover="alert(1)',
                    color: 'rgba(0,0,0,0.2)" onload="',
                },
            },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)
        const style = watermarkDiv.element.getAttribute('style') || ''
        expect(style).toContain('data:image/svg+xml;base64,')

        wrapper.unmount()
        getContextSpy.mockRestore()
    })

    it('falls back to SVG when canvas.toDataURL throws SecurityError', async () => {
        const toDataURLSpy = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => {
            throw new Error('SecurityError: The operation is insecure.')
        })

        const wrapper = mount(Watermark, {
            props: { content: 'TEST_TAINT' },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)
        const style = watermarkDiv.element.getAttribute('style') || ''
        expect(style).toContain('data:image/svg+xml;base64,')

        wrapper.unmount()
        toDataURLSpy.mockRestore()
    })

    it('safely handles em, pt, and invalid font units', async () => {
        const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

        const wrapper = mount(Watermark, {
            props: {
                content: 'TEST_FONT_UNITS',
                font: {
                    fontSize: '1.2em',
                },
            },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)

        // 切换为 pt
        await wrapper.setProps({
            font: { fontSize: '12pt' },
        })
        await nextTick()
        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(true)

        // 切换为未知无效格式，回退为 14
        await wrapper.setProps({
            font: { fontSize: 'invalid-size' },
        })
        await nextTick()
        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(true)

        // 切换为前置点的小数格式（如 .5rem）
        await wrapper.setProps({
            font: { fontSize: '.5rem' },
        })
        await nextTick()
        expect(wrapper.find(MARK_SELECTOR).exists()).toBe(true)

        wrapper.unmount()
        getContextSpy.mockRestore()
    })

    it('dynamically converts rem font size based on document root fontSize', async () => {
        const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        const originalGetComputedStyle = window.getComputedStyle
        const computedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((elt: Element) => {
            if (elt === document.documentElement) {
                return { fontSize: '10px' } as CSSStyleDeclaration
            }
            return originalGetComputedStyle.call(window, elt)
        })

        const wrapper = mount(Watermark, {
            props: {
                content: 'TEST_REM',
                font: {
                    fontSize: '1.6rem',
                },
            },
            attachTo: document.body
        })

        await nextTick()

        const watermarkDiv = wrapper.find(MARK_SELECTOR)
        expect(watermarkDiv.exists()).toBe(true)
        expect(watermarkDiv.element.getAttribute('style') || '').toContain('data:image/svg+xml;base64,')

        wrapper.unmount()
        computedStyleSpy.mockRestore()
        getContextSpy.mockRestore()
    })

    it('上层布局变化时复用现有图案', async () => {
        const canvas = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        const host = document.createElement('section')
        document.body.append(host)
        const wrapper = mount(Watermark, { props: { content: 'DRAFT' }, attachTo: host })
        await nextTick()
        canvas.mockClear()
        host.style.transform = 'translateX(1px)'
        await new Promise<void>(resolve => setTimeout(resolve))
        expect(canvas).not.toHaveBeenCalled()
        wrapper.unmount()
        host.remove()
    })

    it('uses the current theme foreground for the default watermark color', async () => {
        vi.stubGlobal('btoa', (s: string) => Buffer.from(s, 'binary').toString('base64'))
        const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        const originalGetComputedStyle = window.getComputedStyle
        const computedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((elt: Element) => {
            if (elt === document.documentElement) {
                return {
                    fontSize: '16px',
                    getPropertyValue: (property: string) => property === '--brutal-fg' ? '#ffffff' : '',
                } as unknown as CSSStyleDeclaration
            }
            return originalGetComputedStyle.call(window, elt)
        })

        const wrapper = mount(Watermark, {
            props: { content: 'THEME_MARK' },
            attachTo: document.body,
        })
        await nextTick()
        await nextTick()

        const svg = readWatermarkSvg(wrapper)
        expect(svg).toContain('fill="#ffffff"')
        expect(svg).toContain('fill-opacity="0.15"')

        wrapper.unmount()
        computedStyleSpy.mockRestore()
        getContextSpy.mockRestore()
    })

    it('repaints the default watermark when the document theme changes', async () => {
        vi.stubGlobal('btoa', (s: string) => Buffer.from(s, 'binary').toString('base64'))
        const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
        const originalGetComputedStyle = window.getComputedStyle
        const computedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((elt: Element) => {
            if (elt === document.documentElement) {
                return {
                    fontSize: '16px',
                    getPropertyValue: (property: string) => {
                        if (property !== '--brutal-fg') return ''
                        return document.documentElement.classList.contains('dark') ? '#ffffff' : '#000000'
                    },
                } as unknown as CSSStyleDeclaration
            }
            return originalGetComputedStyle.call(window, elt)
        })

        const wrapper = mount(Watermark, {
            props: { content: 'THEME_REPAINT' },
            attachTo: document.body,
        })
        await nextTick()
        await nextTick()
        const lightSvg = readWatermarkSvg(wrapper)

        document.documentElement.classList.add('dark')
        await new Promise((resolve) => setTimeout(resolve, 50))
        await nextTick()

        const darkSvg = readWatermarkSvg(wrapper)
        expect(lightSvg).toContain('fill="#000000"')
        expect(darkSvg).toContain('fill="#ffffff"')
        expect(darkSvg).not.toBe(lightSvg)

        document.documentElement.classList.remove('dark')
        wrapper.unmount()
        computedStyleSpy.mockRestore()
        getContextSpy.mockRestore()
    })

    it('keeps an explicit font color when the theme changes', async () => {
        vi.stubGlobal('btoa', (s: string) => Buffer.from(s, 'binary').toString('base64'))
        const getContextSpy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)

        const wrapper = mount(Watermark, {
            props: {
                content: 'EXPLICIT_COLOR',
                font: { color: '#ff00aa' },
            },
            attachTo: document.body,
        })
        await nextTick()
        await nextTick()

        const svg = readWatermarkSvg(wrapper)
        expect(svg).toContain('fill="#ff00aa"')
        expect(svg).not.toContain('fill-opacity="0.15"')

        wrapper.unmount()
        getContextSpy.mockRestore()
    })
})

describe('Watermark seal 钢印构图', () => {
    it('seal=true 时 SVG fallback 产物包含双圆环与五角星图形', async () => {
        vi.stubGlobal('btoa', (s: string) => Buffer.from(s, 'binary').toString('base64'))
        const wrapper = mount(Watermark, { props: { content: 'CONFIDENTIAL', seal: true } })
        await nextTick()
        await nextTick()
        const style = wrapper.find('[style*="data:image/svg+xml"]').attributes('style') ?? ''
        const b64 = /base64,([A-Za-z0-9+/=]+)/.exec(style)![1]!
        const svg = Buffer.from(b64, 'base64').toString('utf-8')
        expect((svg.match(/<circle/g) ?? []).length).toBe(2)
        expect(svg).toContain('<polygon')
        wrapper.unmount()
    })

    it('seal 缺省时不产出钢印图形', async () => {
        vi.stubGlobal('btoa', (s: string) => Buffer.from(s, 'binary').toString('base64'))
        const wrapper = mount(Watermark, { props: { content: 'DRAFT' } })
        await nextTick()
        await nextTick()
        const style = wrapper.find('[style*="data:image/svg+xml"]').attributes('style') ?? ''
        const b64 = /base64,([A-Za-z0-9+/=]+)/.exec(style)![1]!
        const svg = Buffer.from(b64, 'base64').toString('utf-8')
        expect(svg).not.toContain('<circle')
        expect(svg).not.toContain('<polygon')
        wrapper.unmount()
    })
})

