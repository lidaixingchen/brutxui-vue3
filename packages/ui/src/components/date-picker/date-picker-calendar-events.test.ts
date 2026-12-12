import { execFileSync } from 'node:child_process'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import DatePicker from './DatePicker.vue'
import DatePickerPanel from './DatePickerPanel.vue'
import DatePickerRange from './DatePickerRange.vue'
import DatePickerRangePanel from './DatePickerRangePanel.vue'
import DateTimePicker from './DateTimePicker.vue'
import DateTimePickerPanel from './DateTimePickerPanel.vue'
import MonthPicker from './MonthPicker.vue'
import WeekPicker from './WeekPicker.vue'
import WeekPickerPanel from './WeekPickerPanel.vue'
import YearPicker from './YearPicker.vue'
import { type DateRange } from './types'

enableAutoUnmount(afterEach)

const options = {
    attachTo: document.body,
    global: { provide: { [LOCALE_INJECTION_KEY]: en } },
}
const date = (day: number) => new Date(2026, 4, day)
const range = (start: number, end: number): DateRange => [date(start), date(end)]

async function waitForCalendar() {
    await vi.waitFor(() => {
        expect(document.querySelector('.vc-day')).not.toBeNull()
    })
}

function day(number: number) {
    const element = Array.from(document.querySelectorAll<HTMLElement>('.vc-day:not(.is-not-in-month) [role="button"]'))
        .find(cell => cell.textContent?.trim() === String(number))
    if (!element) throw new Error(`Missing calendar day ${number}`)
    return element
}

function button(label: string, selector = 'button') {
    const element = Array.from(document.querySelectorAll<HTMLElement>(selector))
        .find(button => button.textContent?.trim() === label)
    if (!element) throw new Error(`Missing button ${label}`)
    return element
}

async function click(element: HTMLElement) {
    element.click()
    await flushPromises()
}

describe('date picker panel binding', () => {
    const pickers = { DatePicker, DateTimePicker, WeekPicker, MonthPicker, YearPicker }

    it.each(Object.entries(pickers))('%s opens locally when open is omitted', async (_name, component) => {
        const wrapper = mount(component, options)
        const trigger = wrapper.get('[role="combobox"]')

        expect(trigger.attributes('aria-expanded')).toBe('false')
        await trigger.trigger('click')
        expect(trigger.attributes('aria-expanded')).toBe('true')
        expect(wrapper.emitted('update:open')).toEqual([[true]])
    })

    it.each(Object.entries(pickers))('%s applies the parent open state after emitting the request', async (_name, component) => {
        const wrapper = mount(component, { ...options, props: { open: false } })
        const trigger = wrapper.get('[role="combobox"]')

        await trigger.trigger('click')
        expect(trigger.attributes('aria-expanded')).toBe('false')
        expect(wrapper.emitted('update:open')).toEqual([[true]])

        await wrapper.setProps({ open: true })
        expect(trigger.attributes('aria-expanded')).toBe('true')
        await trigger.trigger('click')
        expect(trigger.attributes('aria-expanded')).toBe('true')
        expect(wrapper.emitted('update:open')).toContainEqual([false])

        await wrapper.setProps({ open: false })
        expect(trigger.attributes('aria-expanded')).toBe('false')
    })
})

describe('real v-calendar selection events', () => {
    it.each([DatePickerPanel, DateTimePickerPanel])(
        'synchronizes the day highlight and emits only for day activation (%#)',
        async (component) => {
            const wrapper = mount(component, { ...options, props: { modelValue: date(10) } })
            await waitForCalendar()
            await wrapper.setProps({ modelValue: date(14) })
            await flushPromises()
            expect(day(14).classList.contains('brutal-selected-content')).toBe(true)
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()

            day(18).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
            await flushPromises()
            expect(wrapper.emitted('update:modelValue')).toEqual([[date(18)]])
            await wrapper.setProps({ modelValue: new Date(date(18)) })
            await flushPromises()
            expect(wrapper.emitted('update:modelValue')).toEqual([[date(18)]])

            await click(day(18))
            expect(wrapper.emitted('update:modelValue')).toEqual([[date(18)], [null]])
        },
    )

    it('synchronizes an external week and emits a week value only after selecting a day', async () => {
        const wrapper = mount(WeekPickerPanel, { ...options, props: { modelValue: date(4) } })
        await waitForCalendar()
        await wrapper.setProps({ modelValue: date(11) })
        await flushPromises()
        expect(day(13).classList.contains('brutal-week-range-content')).toBe(true)
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        await click(day(20))
        expect(wrapper.emitted('update:modelValue')).toEqual([[date(18)]])
    })

    it('applies a controlled replacement made in the selection listener', async () => {
        const wrapper = mount(DatePickerPanel, {
            ...options,
            props: {
                modelValue: date(10),
                'onUpdate:modelValue': () => { void wrapper.setProps({ modelValue: date(20) }) },
            },
        })
        await waitForCalendar()
        await click(day(14))
        expect(wrapper.emitted('update:modelValue')).toEqual([[date(14)]])
        expect(day(20).classList.contains('brutal-selected-content')).toBe(true)
    })

    it.each([true, false])('preserves range completion and confirmation with hover=%s', async (hover) => {
        const wrapper = mount(DatePickerRange, { ...options, props: { modelValue: range(10, 11), clearable: true } })
        await wrapper.find('[role="combobox"]').trigger('click')
        await waitForCalendar()
        await wrapper.setProps({ modelValue: range(12, 13) })
        await flushPromises()
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        expect(wrapper.emitted('change')).toBeUndefined()

        await click(day(14))
        const previews = [[range(14, 14)]]
        if (hover) {
            day(18).dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }))
            await flushPromises()
            previews.push([range(14, 18)])
        }
        expect(wrapper.emitted('update:modelValue')).toEqual(previews)
        await click(day(18))
        expect(wrapper.emitted('update:modelValue')).toEqual([...previews, [range(14, 18)]])
        await click(button('Confirm'))
        expect(wrapper.emitted('update:modelValue')).toEqual([...previews, [range(14, 18)], [range(14, 18)]])
        expect(wrapper.emitted('change')).toEqual([[range(14, 18)]])
    })

    it('publishes each shortcut selection as an ordered range', async () => {
        const wrapper = mount(DatePickerRangePanel, {
            ...options,
            props: { modelValue: range(10, 11), shortcuts: [{ label: 'Shortcut', value: range(18, 14) }] },
        })
        await waitForCalendar()
        await click(button('Shortcut', '[role="option"]'))
        await wrapper.setProps({ modelValue: range(14, 18) })
        await flushPromises()
        await click(button('Shortcut', '[role="option"]'))
        expect(wrapper.emitted('update:modelValue')).toEqual([[range(14, 18)], [range(14, 18)]])
    })

    it('keeps the drag anchor when the current preview is accepted and replaces it for an external update', async () => {
        const wrapper = mount(DatePickerRangePanel, { ...options, props: { modelValue: range(10, 11) } })
        await waitForCalendar()
        await click(day(14))
        day(18).dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }))
        await flushPromises()

        await wrapper.setProps({ modelValue: range(14, 18) })
        await flushPromises()
        day(19).dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }))
        await flushPromises()
        expect(wrapper.emitted('update:modelValue')).toEqual([[range(14, 14)], [range(14, 18)], [range(14, 19)]])

        await wrapper.setProps({ modelValue: range(20, 21) })
        await waitForCalendar()
        expect(document.querySelector('.brutal-selected-content')?.textContent?.trim()).toBe('20')
        expect(wrapper.emitted('update:modelValue')).toHaveLength(3)
        await click(day(23))
        await click(day(25))
        expect(wrapper.emitted('update:modelValue')?.slice(3)).toEqual([[range(23, 23)], [range(23, 25)]])
    })

    it.each([
        ['DatePicker', () => mount(DatePicker, { ...options, props: { modelValue: date(10), clearable: true } })],
        ['DateTimePicker', () => mount(DateTimePicker, { ...options, props: { modelValue: date(10), clearable: true } })],
        ['DatePickerRange', () => mount(DatePickerRange, { ...options, props: { modelValue: range(10, 11), clearable: true } })],
        ['WeekPicker', () => mount(WeekPicker, { ...options, props: { modelValue: date(10), clearable: true } })],
        ['MonthPicker', () => mount(MonthPicker, { ...options, props: { modelValue: date(10), clearable: true } })],
        ['YearPicker', () => mount(YearPicker, { ...options, props: { modelValue: date(10), clearable: true } })],
    ])('%s emits one update and change per footer clear', async (_name, createWrapper) => {
        const wrapper = createWrapper()
        await wrapper.find('[role="combobox"]').trigger('click')
        await flushPromises()
        await click(button('Clear'))
        expect(wrapper.emitted('update:modelValue')).toEqual([[null]])
        expect(wrapper.emitted('change')).toEqual([[null]])
        await click(button('Clear'))
        expect(wrapper.emitted('update:modelValue')).toEqual([[null], [null]])
        expect(wrapper.emitted('change')).toEqual([[null], [null]])
    })
})

it('preserves the repeated hour in a New York process independently of the runner time zone', () => {
    const testFileUrl = import.meta.url
    const helper = new URL('./date-picker-utils.ts', testFileUrl).href
    const result = execFileSync(process.execPath, [
        '--experimental-strip-types',
        '--input-type=module',
        '-e',
        `import { withLocalTime } from ${JSON.stringify(helper)};
         const date = new Date('2026-11-01T06:30:00.000Z');
         console.log(withLocalTime(date, date.getHours(), 31).toISOString());`,
    ], {
        encoding: 'utf8',
        env: { ...process.env, TZ: 'America/New_York' },
    })
    expect(result.trim()).toBe('2026-11-01T06:31:00.000Z')
})

async function selectTime(unit: string, option: string) {
    const trigger = document.querySelector<HTMLElement>(`[role="combobox"][aria-label="${unit}"]`)
    if (!trigger) throw new Error(`Missing time column ${unit}`)
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await flushPromises()
    const item = button(option, '[role="option"]')
    item.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0 }))
    await flushPromises()
    return item
}

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const isNewYork = timeZone === 'America/New_York'

describe.runIf(isNewYork || timeZone === 'UTC')('local time editing across offset transitions', () => {
    it.each([
        ['second occurrence, minutes', '2026-11-01T06:30:00.123Z', 'Minute', '31', '06:31:00.123', '06:31:00.123'],
        ['first occurrence, minutes', '2026-11-01T05:30:00.000Z', 'Minute', '31', '05:31:00.000', '05:31:00.000'],
        ['second occurrence, seconds', '2026-11-01T06:30:00.000Z', 'Second', '59', '06:30:59.000', '06:30:59.000'],
        ['hour before overlap', '2026-11-01T04:30:00.000Z', 'Hour', '01', '05:30:00.000', '01:30:00.000'],
        ['hour after overlap', '2026-11-01T07:30:00.000Z', 'Hour', '01', '06:30:00.000', '01:30:00.000'],
        ['moves out of the overlap', '2026-11-01T06:30:00.000Z', 'Hour', '00', '04:30:00.000', '00:30:00.000'],
        ['spring gap', '2026-03-08T06:30:00.000Z', 'Hour', '02', '07:30:00.000', '02:30:00.000'],
    ])('preserves the edited instant for %s', async (_label, initial, unit, option, eastern, utc) => {
        const wrapper = mount(DateTimePickerPanel, {
            ...options,
            props: { modelValue: new Date(initial), showSeconds: true },
        })
        await waitForCalendar()
        await selectTime(unit, option)
        const expected = new Date(`${initial.slice(0, 10)}T${isNewYork ? eastern : utc}Z`)
        expect(wrapper.emitted('update:modelValue')).toEqual([[expected]])
        await wrapper.setProps({ modelValue: expected })
        await flushPromises()
        await click(button('Confirm'))
        expect(wrapper.emitted('update:modelValue')).toEqual([[expected]])
        expect(wrapper.emitted('confirm')).toEqual([[expected]])
    })
})

it.runIf(isNewYork || timeZone === 'UTC')('disables a minute entirely after a non-midnight maximum', async () => {
    const maxDate = new Date('2026-11-01T06:30:30.000Z')
    const wrapper = mount(DateTimePickerPanel, {
        ...options,
        props: { modelValue: new Date('2026-11-01T06:30:00.000Z'), maxDate },
    })
    await waitForCalendar()
    const option = await selectTime('Minute', '31')
    expect(option.getAttribute('aria-disabled')).toBe('true')
    expect(wrapper.emitted('update:modelValue')).toBeUndefined()
})

it.runIf(isNewYork || timeZone === 'UTC')('clamps a partially available minute to a non-midnight maximum', async () => {
    const maxDate = new Date('2026-11-01T06:30:30.000Z')
    const wrapper = mount(DateTimePickerPanel, {
        ...options,
        props: { modelValue: new Date('2026-11-01T06:29:45.000Z'), maxDate },
    })
    await waitForCalendar()
    const option = await selectTime('Minute', '30')
    expect(option.getAttribute('aria-disabled')).toBeNull()
    expect(wrapper.emitted('update:modelValue')).toEqual([[maxDate]])
})
