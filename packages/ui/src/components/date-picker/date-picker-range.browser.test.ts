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

function mountRange(component: Component) {
    const value = ref<DateRange | null>(range(10, 11))
    const updates: Array<DateRange | null> = []
    let accept = true
    wrapper = mount(defineComponent({
        setup() {
            provide(LOCALE_INJECTION_KEY, en)
            return () => h(component, {
                modelValue: value.value,
                clearable: true,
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
