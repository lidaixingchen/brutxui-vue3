import { afterEach, expect, it } from 'vitest'
import { cdp, page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import MonthPicker from './MonthPicker.vue'
import MonthPickerPanel from './MonthPickerPanel.vue'
import '../../../dist/styles.css'
import YearPicker from './YearPicker.vue'

let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

it.each([MonthPicker, YearPicker])('$__name 高对比度下移动焦点后仍标出已选项', async (component) => {
    wrapper = mount(defineComponent({
        render: () => h(component, { modelValue: new Date(2026, 4, 1) }),
    }))
    const session = cdp() as unknown as {
        send(method: string, params: Record<string, unknown>): Promise<unknown>
    }
    await session.send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] })
    try {
        await page.getByRole('combobox').click()
        const grid = page.getByRole('grid')
        await expect.element(grid).toBeVisible()
        const selected = grid.element().querySelector<HTMLElement>('[aria-selected="true"]')!
        selected.focus()
        await userEvent.keyboard('[ArrowRight]')
        const focused = document.activeElement!
        expect(focused.getAttribute('aria-selected')).toBe('false')
        expect(getComputedStyle(selected).forcedColorAdjust).toBe('none')
        await expect.poll(() => getComputedStyle(selected).color).not.toBe(getComputedStyle(focused).color)
    } finally {
        await session.send('Emulation.setEmulatedMedia', { features: [] })
    }
})

it.each([
    { component: MonthPicker, step: 1 },
    { component: YearPicker, step: 12 },
])('$component.__name 从可选日期起步并在翻至边界时保持焦点', async ({ component, step }) => {
    const firstYear = 2060
    const minimum = ref(new Date(firstYear, 0, 1))
    const maximum = ref(new Date(firstYear + step, 11, 31))
    wrapper = mount(defineComponent({
        render: () => h(component, { minDate: minimum.value, maxDate: maximum.value }),
    }))
    const trigger = page.getByRole('combobox').element() as HTMLElement
    trigger.focus()
    await userEvent.keyboard('[Enter]')
    const grid = page.getByRole('grid')
    await expect.element(grid).toBeVisible()
    const stop = () => grid.element().querySelector('[role="gridcell"][tabindex="0"]:enabled')
    const focused = () => stop() === document.activeElement
    await expect.poll(focused).toBe(true)
    const [prev, next] = page.getByRole('dialog').getByRole('button').elements() as HTMLButtonElement[]
    expect(prev.disabled).toBe(true)
    expect(next.disabled).toBe(false)
    next.focus()
    await userEvent.keyboard('[Enter]')
    await expect.poll(focused).toBe(true)
    expect(next.disabled).toBe(true)
    expect(prev.disabled).toBe(false)
    minimum.value = new Date(1980, 0, 1)
    maximum.value = new Date(1980, 11, 31)
    await expect.poll(() => prev.disabled && next.disabled && focused()).toBe(true)
    expect(page.getByRole('dialog').element().textContent).toContain('1980')
})

it('moves in the visual arrow direction in an inherited RTL grid', async () => {
    wrapper = mount(defineComponent({
        setup() {
            provideLocale(en)
            return () => h('div', { dir: 'rtl' }, [
                h(MonthPickerPanel, { modelValue: new Date(2026, 5, 1) }),
            ])
        },
    }))

    const grid = page.getByRole('grid', { name: 'Select month' })
    const cell = (name: string) => grid.getByRole('gridcell', { name, exact: true })
    const june = cell('Jun').element() as HTMLButtonElement
    expect(cell('Jul').element().getBoundingClientRect().left).toBeLessThan(june.getBoundingClientRect().left)
    june.focus()
    await userEvent.keyboard('[ArrowLeft]')
    await expect.element(cell('Jul')).toHaveFocus()
    await userEvent.keyboard('[ArrowRight]')
    await expect.element(cell('Jun')).toHaveFocus()
    await userEvent.keyboard('[ArrowDown]')
    await expect.element(cell('Oct')).toHaveFocus()
})

it.each([
    {
        name: 'Select month',
        component: MonthPicker,
        model: new Date(2026, 5, 1),
        minDate: new Date(2026, 1, 1),
        maxDate: new Date(2026, 10, 30),
        widths: [4, 4, 4],
        selected: 'Jun',
        right: 'Jul',
        bottom: 'Nov',
        first: 'Feb',
    },
    {
        name: 'Select year',
        component: YearPicker,
        model: new Date(2024, 5, 1),
        minDate: new Date(2021, 0, 1),
        maxDate: new Date(2029, 11, 31),
        widths: [4, 4, 4],
        selected: '2024',
        right: '2025',
        bottom: '2029',
        first: '2021',
    },
])('navigates named rows and returns focus from $name', async (scenario) => {
    const value = ref<Date | null>(scenario.model)
    wrapper = mount(defineComponent({
        setup() {
            provideLocale(en)
            return () => h(scenario.component, {
                modelValue: value.value,
                minDate: scenario.minDate,
                maxDate: scenario.maxDate,
                clearable: true,
                'onUpdate:modelValue': (date: Date | null) => { value.value = date },
            })
        },
    }))

    const trigger = page.getByRole('combobox', { name: scenario.name })
    await trigger.click()
    const grid = page.getByRole('grid', { name: scenario.name })
    await expect.element(grid).toBeVisible()
    const cells = (name: string) => grid.getByRole('gridcell', { name, exact: true })
    const rowSizes = grid.getByRole('row').elements().map(row => row.querySelectorAll('[role="gridcell"]').length)
    expect(rowSizes).toEqual(scenario.widths)
    await expect.element(cells(scenario.selected)).toHaveAttribute('aria-selected', 'true')
    expect(grid.element().querySelectorAll('[role="gridcell"][tabindex="0"]')).toHaveLength(1)

    const clear = page.getByRole('dialog').getByRole('button', { name: 'Clear' }).element() as HTMLElement
    clear.focus()
    await userEvent.tab({ shift: true })
    await expect.element(cells(scenario.selected)).toHaveFocus()

    await userEvent.keyboard('[ArrowRight]')
    await expect.element(cells(scenario.right)).toHaveFocus()
    await userEvent.keyboard('[ArrowDown]')
    await expect.element(cells(scenario.bottom)).toHaveFocus()
    await userEvent.keyboard('[End]')
    await expect.element(cells(scenario.bottom)).toHaveFocus()
    await userEvent.keyboard('{Control>}[Home]{/Control}')
    await expect.element(cells(scenario.first)).toHaveFocus()
    await userEvent.keyboard('[ArrowLeft]')
    await expect.element(cells(scenario.first)).toHaveFocus()
    await userEvent.keyboard('{Control>}[End]{/Control}')
    await expect.element(cells(scenario.bottom)).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect.element(cells(scenario.bottom)).toHaveAttribute('aria-selected', 'true')
    await userEvent.keyboard('{Escape}')
    await expect.element(grid).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
})
