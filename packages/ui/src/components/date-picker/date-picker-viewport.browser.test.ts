import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, type Component } from 'vue'
import { mount } from '@/test/browser-mount'
import { recordResizeObserverErrors } from '@/test/resize-observer-errors'
import DatePicker from './DatePicker.vue'
import DatePickerRange from './DatePickerRange.vue'
import DateTimePicker from './DateTimePicker.vue'
import MonthPicker from './MonthPicker.vue'
import WeekPicker from './WeekPicker.vue'
import YearPicker from './YearPicker.vue'
import '../../../dist/styles.css'

const SHORT = { width: 640, height: 320 }
const TALL = { width: 1024, height: 900 }
const INITIAL = { width: innerWidth, height: innerHeight }
const END_OF_MONTH = new Date(2031, 8, 30)
const PICKERS = [
    { name: '日期', component: DatePicker },
    { name: '日期范围', component: DatePickerRange },
    { name: '周', component: WeekPicker },
    { name: '月', component: MonthPicker },
    { name: '年', component: YearPicker },
]
let wrapper: ReturnType<typeof mount> | undefined

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    await page.viewport(INITIAL.width, INITIAL.height)
})

async function openPicker(component: Component, clearable = false) {
    const modelValue = component === DatePickerRange ? [new Date(2031, 8, 24), END_OF_MONTH] : END_OF_MONTH
    const style = { position: 'fixed', insetInline: '1rem', top: '50%', transform: 'translateY(-50%)' }
    wrapper = mount({ render: () => h('div', { style }, [h(component, { modelValue, clearable })]) })
    const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const dialog = page.getByRole('dialog')
    await expect.element(dialog).toBeVisible()
    await expect.poll(() => dialog.element().querySelector('.vc-day-content:focus, [role="gridcell"]:focus')).not.toBeNull()
    return { trigger, panel: dialog.element() }
}

function canHit(node: Element) {
    const { x, y, width, height } = node.getBoundingClientRect()
    return node.contains(document.elementFromPoint(x + width / 2, y + height / 2))
}

function hasVisibleFocus(panel: Element) {
    const active = document.activeElement
    return !!active && panel.contains(active) && canHit(active)
}

it.each(PICKERS)('$name 在横屏中央展开时看得见标题和当前选中项', async ({ component }) => {
    await page.viewport(SHORT.width, SHORT.height)
    const { panel, trigger } = await openPicker(component)
    const title = panel.querySelector('.vc-title') ?? panel.querySelector('button')!
    await expect.poll(() => hasVisibleFocus(panel)).toBe(true)
    expect(canHit(title)).toBe(true)
    const bounds = panel.getBoundingClientRect()
    expect(bounds.top).toBeGreaterThanOrEqual(0)
    expect(bounds.bottom).toBeLessThanOrEqual(SHORT.height)
    await userEvent.keyboard('{Escape}')
    await expect.element(trigger).toHaveFocus()
})

it.each([DatePicker, DateTimePicker])('日期行滚动时月份和星期栏保持可见 %#', async component => {
    await page.viewport(SHORT.width, SHORT.height)
    const { panel } = await openPicker(component, true)
    const title = panel.querySelector('.vc-title')!
    const week = panel.querySelector('.vc-weekdays')!
    const previous = panel.querySelector('.vc-prev')!
    const confirm = page.getByRole('button', { name: '确认' }).element()
    const controls = [title, week, previous, confirm]
    const calendarVisible = () => controls.every(canHit) && hasVisibleFocus(panel)
    await expect.poll(calendarVisible).toBe(true)
    await Promise.allSettled(document.getAnimations()
        .filter(animation => animation.effect?.getTiming().iterations !== Infinity)
        .map(animation => animation.finished))
    const heading = week.getBoundingClientRect().top
    const day = () => document.activeElement?.textContent?.trim()
    const first = day()
    await userEvent.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}')
    await expect.poll(day).not.toBe(first)
    expect(calendarVisible()).toBe(true)
    expect(week.getBoundingClientRect().top).toBeCloseTo(heading, 0)
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}')
    await expect.poll(day).toBe(first)
    expect(calendarVisible()).toBe(true)
    expect(week.getBoundingClientRect().top).toBeCloseTo(heading, 0)
})

it.each([...PICKERS, { name: '日期时间', component: DateTimePicker }])('$name 随视口高度调整位置，恢复空间后避开触发器', async ({ component }) => {
    const resizeErrors = recordResizeObserverErrors()
    await page.viewport(TALL.width, TALL.height)
    const { panel, trigger } = await openPicker(component, true)
    function overlapsTrigger() {
        const anchor = trigger.getBoundingClientRect()
        const content = panel.getBoundingClientRect()
        return content.top < anchor.bottom && content.bottom > anchor.top
    }
    await expect.poll(() => canHit(trigger)).toBe(true)
    await page.viewport(SHORT.width, SHORT.height)
    await expect.poll(overlapsTrigger).toBe(true)
    await expect.poll(() => hasVisibleFocus(panel)).toBe(true)
    const confirm = page.getByRole('button', { name: '确认' }).element()
    await expect.poll(() => canHit(confirm)).toBe(true)
    if (component !== DateTimePicker) {
        const title = panel.querySelector('.vc-title') ?? panel.querySelector('button')!
        expect(canHit(title)).toBe(true)
    }
    await page.viewport(TALL.width, TALL.height)
    await expect.poll(overlapsTrigger).toBe(false)
    expect(canHit(trigger)).toBe(true)
    expect(resizeErrors).toEqual([])
})
