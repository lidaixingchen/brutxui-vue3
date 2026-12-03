import { afterEach, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, provide, ref, type Component } from 'vue'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import DatePickerRange from './DatePickerRange.vue'
import DatePickerRangePanel from './DatePickerRangePanel.vue'
import type { DateRange } from './types'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

const range = (start: number, end: number): DateRange => [new Date(2026, 4, start), new Date(2026, 4, end)]

function mountRange(component: Component, initial = range(10, 11), limits: { minDate?: Date; maxDate?: Date } = {}) {
    const value = ref<DateRange | null>(initial)
    const updates: Array<DateRange | null> = []
    let accept = true
    wrapper = mount(defineComponent({
        setup() {
            provide(LOCALE_INJECTION_KEY, en)
            return () => h(component, {
                modelValue: value.value,
                clearable: true,
                ...limits,
                'onUpdate:modelValue': (next: DateRange | null) => {
                    updates.push(next)
                    const unchanged = next?.[0].getTime() === value.value?.[0].getTime()
                        && next?.[1].getTime() === value.value?.[1].getTime()
                    if (accept && !unchanged) value.value = next
                },
            })
        },
    }))
    return { value, updates, ignoreUpdates: () => { accept = false } }
}

function findDay(day: number) {
    return Array.from(document.querySelectorAll<HTMLElement>('.vc-day:not(.is-not-in-month) [role="button"]'))
        .find(element => element.textContent?.trim() === String(day))
}

async function calendarDay(day: number) {
    await expect.poll(() => findDay(day)).toBeDefined()
    return findDay(day)!
}

function highlightedDays() {
    return Array.from(document.querySelectorAll('.vc-day:not(.is-not-in-month) .brutal-selected-content'))
        .map(element => Number(element.textContent?.trim()))
}

it('keeps the focused day and arrow navigation when a controlled range replaces a keyboard preview', async () => {
    const { value, updates } = mountRange(DatePickerRange)
    await userEvent.click(wrapper!.element.querySelector<HTMLElement>('[role="combobox"]')!)
    const focusedDay = await calendarDay(14)
    focusedDay.focus()
    await userEvent.keyboard('[Enter]')
    await expect.poll(() => updates).toEqual([range(14, 14)])

    value.value = range(20, 21)
    await expect.poll(highlightedDays).toEqual([20, 21])
    expect(updates).toEqual([range(14, 14)])
    expect(document.activeElement).toBe(focusedDay)
    await userEvent.keyboard('[ArrowRight]')
    await expect.poll(() => document.activeElement).toBe(await calendarDay(15))
    await userEvent.keyboard('[Enter]')
    await expect.poll(() => updates).toEqual([range(14, 14), range(15, 15)])
})

it.each([18, 19])('applies an external range ending on day %i during a newer preview', async (end) => {
    const { value, updates } = mountRange(DatePickerRangePanel)
    await userEvent.click(await calendarDay(14))
    await userEvent.hover(await calendarDay(18))
    await expect.poll(() => value.value).toEqual(range(14, 18))
    await userEvent.hover(await calendarDay(20))
    await expect.poll(() => value.value).toEqual(range(14, 20))

    value.value = range(14, end)
    const expectedDays = Array.from({ length: end - 13 }, (_, index) => index + 14)
    await expect.poll(highlightedDays).toEqual(expectedDays)
    expect(updates).toEqual([range(14, 14), range(14, 18), range(14, 20)])

    const nextDay = await calendarDay(22)
    nextDay.focus()
    await userEvent.keyboard('[Enter]')
    await expect.poll(() => updates.at(-1)).toEqual(range(22, 22))
})

it('moves to an external cross-year range during a preview and starts a new draft', async () => {
    const { value, updates } = mountRange(DatePickerRangePanel)
    await userEvent.click(await calendarDay(14))
    await userEvent.hover(await calendarDay(18))
    await expect.poll(() => value.value).toEqual(range(14, 18))

    const navigation = document.querySelector<HTMLElement>('.vc-next')!
    navigation.focus()
    value.value = [new Date(2031, 7, 18), new Date(2031, 7, 20)]
    await expect.poll(() => document.querySelector('.vc-title')?.textContent?.trim()).toBe('August 2031')
    await expect.poll(highlightedDays).toEqual([18, 19, 20])
    expect(updates).toEqual([range(14, 14), range(14, 18)])
    expect(document.activeElement).toBe(navigation)

    const day = await calendarDay(22)
    day.focus()
    await userEvent.keyboard('[Enter]')
    const newStart = new Date(2031, 7, 22)
    await expect.poll(() => updates.at(-1)).toEqual([newStart, newStart])

    const hoveredDay = await calendarDay(24)
    hoveredDay.dispatchEvent(new MouseEvent('mouseenter'))
    await nextTick()
    expect(updates).toEqual([range(14, 14), range(14, 18), [newStart, newStart]])
    await userEvent.hover(hoveredDay)
    await expect.poll(() => updates.at(-1)).toEqual([newStart, new Date(2031, 7, 24)])
})

it('restores the latest accepted range when a controlled parent rejects clear during a second preview', async () => {
    const { value, updates, ignoreUpdates } = mountRange(DatePickerRangePanel)
    await userEvent.click(await calendarDay(14))
    await userEvent.hover(await calendarDay(18))
    await expect.poll(() => value.value).toEqual(range(14, 18))
    const accepted = value.value
    await userEvent.click(await calendarDay(18))
    await expect.poll(() => updates).toEqual([range(14, 14), range(14, 18), range(14, 18)])
    expect(value.value).toBe(accepted)

    ignoreUpdates()
    await userEvent.click(await calendarDay(20))
    const clear = Array.from(wrapper!.element.querySelectorAll('button'))
        .find(button => button.textContent?.trim() === 'Clear')!
    await userEvent.click(clear)
    await nextTick()
    expect(value.value).toBe(accepted)
    expect(updates.at(-1)).toBeNull()
    await expect.poll(highlightedDays).toEqual([14, 15, 16, 17, 18])
})

it('publishes completion when the user selects the original range after a different preview', async () => {
    const { value, updates } = mountRange(DatePickerRangePanel)
    await userEvent.click(await calendarDay(10))
    await userEvent.hover(await calendarDay(13))
    await expect.poll(() => value.value).toEqual(range(10, 13))
    const end = await calendarDay(11)
    end.focus()
    await userEvent.keyboard('[Enter]')
    await expect.poll(() => updates).toEqual([range(10, 10), range(10, 13), range(10, 11)])
    expect(value.value).toEqual(range(10, 11))
    await expect.poll(highlightedDays).toEqual([10, 11])
})

it('selects a bounded range across years 0099 and 0100 using the calendar grid', async () => {
    function date(year: number, month: number, day: number) {
        const value = new Date(2026, 0, 1)
        value.setFullYear(year, month, day)
        return value
    }
    const minDate = date(99, 11, 29)
    const start = date(99, 11, 31)
    const end = date(100, 0, 2)
    const { value, updates } = mountRange(DatePickerRange, [minDate, date(99, 11, 30)], { minDate, maxDate: end })
    await userEvent.click(wrapper!.element.querySelector<HTMLElement>('[role="combobox"]')!)
    const title = () => document.querySelector('.vc-title')?.textContent
    await expect.poll(title).toContain('0099')
    expect((await calendarDay(28)).getAttribute('aria-disabled')).toBe('true')
    const lastDay = await calendarDay(31)
    await userEvent.click(lastDay)
    await expect.poll(() => updates.at(-1)).toEqual([start, start])
    lastDay.focus()
    await userEvent.keyboard('[ArrowRight]')
    await expect.poll(title).toContain('0100')
    expect((await calendarDay(3)).getAttribute('aria-disabled')).toBe('true')
    await userEvent.click(await calendarDay(2))
    await expect.poll(() => value.value).toEqual([start, end])
    const confirm = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button'))
        .find(button => button.textContent?.trim() === 'Confirm')!
    await userEvent.click(confirm)
    expect(updates.at(-1)).toEqual([start, end])
})

it('continues the latest batched preview across months and keeps the endpoint month on completion', async () => {
    const { value, updates } = mountRange(DatePickerRangePanel)
    const start = new Date(2026, 5, 28)
    const end = new Date(2026, 6, 2)
    const title = () => document.querySelector('.vc-title')?.textContent?.trim()

    await calendarDay(10)
    await userEvent.click(document.querySelector<HTMLElement>('.vc-next')!)
    await expect.poll(title).toBe('June 2026')
    await userEvent.click(await calendarDay(28))
    await expect.poll(() => value.value).toEqual([start, start])
    await expect.poll(() => findDay(30)).toBeDefined()
    findDay(29)!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }))
    findDay(30)!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }))
    await expect.poll(() => value.value).toEqual([start, new Date(2026, 5, 30)])

    const juneEnd = await calendarDay(30)
    juneEnd.focus()
    await userEvent.keyboard('[ArrowRight]')
    await expect.poll(title).toBe('July 2026')
    await userEvent.hover(await calendarDay(2))
    await expect.poll(() => value.value).toEqual([start, end])
    const endOfRange = await calendarDay(2)
    endOfRange.focus()
    await userEvent.keyboard('[Enter]')
    await expect.poll(() => updates.slice(-2)).toEqual([[start, end], [start, end]])
    expect(title()).toBe('July 2026')
    expect(document.activeElement).toBe(endOfRange)
    await expect.poll(highlightedDays).toEqual([1, 2])
})
