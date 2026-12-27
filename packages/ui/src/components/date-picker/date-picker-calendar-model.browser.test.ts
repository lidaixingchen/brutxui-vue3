import { afterEach, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { zhCN } from '@/locales/zh-CN'
import { mount } from '@/test/browser-mount'
import Calendar from '../calendar/Calendar.vue'
import CalendarComponent from './CalendarComponent.vue'
import DatePicker from './DatePicker.vue'
import DatePickerPanel from './DatePickerPanel.vue'
import DatePickerRange from './DatePickerRange.vue'
import DatePickerRangePanel from './DatePickerRangePanel.vue'
import DateTimePicker from './DateTimePicker.vue'
import DateTimePickerPanel from './DateTimePickerPanel.vue'
import WeekPickerPanel from './WeekPickerPanel.vue'
import type { DateRange } from './types'
import '../../../dist/styles.css'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

it.each([false, true])('moves one page per activation with reduced motion %s', async (reducedMotion) => {
    const session = cdp() as unknown as {
        send(method: string, params: Record<string, unknown>): Promise<unknown>
    }
    await session.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }],
    })
    try {
        const { updates } = mountCalendar(DatePickerPanel, new Date(2026, 11, 15), {
            minDate: new Date(2026, 9, 1),
            maxDate: new Date(2027, 1, 28),
        })
        await expect.poll(title).toBe('December 2026')
        const previous = document.querySelector<HTMLButtonElement>('.vc-prev')!
        const next = document.querySelector<HTMLButtonElement>('.vc-next')!

        previous.focus()
        await userEvent.keyboard('{Enter}')
        await expect.poll(title).toBe('November 2026')
        expect(document.activeElement).toBe(previous)
        await userEvent.keyboard('[Space]')
        await expect.poll(title).toBe('October 2026')
        expect(previous.disabled).toBe(true)
        await userEvent.click(next)
        await expect.poll(title).toBe('November 2026')
        next.focus()
        await userEvent.keyboard('[Space]')
        await expect.poll(title).toBe('December 2026')
        await userEvent.keyboard('{Enter}')
        await expect.poll(title).toBe('January 2027')
        await userEvent.click(next)
        await expect.poll(title).toBe('February 2027')
        expect(next.disabled).toBe(true)
        expect(updates).toEqual([])
    } finally {
        await session.send('Emulation.setEmulatedMedia', { features: [] })
    }
})

function mountCalendar(component: Component, initial: Date | DateRange, props = {}) {
    const value = ref(initial)
    const locale = ref(en)
    const updates: unknown[] = []
    const changes: unknown[] = []
    wrapper = mount(defineComponent({
        setup() {
            provideLocale(locale)
            return () => h(component, {
                ...props,
                modelValue: value.value,
                'onUpdate:modelValue': (update: unknown) => updates.push(update),
                onChange: (change: unknown) => changes.push(change),
            })
        },
    }))
    return { value, locale, updates, changes }
}

const title = () => document.querySelector('.vc-title')?.textContent?.trim()
const dayContent = '.vc-pane-layout:not([class*="-leave-active"]) .vc-day.in-month [role="button"]'
const dateButton = (day: number, container: ParentNode = document) =>
    Array.from(container.querySelectorAll<HTMLElement>(dayContent))
        .find(button => button.textContent?.trim() === String(day))
const selectedDays = () => Array.from(document.querySelectorAll(`${dayContent}.brutal-selected-content`))
    .map(element => Number(element.textContent?.trim()))

it.each([
    ['calendar', Calendar, false],
    ['date', DatePickerPanel, false],
    ['range', DatePickerRangePanel, true],
    ['date and time', DateTimePickerPanel, false],
    ['week', WeekPickerPanel, true],
] as const)('keeps the %s selection distinct from keyboard focus in high contrast', async (_name, component, spansDays) => {
    const monday = new Date(2026, 11, 14)
    const end = new Date(2026, 11, 20)
    const session = cdp() as unknown as {
        send(method: string, params: Record<string, unknown>): Promise<unknown>
    }
    await session.send('Emulation.setEmulatedMedia', {
        features: [{ name: 'forced-colors', value: 'active' }, { name: 'prefers-reduced-motion', value: 'reduce' }],
    })
    try {
        mountCalendar(component, component === DatePickerRangePanel ? [monday, end] : monday)
        await expect.poll(() => dateButton(monday.getDate())?.getAttribute('aria-pressed')).toBe('true')
        const first = dateButton(monday.getDate())!
        const following = dateButton(monday.getDate() + 1)!
        const other = dateButton(end.getDate() + 1)!
        expect(following.getAttribute('aria-pressed')).toBe(String(spansDays))
        expect(other.getAttribute('aria-pressed')).toBe('false')
        first.focus()
        const layer = (day: HTMLElement) => Number(getComputedStyle(day.closest('.vc-day')!).zIndex)
        expect(layer(first)).toBeGreaterThan(layer(following))
        other.focus()
        const background = getComputedStyle(first).backgroundColor
        expect(getComputedStyle(first).forcedColorAdjust).toBe('none')
        expect(background).not.toBe(getComputedStyle(other).backgroundColor)
        expect(getComputedStyle(first).color).not.toBe(getComputedStyle(other).color)
        if (spansDays) {
            expect(getComputedStyle(following).backgroundColor).toBe(background)
            expect(getComputedStyle(following).color).toBe(getComputedStyle(first).color)
        }
        expect(getComputedStyle(first).transitionDuration).toBe('0s')
    } finally {
        await session.send('Emulation.setEmulatedMedia', { features: [] })
    }
})

it.each([
    ['date', DatePickerPanel, false],
    ['range', DatePickerRangePanel, true],
    ['date and time', DateTimePickerPanel, false],
    ['week', WeekPickerPanel, false],
] as const)('localizes both month controls in the %s panel', async (_name, component, range) => {
    const date = new Date(2026, 11, 15)
    const { locale } = mountCalendar(component, range ? [date, new Date(2026, 11, 17)] : date)
    await expect.element(page.getByRole('button', { name: 'Previous month' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: 'Next month' })).toBeVisible()
    locale.value = zhCN
    await expect.element(page.getByRole('button', { name: '上一月' })).toBeVisible()
    await expect.element(page.getByRole('button', { name: '下一月' })).toBeVisible()
})

it('moves one configured page of months when a range calendar shows two columns', async () => {
    const range = { start: new Date(2026, 11, 15), end: new Date(2027, 0, 17) }
    wrapper = mount(defineComponent({
        setup() {
            provideLocale(en)
            return () => h(CalendarComponent, { modelValue: range, modelModifiers: { range: true }, columns: 2 }, {
                'day-content': ({ day }: { day: { date: Date } }) => h('span', {
                    'data-month': `${day.date.getFullYear()}-${day.date.getMonth() + 1}`,
                }),
            })
        },
    }))
    const visibleMonthStarts = () => Array.from(
        document.querySelectorAll('.vc-pane-layout:not([inert]) .vc-pane'),
        pane => pane.querySelector('.vc-day.in-month [data-month]')?.getAttribute('data-month'),
    )
    await expect.poll(visibleMonthStarts).toEqual(['2026-12', '2027-1'])
    const visibleTitles = () => Array.from(
        document.querySelectorAll('.vc-pane-layout:not([inert]) .vc-title'),
        element => element.textContent?.trim(),
    )
    await expect.poll(visibleTitles).toEqual(['December 2026', 'January 2027'])
    const next = page.getByRole('button', { name: 'Next month' })
    const arrow = next.element() as HTMLElement
    arrow.focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(visibleMonthStarts).toEqual(['2027-2', '2027-3'])
    await expect.poll(visibleTitles).toEqual(['February 2027', 'March 2027'])
    await expect.element(next).toHaveFocus()

    const second = page.getByRole('button', { name: 'March 2027', exact: true })
    await second.click()
    await expect.element(page.getByRole('gridcell', { name: 'March' })).toHaveFocus()
    await userEvent.keyboard('[ArrowRight]{Enter}')
    await expect.poll(visibleTitles).toEqual(['March 2027', 'April 2027'])
    await expect.element(page.getByRole('button', { name: 'April 2027', exact: true })).toHaveFocus()
})

it('日期浮层中的年月导航逐层关闭，受限年份只开放有效月份', async () => {
    const start = new Date(2026, 10, 1)
    const end = new Date(2027, 1, 17)
    const { updates } = mountCalendar(DatePicker, start, { minDate: start, maxDate: end })
    const trigger = page.getByRole('combobox')
    await trigger.click()
    const month = page.getByRole('button', { name: 'November 2026', exact: true })
    await expect.element(month).toBeVisible()
    await month.click()
    const grid = page.getByRole('grid')
    await expect.element(grid.getByRole('gridcell', { name: 'November' })).toHaveFocus()
    await page.getByRole('button', { name: '2026', exact: true }).click()
    await expect.element(grid.getByRole('gridcell', { name: '2025' })).toBeDisabled()
    await grid.getByRole('gridcell', { name: '2027' }).click()
    await expect.element(grid.getByRole('gridcell', { name: 'January' })).toHaveFocus()
    await expect.element(grid.getByRole('gridcell', { name: 'March' })).toBeDisabled()
    await userEvent.keyboard('{Escape}')
    await expect.element(month).toHaveFocus()
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
    await userEvent.keyboard('{Escape}')
    await expect.element(trigger).toHaveFocus()
    expect(updates).toEqual([])
})

it.each([
    ['DatePicker', DatePicker, false, { open: true }],
    ['DatePickerPanel', DatePickerPanel, false, {}],
    ['DatePickerRange', DatePickerRange, true, {}],
    ['DatePickerRangePanel', DatePickerRangePanel, true, {}],
    ['DateTimePicker', DateTimePicker, false, { open: true }],
    ['DateTimePickerPanel', DateTimePickerPanel, false, {}],
] as const)('%s follows a cross-year model replacement and preserves manual browsing', async (name, component, range, props) => {
    const selection = (year: number, month: number, start: number, end: number): Date | DateRange =>
        range ? [new Date(year, month, start), new Date(year, month, end)] : new Date(year, month, start)
    const { value, updates, changes } = mountCalendar(component, selection(2026, 4, 10, 11), props)
    if (name === 'DatePickerRange') {
        await userEvent.click(wrapper!.element.querySelector<HTMLElement>('[role="combobox"]')!)
    }
    await expect.poll(title).toBe('May 2026')
    await expect.poll(selectedDays).toEqual(range ? [10, 11] : [10])
    const navigation = document.querySelector<HTMLButtonElement>('.vc-next')!
    await userEvent.click(navigation)
    await expect.poll(title).toBe('June 2026')
    value.value = selection(2026, 4, 17, 18)
    await nextTick()
    expect(title()).toBe('June 2026')

    navigation.focus()
    value.value = selection(2031, 7, 18, 20)
    await expect.poll(title).toBe('August 2031')
    await expect.poll(selectedDays).toEqual(range ? [18, 19, 20] : [18])
    expect(document.activeElement).toBe(navigation)

    dateButton(18)!.focus()
    value.value = selection(2032, 8, 15, 16)
    await nextTick()
    value.value = selection(2032, 9, 21, 22)
    await expect.poll(title).toBe('October 2032')
    await expect.poll(() => document.activeElement).toBe(dateButton(21))
    await userEvent.keyboard('[ArrowRight]')
    await expect.poll(() => document.activeElement).toBe(dateButton(22))
    expect(updates).toEqual([])
    expect(changes).toEqual([])
})

it('leaves focus in a different calendar or an outside control during replacement', async () => {
    const value = ref(new Date(2026, 4, 10))
    wrapper = mount(defineComponent({
        setup() {
            provideLocale(en)
            return () => h('div', [
                h('div', { id: 'updated-calendar' }, [h(DatePickerPanel, { modelValue: value.value })]),
                h('div', { id: 'other-calendar' }, [h(DatePickerPanel, { modelValue: new Date(2026, 7, 10) })]),
                h('button', { type: 'button' }, 'Outside'),
            ])
        },
    }))
    const otherCalendar = wrapper.element.querySelector('#other-calendar')!
    await expect.poll(() => dateButton(10, otherCalendar)).toBeDefined()
    const otherDay = dateButton(10, otherCalendar)!
    otherDay.focus()
    value.value = new Date(2031, 7, 18)
    await expect.poll(title).toBe('August 2031')
    expect(document.activeElement).toBe(otherDay)

    const outside = wrapper.element.lastElementChild as HTMLButtonElement
    outside.focus()
    value.value = new Date(2031, 8, 19)
    await expect.poll(title).toBe('September 2031')
    expect(document.activeElement).toBe(outside)
})

it.each([
    ['DatePickerPanel', DatePickerPanel, false, {}],
    ['DatePickerRangePanel', DatePickerRangePanel, true, {}],
    ['DateTimePickerPanel', DateTimePickerPanel, false, {}],
    ['WeekPickerPanel', WeekPickerPanel, false, {}],
    ['WeekPickerPanel (Sunday)', WeekPickerPanel, false, { weekStartsOn: 0 }],
] as const)('%s uses the injected locale for the calendar grid', async (_name, component, range, props) => {
    const anchor = new Date(2026, 4, 10)
    const sunday = 'weekStartsOn' in props
    const { locale, updates } = mountCalendar(component, range ? [anchor, new Date(2026, 4, 11)] : anchor, props)
    const firstDayName = () => document.querySelector(dayContent)?.getAttribute('aria-label')
    const weekdays = () => Array.from(document.querySelectorAll('.vc-weekday')).map(element => element.textContent?.trim()).join('')
    const formatter = (code: string | undefined) => new Intl.DateTimeFormat(code, {
        weekday: 'long',
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    }).format(new Date(2026, 4, 1))
    await expect.poll(title).toBe('May 2026')
    expect(weekdays()).toBe(sunday ? 'SMTWTFS' : 'MTWTFSS')
    expect(firstDayName()).toBe(formatter(en.code))

    locale.value = zhCN
    await expect.poll(title).toBe('五月 2026')
    expect(weekdays()).toBe(sunday ? '日一二三四五六' : '一二三四五六日')
    expect(firstDayName()).toBe(formatter(zhCN.code))

    if (!sunday) {
        wrapper?.unmount()
        const { locale } = mountCalendar(Calendar, anchor)
        locale.value = zhCN
        await expect.poll(title).toBe('五月 2026')
        expect(weekdays()).toBe('一二三四五六日')
        expect(firstDayName()).toBe(formatter(zhCN.code))
    }
    expect(updates).toEqual([])
})
