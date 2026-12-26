import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import TimePicker from './TimePicker.vue'

const NARROW_WIDTH = 218
const DEFAULT_WIDTH = 320
const LANDSCAPE = { width: 640, height: 320 }
const LARGE_FONT = '24px'
const NORMAL_FONT = '16px'
const INITIAL_TIME = new Date(2026, 0, 1, 23, 58, 57)
const SEGMENTS = ['23', '58', '57']
const originalFont = document.documentElement.style.fontSize
let wrapper: ReturnType<typeof mount> | undefined
let originalViewport: { width: number; height: number } | undefined

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    document.documentElement.style.fontSize = originalFont
    if (originalViewport) {
        await page.viewport(originalViewport.width, originalViewport.height)
        originalViewport = undefined
    }
})

function mountClock(dir: 'ltr' | 'rtl', embedded: boolean) {
    const time = ref<Date | null>(INITIAL_TIME)
    wrapper = mount({
        render: () => h('div', { dir, style: { width: `${NARROW_WIDTH}px` } }, [
            h(TimePicker, {
                modelValue: time.value,
                'onUpdate:modelValue': (value: Date | null) => { time.value = value },
                showSeconds: true,
                embedded,
            }),
        ]),
    })
    return wrapper.element as HTMLElement
}

describe('TimePicker 窄栏排版', () => {
    it('横屏居中打开时间列表时，边框和首尾读数都留在视口内', async () => {
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(LANDSCAPE.width, LANDSCAPE.height)
        document.documentElement.style.fontSize = LARGE_FONT
        const host = mountClock('ltr', false)
        Object.assign(host.style, { position: 'fixed', top: '50%', transform: 'translateY(-50%)' })
        const hours = page.getByRole('combobox', { name: '时' })
        hours.element().focus()
        await userEvent.keyboard('{Enter}')
        const listbox = page.getByRole('listbox')
        async function expectVisibleOption(value: string) {
            const option = page.getByRole('option', { name: value })
            await expect.element(option).toHaveFocus()
            await expect.poll(() => {
                const panel = listbox.element()
                const box = panel.getBoundingClientRect()
                const viewport = panel.querySelector('[data-reka-select-viewport]')!.getBoundingClientRect()
                const row = option.element().getBoundingClientRect()
                return Math.max(-box.top, box.bottom - innerHeight, viewport.top - row.top, row.bottom - viewport.bottom)
            }).toBeLessThanOrEqual(0)
        }
        await expectVisibleOption(SEGMENTS[0])
        await userEvent.keyboard('{Home}')
        await expectVisibleOption('00')
        await userEvent.keyboard('{Enter}')
        await expect.element(hours).toHaveTextContent('00')
        await expect.element(hours).toHaveFocus()
    })

    it.each(['ltr', 'rtl'] as const)('%s 放大字号后时分秒保留完整读数与下拉箭头', async dir => {
        const host = mountClock(dir, false)
        document.documentElement.style.fontSize = LARGE_FONT
        const controls = host.querySelectorAll<HTMLButtonElement>('[role="combobox"]')
        await expect.element(controls[0]).toHaveTextContent(SEGMENTS[0])
        expect(controls).toHaveLength(SEGMENTS.length)
        const group = host.querySelector<HTMLElement>('[role="group"]')!
        expect(group.getBoundingClientRect().width).toBeLessThanOrEqual(host.clientWidth)
        expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth)
        for (const [index, control] of controls.entries()) {
            const digits = control.querySelector('span')!
            const icon = control.querySelector('svg')!.getBoundingClientRect()
            const frame = control.getBoundingClientRect()
            const text = digits.getBoundingClientRect()
            expect(digits.textContent).toBe(SEGMENTS[index])
            expect(digits.scrollWidth).toBeLessThanOrEqual(digits.clientWidth)
            expect(icon.width).toBeGreaterThan(0)
            expect(icon.left).toBeGreaterThanOrEqual(frame.left)
            expect(icon.right).toBeLessThanOrEqual(frame.right)
            expect(Math.max(icon.left, text.left)).toBeGreaterThanOrEqual(Math.min(icon.right, text.right))
        }
        host.style.width = `${DEFAULT_WIDTH}px`
        document.documentElement.style.fontSize = NORMAL_FONT
        expect(group.getBoundingClientRect().width).toBeLessThan(host.clientWidth)
    })

    it('嵌入时在窄栏中用键盘选择秒数并返回原字段', async () => {
        document.documentElement.style.fontSize = LARGE_FONT
        const host = mountClock('ltr', true)
        const seconds = page.getByRole('combobox', { name: '秒' })
        await expect.element(seconds).toHaveTextContent(SEGMENTS[2])
        expect(host.scrollWidth).toBeLessThanOrEqual(host.clientWidth)
        seconds.element().focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: '57' })).toHaveFocus()
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(page.getByRole('option', { name: '58' })).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        await expect.element(seconds).toHaveTextContent('58')
        await expect.element(seconds).toHaveFocus()
    })
})
