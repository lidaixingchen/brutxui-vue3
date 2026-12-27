import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, type Component } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import Calendar from '../calendar/Calendar.vue'
import DatePickerPanel from './DatePickerPanel.vue'
import DatePickerRangePanel from './DatePickerRangePanel.vue'
import DateTimePickerPanel from './DateTimePickerPanel.vue'
import WeekPickerPanel from './WeekPickerPanel.vue'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'
import '../../../dist/styles.css'

const PHONE = { width: 320, height: 824 }
const LARGE_FONT = '24px'
const MIN_TARGET_SIZE = 24
const PANEL_WIDTH = '272px'
const INITIAL_FONT = document.documentElement.style.fontSize
const SEPTEMBER = new Date(2031, 8, 13)
const INITIAL_VIEWPORT = { width: innerWidth, height: innerHeight }
let wrapper: ReturnType<typeof mount> | undefined

afterEach(async () => {
    wrapper?.unmount()
    wrapper = undefined
    document.documentElement.style.fontSize = INITIAL_FONT
    await page.viewport(INITIAL_VIEWPORT.width, INITIAL_VIEWPORT.height)
})

function show(component: Component, props: Record<string, unknown>, width = PANEL_WIDTH) {
    document.documentElement.style.fontSize = LARGE_FONT
    wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h('div', { style: { width } }, [h(component, props)])
        },
    })
    return wrapper.element as HTMLElement
}

function textLines(node: Element) {
    const text = document.createRange()
    text.selectNodeContents(node)
    return text.getClientRects().length
}

const CALENDARS = [
    { name: '日历', component: Calendar, props: {} },
    { name: '卡片日历', component: Calendar, props: { mode: 'card' } },
    { name: '日期', component: DatePickerPanel, props: {} },
    { name: '日期范围', component: DatePickerRangePanel, props: { modelValue: [SEPTEMBER, new Date(2031, 8, 17)] } },
    { name: '周', component: WeekPickerPanel, props: {} },
    { name: '日期时间', component: DateTimePickerPanel, props: { showSeconds: true } },
]

describe('日历标题与翻月按钮', () => {
    it.each(CALENDARS)('$name 在大字窄栏中为标题和翻月按钮各自留出空间', async ({ component, props }) => {
        await page.viewport(PHONE.width, PHONE.height)
        const root = show(component, { modelValue: SEPTEMBER, ...props })
        const title = () => root.querySelector<HTMLElement>('.vc-title')
        await expect.poll(() => title()?.textContent?.trim()).toBe('September 2031')
        await document.fonts.ready
        const previous = root.querySelector('.vc-prev')!.getBoundingClientRect()
        const next = root.querySelector('.vc-next')!.getBoundingClientRect()
        const label = title()!.getBoundingClientRect()
        const weekdays = root.querySelector('.vc-weekdays')!.getBoundingClientRect()
        expect(label.left).toBeGreaterThan(previous.right)
        expect(label.right).toBeLessThan(next.left)
        expect(Math.max(previous.bottom, next.bottom, label.bottom)).toBeLessThanOrEqual(weekdays.top)
        expect(title()!.scrollWidth).toBeLessThanOrEqual(title()!.clientWidth)
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
    })

    it('月份标题在窄栏显示缩写，按钮始终使用完整月份名称', async () => {
        const root = show(Calendar, { modelValue: SEPTEMBER })
        const trigger = page.getByRole('button', { name: 'September 2031', exact: true })
        await expect.element(trigger).toBeVisible()
        const title = trigger.element()
        expect(getComputedStyle(title, '::after').content).toBe('"Sep 2031"')
        expect(title.querySelector('span')!.getClientRects()).toHaveLength(0)

        document.documentElement.style.fontSize = INITIAL_FONT
        root.style.width = 'max-content'
        await expect.element(trigger).toBeVisible()
        expect(getComputedStyle(title, '::after').content).toBe('none')
        expect(title.querySelector('span')!.getClientRects()).toHaveLength(1)
    })

    it.each(CALENDARS)('$name 打开年月网格时定位当前月份，关闭时回到标题', async ({ component, props }) => {
        const root = show(component, { modelValue: SEPTEMBER, ...props })
        const title = () => root.querySelector<HTMLButtonElement>('.vc-pane-layout:not([class*="-leave-active"]) .vc-title')!
        await expect.poll(() => title()?.textContent?.trim()).toBe('September 2031')
        document.documentElement.style.fontSize = INITIAL_FONT
        expect(title().getBoundingClientRect().height).toBeGreaterThanOrEqual(MIN_TARGET_SIZE)
        title().focus()
        await userEvent.keyboard('{Enter}')
        const grid = page.getByRole('grid', { name: '2031' })
        await expect.element(grid.getByRole('gridcell', { name: 'September' })).toHaveFocus()
        await expect.element(page.getByRole('button', { name: 'Previous year' })).toBeVisible()
        await expect.element(page.getByRole('button', { name: 'Next year' })).toBeVisible()
        await userEvent.keyboard('[ArrowRight]')
        await expect.element(grid.getByRole('gridcell', { name: 'October' })).toHaveFocus()
        await userEvent.keyboard('{Escape}')
        await expect.element(grid).not.toBeInTheDocument()
        await expect.poll(() => document.activeElement).toBe(title())
        await userEvent.keyboard('[Space]')
        await expect.element(grid.getByRole('gridcell', { name: 'September' })).toHaveFocus()
        await userEvent.keyboard('[ArrowRight]{Enter}')
        await expect.poll(() => title()?.textContent?.trim()).toBe('October 2031')
        await expect.poll(() => document.activeElement).toBe(title())
    })

    it.each(CALENDARS)('$name 只暴露当月日期，方向键跨月时焦点跟随日期', async ({ component, props }) => {
        const root = show(component, { modelValue: SEPTEMBER, ...props })
        const last = page.getByRole('button', { name: 'Tuesday, Sep 30, 2031', exact: true })
        const first = page.getByRole('button', { name: 'Wednesday, Oct 1, 2031', exact: true })
        await expect.element(last).toBeVisible()
        const placeholder = root.querySelector<HTMLElement>('.is-not-in-month .vc-day-content')!
        const space = placeholder.getBoundingClientRect()
        expect(space.width).toBeGreaterThan(0)
        expect(space.height).toBeGreaterThan(0)
        placeholder.focus()
        expect(document.activeElement).not.toBe(placeholder)
        await expect.element(first).not.toBeInTheDocument()

        last.element().focus()
        await userEvent.keyboard('{ArrowRight}')
        await expect.element(first).toHaveFocus()
        await expect.element(last).not.toBeInTheDocument()
        await userEvent.keyboard('{ArrowLeft}')
        await expect.element(last).toHaveFocus()
    })

    it('翻到长月份时保留下一月按钮的位置和焦点', async () => {
        const root = show(DatePickerPanel, { modelValue: new Date(2031, 7, 13) }, 'max-content')
        const title = () => root.querySelector('.vc-pane-layout:not([class*="-leave-active"]) .vc-title')?.textContent?.trim()
        await expect.poll(title).toBe('August 2031')
        await document.fonts.ready
        const next = root.querySelector<HTMLButtonElement>('.vc-next')!
        next.focus()
        const start = next.getBoundingClientRect()
        await userEvent.keyboard('{Enter}')
        await expect.poll(title).toBe('September 2031')
        await expect.poll(() => root.querySelector('.in-transition')).toBeNull()
        expect(document.activeElement).toBe(next)
        expect(next.getBoundingClientRect().left).toBeCloseTo(start.left, 0)
        expect(next.getBoundingClientRect().top).toBeCloseTo(start.top, 0)
    })
})

describe('日期操作区', () => {
    it.each([DatePickerPanel, DateTimePickerPanel])('大字时清除和确认按钮保留完整单词 %#', async component => {
        await page.viewport(PHONE.width, PHONE.height)
        show(component, { modelValue: SEPTEMBER, clearable: true })
        for (const name of ['Clear', 'Confirm']) {
            const action = page.getByRole('button', { name, exact: true })
            await expect.element(action).toBeVisible()
            expect(textLines(action.element())).toBe(1)
        }
    })

    it('较长的自定义操作名称使用整行并在栏内换行', async () => {
        const root = show(DatePickerPanelFooter, { clearLabel: 'Clear selection', confirmLabel: 'Confirm this appointment' })
        const [clear, confirm] = root.querySelectorAll('button')
        expect(confirm.getBoundingClientRect().top).toBeGreaterThan(clear.getBoundingClientRect().bottom)
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
    })
})
