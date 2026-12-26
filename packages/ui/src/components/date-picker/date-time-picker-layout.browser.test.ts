import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@/test/browser-mount'
import { recordResizeObserverErrors } from '@/test/resize-observer-errors'
import '../../../dist/styles.css'
import DateTimePicker from './DateTimePicker.vue'

const VIEWPORT_HEIGHT = 844
const TRIGGER_TOP = 400
const SIX_WEEK_MONTH = new Date(2026, 7, 1)
const LAST_WEEK_DATE = new Date(2026, 4, 29)
const VIEWPORT_WIDTHS = [390, 320] as const
const SHORT_VIEWPORTS = [
    { width: 740, height: 320 },
    { width: 320, height: 340 },
]
let wrapper: ReturnType<typeof mount> | null = null
let originalViewport: { width: number; height: number } | null = null

beforeAll(() => {
    // 通过实际命中位置验证滚动后的日期和时间栏。
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(async () => {
    wrapper?.unmount()
    wrapper = null
    if (originalViewport) {
        await page.viewport(originalViewport.width, originalViewport.height)
        originalViewport = null
    }
})

describe('DateTimePicker available height', () => {
    it.each(SHORT_VIEWPORTS)('在 $width × $height 首次聚焦到月末时露出选中日', async ({ width, height }) => {
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(width, height)
        wrapper = mount(DateTimePicker, { props: { modelValue: LAST_WEEK_DATE } })
        const trigger = page.getByRole('combobox').element() as HTMLElement
        trigger.focus()
        await userEvent.keyboard('[Enter]')
        await expect.poll(() => {
            const target = document.querySelector<HTMLElement>('.vc-day.in-month .vc-day-content:focus')
            if (!target) return
            const { x, y, width, height } = target.getBoundingClientRect()
            const hit = document.elementFromPoint(x + width / 2, y + height / 2)
            return target.contains(hit) ? target.textContent : undefined
        }).toBe(String(LAST_WEEK_DATE.getDate()))
    })

    it.each(SHORT_VIEWPORTS)('视口为 $width × $height 时可选择日期、操作时间并确认', async ({ width, height }) => {
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(width, height)
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { position: 'fixed', insetInline: '1rem', top: '50%', transform: 'translateY(-50%)' } }, [
                h(DateTimePicker, { showSeconds: true, clearable: true }),
            ]),
        }))
        const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
        await userEvent.click(trigger)
        await expect.poll(() => document.querySelector('.z-popover .vc-day')).not.toBeNull()
        await Promise.allSettled(document.getAnimations()
            .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
            .map(animation => animation.finished))
        const content = document.querySelector<HTMLElement>('.z-popover')!
        const calendar = content.querySelector<HTMLElement>('.brutx-calendar')!
        const day = calendar.querySelector<HTMLElement>('.vc-day.in-month .vc-day-content')!
        const confirm = page.getByRole('button', { name: '确认' })
        const confirmBox = confirm.element().getBoundingClientRect()
        expect(confirmBox.bottom).toBeLessThanOrEqual(height)
        expect(document.elementFromPoint(confirmBox.x + confirmBox.width / 2, confirmBox.y + confirmBox.height / 2)).toBe(confirm.element())
        expect(calendar.clientHeight).toBeGreaterThan(day.offsetHeight)
        await userEvent.click(day)
        const resizeErrors = recordResizeObserverErrors()
        const hour = content.querySelector<HTMLElement>('[role="combobox"]')!
        await userEvent.click(hour)
        await expect.element(page.getByRole('listbox')).toBeVisible()
        await userEvent.keyboard('{Escape}')
        await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
        expect(resizeErrors).toEqual([])
        await userEvent.click(confirm)
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    it.each(VIEWPORT_WIDTHS)('keeps the frame and confirmation visible in a %ipx viewport', async width => {
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(width, VIEWPORT_HEIGHT)
        wrapper = mount(defineComponent({
            setup: () => () => h('div', {
                style: { position: 'absolute', top: `${TRIGGER_TOP}px`, left: '2rem', width: '15rem' },
            }, [h(DateTimePicker, { modelValue: SIX_WEEK_MONTH })]),
        }))
        const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
        trigger.focus()
        await userEvent.keyboard('[Enter]')
        await expect.poll(() => document.querySelector('.z-popover .vc-day')).not.toBeNull()
        await document.fonts.ready
        await Promise.all(document.getAnimations()
            .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
            .map(animation => animation.finished.catch(() => {})))
        const content = document.querySelector<HTMLElement>('.z-popover')!
        const positioner = content.closest<HTMLElement>('[data-reka-popper-content-wrapper]')!
        const panel = content.querySelector<HTMLElement>(':scope > [role="presentation"]')!
        const calendar = content.querySelector<HTMLElement>('.brutx-calendar')!
        const confirm = Array.from(content.querySelectorAll<HTMLButtonElement>('button'))
            .find(button => button.textContent?.trim() === '确认')!

        expect(positioner.getBoundingClientRect().bottom).toBeLessThanOrEqual(innerHeight)
        expect(confirm.getBoundingClientRect().bottom).toBeLessThanOrEqual(panel.getBoundingClientRect().bottom)
        const weeks = calendar.querySelector<HTMLElement>('.vc-weeks')!
        const header = calendar.querySelector<HTMLElement>('.vc-weekdays')!
        const top = header.getBoundingClientRect().top
        expect(weeks.scrollHeight).toBeGreaterThan(weeks.clientHeight)
        weeks.scrollTop = weeks.scrollHeight
        expect(weeks.scrollTop).toBeGreaterThan(0)
        expect(header.getBoundingClientRect().top).toBeCloseTo(top, 0)
        const last = Array.from(weeks.querySelectorAll<HTMLElement>('.vc-day.in-month .vc-day-content')).at(-1)!
        const day = last.getBoundingClientRect()
        expect(last.contains(document.elementFromPoint(day.x + day.width / 2, day.y + day.height / 2))).toBe(true)
        const confirmRect = confirm.getBoundingClientRect()
        expect(document.elementFromPoint(confirmRect.x + confirmRect.width / 2, confirmRect.y + confirmRect.height / 2))
            .toBe(confirm)
        confirm.click()
        await nextTick()
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
    })
})
