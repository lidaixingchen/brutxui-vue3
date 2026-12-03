import { afterEach, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { zhCN } from '@/locales/zh-CN'
import { mount } from '@/test/browser-mount'
import Calendar from '../calendar/Calendar.vue'
import DatePicker from './DatePicker.vue'
import DatePickerPanel from './DatePickerPanel.vue'
import DatePickerRange from './DatePickerRange.vue'
import DatePickerRangePanel from './DatePickerRangePanel.vue'
import DateTimePicker from './DateTimePicker.vue'
import DateTimePickerPanel from './DateTimePickerPanel.vue'
import WeekPickerPanel from './WeekPickerPanel.vue'
import type { DateRange } from './types'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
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
