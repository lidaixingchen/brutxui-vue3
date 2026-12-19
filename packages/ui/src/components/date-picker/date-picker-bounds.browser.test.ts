import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import DatePickerPanel from './DatePickerPanel.vue'
import DateTimePickerPanel from './DateTimePickerPanel.vue'
import DatePickerRangePanel from './DatePickerRangePanel.vue'
import WeekPickerPanel from './WeekPickerPanel.vue'
import type { DateRange } from './types'

let wrapper: ReturnType<typeof mount> | null = null
let originalViewport: { width: number; height: number } | undefined

afterEach(async () => {
    wrapper?.unmount()
    wrapper = null
    if (originalViewport) {
        await page.viewport(originalViewport.width, originalViewport.height)
        originalViewport = undefined
    }
})

describe('date picker shortcut bounds', () => {
    it.each([
        { name: '日期范围', panel: DatePickerRangePanel },
        { name: '周', panel: WeekPickerPanel },
    ])('$name 快捷选择跳过越界项并允许重试动态值', async ({ panel }) => {
        const minimum = new Date(2026, 11, 10)
        const maximum = new Date(2026, 11, 20)
        const monday = new Date(2026, 11, 14)
        const outside = new Date(2026, 11, 21)
        const range = panel === DatePickerRangePanel
        const values: Array<Date | DateRange> = []
        let candidate = outside
        const shortcuts = [
            { label: '起点', value: range ? [minimum, monday] : minimum },
            { label: '越界', value: range ? [minimum, outside] : outside },
            { label: '动态', value: () => range ? [candidate, monday] : candidate },
        ]
        wrapper = mount(defineComponent({
            render: () => h(panel as Component, {
                shortcuts, minDate: minimum, maxDate: maximum,
                'onUpdate:modelValue': (value: Date | DateRange) => values.push(value),
            }),
        }))
        const first = page.getByRole('option', { name: '起点' })
        const dynamic = page.getByRole('option', { name: '动态' })
        await expect.element(page.getByRole('option', { name: '越界' })).toBeDisabled()
        await expect.element(first).toHaveAttribute('tabindex', '0')
        await expect.element(dynamic).toHaveAttribute('tabindex', '-1')
        const start = first.element() as HTMLElement
        start.focus()
        await userEvent.keyboard('[ArrowDown]')
        await expect.element(dynamic).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        await expect.element(page.getByRole('status')).toHaveTextContent(/2026-12-10.*2026-12-20/)
        expect(values).toEqual([])
        candidate = maximum
        await userEvent.keyboard('[Enter]')
        await expect.element(page.getByRole('status')).toBeEmptyDOMElement()
        expect(values).toEqual([range ? [monday, maximum] : monday])
        await userEvent.keyboard('[Home]')
        await expect.element(first).toHaveFocus()
    })

    it('最后一个快捷项失效时将焦点移交至可选日期', async () => {
        const minimum = ref(new Date(2026, 3, 1))
        const maximum = new Date(2026, 3, 30)
        const shortcuts = [{ label: '第一周', value: new Date(2026, 3, 6) }]
        wrapper = mount(defineComponent({
            render: () => h(WeekPickerPanel, { shortcuts, minDate: minimum.value, maxDate: maximum }),
        }))
        const option = page.getByRole('option', { name: '第一周' })
        await expect.poll(() => document.querySelector('.vc-day.in-month')).toBeTruthy()
        const input = option.element() as HTMLButtonElement
        input.focus()
        minimum.value = new Date(2026, 3, 13)
        await expect.element(option).toBeDisabled()
        await expect.poll(() => document.activeElement?.matches('.vc-day.in-month .vc-day-content[aria-disabled="false"]')).toBe(true)
    })

    it.each([true, false])('preserves focus after tightening the minimum with focus inside the list set to %s', async focusInside => {
        const earliest = new Date(2026, 11, 10)
        const latest = new Date(2026, 11, 15)
        const minDate = ref(earliest)
        const shortcuts = [{ label: 'Earliest', value: earliest }, { label: 'Latest', value: latest }]
        wrapper = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', 'Outside the panel'),
                h(DatePickerPanel, { modelValue: earliest, minDate: minDate.value, shortcuts }),
            ]),
        }))

        const first = page.getByRole('option', { name: 'Earliest' })
        const last = page.getByRole('option', { name: 'Latest' })
        const outside = page.getByRole('button', { name: 'Outside the panel' })
        const initial = focusInside ? first : outside
        const target = initial.element() as HTMLElement
        target.focus()
        await expect.element(initial).toHaveFocus()
        minDate.value = latest
        await nextTick()

        await expect.element(first).toBeDisabled()
        await expect.element(last).toHaveAttribute('tabindex', '0')
        await expect.element(focusInside ? last : outside).toHaveFocus()
    })

    it('keeps dynamic shortcut feedback visible while a narrow options row scrolls', async () => {
        const minimum = new Date(2026, 11, 10)
        const maximum = new Date(2026, 11, 15)
        const outside = new Date(2026, 11, 16)
        const shortcuts = [
            { label: 'Check availability', value: () => outside },
            ...Array.from({ length: 8 }, (_, i) => ({ label: `Date shortcut ${i + 1}`, value: minimum })),
        ]
        originalViewport = { width: innerWidth, height: innerHeight }
        await page.viewport(360, 760)
        wrapper = mount(defineComponent({
            setup: () => () => h(DatePickerPanel, { minDate: minimum, maxDate: maximum, shortcuts }),
        }))

        const first = page.getByRole('option', { name: 'Check availability' })
        const list = page.getByRole('listbox', { name: '快捷选择' }).element() as HTMLElement
        const status = page.getByRole('status')
        await first.click()
        await expect.element(status).toHaveTextContent(/2026-12-10.*2026-12-15/)
        await expect.element(status).toBeInViewport({ ratio: 1 })

        expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)
        list.scrollLeft = list.scrollWidth
        expect(list.scrollLeft).toBeGreaterThan(0)
        await expect.element(status).toBeInViewport({ ratio: 1 })
    })

    it('skips disabled static shortcuts and reports rejected dynamic values before retry', async () => {
        const earliest = new Date(2026, 11, 10)
        const latest = new Date(2026, 11, 15)
        const outside = new Date(2026, 11, 16)
        let dynamicDate = outside
        const values: Date[] = []

        wrapper = mount(defineComponent({
            setup: () => () => h(DatePickerPanel, {
                minDate: earliest,
                maxDate: latest,
                shortcuts: [
                    { label: 'Earliest', value: earliest },
                    { label: 'Outside', value: outside },
                    { label: 'Dynamic', value: () => dynamicDate },
                ],
                'onUpdate:modelValue': date => { if (date) values.push(date) },
            }),
        }))

        const first = page.getByRole('option', { name: 'Earliest' })
        const dynamic = page.getByRole('option', { name: 'Dynamic' })
        await expect.element(page.getByRole('option', { name: 'Outside' })).toBeDisabled()
        await expect.element(first).toHaveAttribute('tabindex', '0')
        const firstOption = first.element() as HTMLButtonElement
        firstOption.focus()
        await userEvent.keyboard('[ArrowDown]')
        await expect.element(dynamic).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        await expect.element(page.getByRole('status')).toHaveTextContent(/2026-12-10.*2026-12-15/)
        expect(values).toEqual([])

        dynamicDate = latest
        await userEvent.keyboard('[Space]')
        expect(values).toEqual([latest])
        await expect.element(page.getByRole('status')).toBeEmptyDOMElement()
    })
})

describe('datetime picker time bounds', () => {
    it('disables unavailable minutes and clamps partial hours at both endpoints', async () => {
        const minimum = new Date(2026, 11, 12, 9, 30)
        const maximum = new Date(2026, 11, 12, 10, 15)
        const value = ref(maximum)
        const bounds = ref({ minDate: minimum, maxDate: maximum })
        const updates: Date[] = []
        wrapper = mount(defineComponent({
            setup: () => () => h(DateTimePickerPanel, {
                ...bounds.value,
                modelValue: value.value,
                'onUpdate:modelValue': date => {
                    if (date) {
                        value.value = date
                        updates.push(date)
                    }
                },
            }),
        }))

        const minute = page.getByRole('combobox', { name: '分' })
        const hour = page.getByRole('combobox', { name: '时' })
        const option = (name: string) => page.getByRole('option', { name, exact: true })

        await minute.click()
        await expect.element(option('45')).toBeDisabled()
        await expect.element(option('15')).toBeEnabled()
        await userEvent.keyboard('[Escape]')
        expect(updates).toEqual([])

        await hour.click()
        await expect.element(option('08')).toBeDisabled()
        await option('09').click()
        expect(updates).toEqual([minimum])

        await minute.click()
        await expect.element(option('29')).toBeDisabled()
        await expect.element(option('30')).toBeEnabled()
        await userEvent.keyboard('[Escape]')

        await hour.click()
        await option('10').click()
        expect(updates).toEqual([minimum, maximum])

        value.value = minimum
        bounds.value = { minDate: minimum, maxDate: minimum }
        await minute.click()
        await expect.element(option('29')).toBeDisabled()
        await expect.element(option('30')).toBeEnabled()
        await expect.element(option('31')).toBeDisabled()
    })

    it('keeps a partial minute available and disables seconds beyond its boundary', async () => {
        const minimum = new Date(2026, 11, 12, 9, 30, 45)
        const maximum = new Date(2026, 11, 12, 9, 31, 15)
        const value = ref(maximum)
        wrapper = mount(defineComponent({
            setup: () => () => h(DateTimePickerPanel, {
                minDate: minimum,
                maxDate: maximum,
                modelValue: value.value,
                showSeconds: true,
                'onUpdate:modelValue': date => { if (date) value.value = date },
            }),
        }))

        const option = (name: string) => page.getByRole('option', { name, exact: true })
        await page.getByRole('combobox', { name: '分' }).click()
        await expect.element(option('30')).toBeEnabled()
        await expect.element(option('31')).toHaveFocus()
        await userEvent.keyboard('[ArrowUp]')
        await expect.element(option('30')).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        expect(value.value).toEqual(minimum)

        await page.getByRole('combobox', { name: '秒' }).click()
        await expect.element(option('44')).toBeDisabled()
        await expect.element(option('45')).toBeEnabled()
        await expect.element(option('45')).toHaveFocus()
        await userEvent.keyboard('[ArrowDown]')
        await expect.element(option('46')).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        expect(value.value).toEqual(new Date(2026, 11, 12, 9, 30, 46))
    })
})
