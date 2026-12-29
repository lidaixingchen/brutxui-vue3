import { afterEach, describe, expect, it } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import { parseFormattedDate } from '@/lib/date'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import DatePicker from './DatePicker.vue'
import DateTimePicker from './DateTimePicker.vue'
import DatePickerRange from './DatePickerRange.vue'
import MonthPicker from './MonthPicker.vue'
import WeekPicker from './WeekPicker.vue'
import YearPicker from './YearPicker.vue'

declare module 'vitest/browser' {
    interface BrowserCommands {
        pressPrimaryPointer: () => Promise<void>
        releasePrimaryPointer: () => Promise<void>
    }
}

const SIZES = ['sm', 'default', 'lg'] as const
const VALUE = new Date(2026, 10, 5, 13, 42)
const RANGE_VALUE = [VALUE, new Date(2026, 10, 9, 13, 42)] as const
const HOST_STYLE = { margin: '3rem', width: '20rem' }
const NARROW_TRIGGER_WIDTH = '15rem'
const COMPACT_TRIGGER_WIDTH = '12rem'
const TIGHT_TRIGGER_WIDTH = '9rem'
const MIN_CLEAR_TARGET = 24
const POINTER_REST_STYLE = { position: 'fixed', left: '0', top: '0', width: '1rem', height: '1rem' }
const PICKERS: { name: string; component: Component }[] = [
    { name: 'DatePicker', component: DatePicker },
    { name: 'DateTimePicker', component: DateTimePicker },
    { name: 'DatePickerRange', component: DatePickerRange },
    { name: 'MonthPicker', component: MonthPicker },
    { name: 'WeekPicker', component: WeekPicker },
    { name: 'YearPicker', component: YearPicker },
]
const CALENDAR_PICKERS: { name: string; component: Component; hasHiddenInput: boolean }[] = [
    { name: 'DatePicker', component: DatePicker, hasHiddenInput: true },
    { name: 'DateTimePicker', component: DateTimePicker, hasHiddenInput: true },
    { name: 'DatePickerRange', component: DatePickerRange, hasHiddenInput: false },
]
const CLEAR_PICKERS: { name: string; component: Component; hasHiddenInput: boolean }[] = [
    ...CALENDAR_PICKERS,
    { name: 'MonthPicker', component: MonthPicker, hasHiddenInput: true },
    { name: 'WeekPicker', component: WeekPicker, hasHiddenInput: true },
    { name: 'YearPicker', component: YearPicker, hasHiddenInput: true },
]

let wrapper: ReturnType<typeof mount> | undefined

function mountPicker(component: Component, props: Record<string, unknown> = {}) {
    wrapper = mount(defineComponent({
        setup: () => () => h('div', { style: HOST_STYLE }, [
            h('div', { 'data-pointer-rest': '', style: POINTER_REST_STYLE }),
            h(component, {
                modelValue: component === DatePickerRange ? RANGE_VALUE : VALUE,
                clearable: true,
                ...props,
            }),
        ]),
    }))
    return wrapper.element
}

function mountControlledPicker(component: Component, props: Record<string, unknown> | (() => Record<string, unknown>) = {}) {
    const modelValue = ref<unknown>(component === DatePickerRange ? RANGE_VALUE : VALUE)
    const emitted = {
        updates: [] as unknown[],
        changes: [] as unknown[],
        opens: [] as unknown[],
        closes: [] as unknown[],
    }

    wrapper = mount(defineComponent({
        setup: () => () => h('form', { 'data-picker-form': '' }, [
            h(component, {
                clearable: true,
                name: 'selected-date',
                ...(typeof props === 'function' ? props() : props),
                modelValue: modelValue.value,
                'onUpdate:modelValue': (value: unknown) => {
                    emitted.updates.push(value)
                    modelValue.value = value
                },
                onChange: (value: unknown) => emitted.changes.push(value),
                onOpen: () => emitted.opens.push(undefined),
                onClose: () => emitted.closes.push(undefined),
            }),
        ]),
    }))

    return { root: wrapper.element, emitted }
}

async function settleMovement() {
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    await Promise.all(wrapper!.element.getAnimations({ subtree: true })
        .map(animation => animation.finished.catch(() => undefined)))
}

function getControls(root: Element) {
    return {
        trigger: root.querySelector<HTMLElement>('[role="combobox"]')!,
        clear: root.querySelector<HTMLButtonElement>('button[aria-label="清除"], button[aria-label="Clear"]'),
        pointerRest: root.querySelector<HTMLElement>('[data-pointer-rest]')!,
    }
}

afterEach(() => {
    wrapper?.unmount()
    wrapper = undefined
})

describe('日历面板的键盘入口', () => {
    it.each([DatePicker, DatePickerRange, WeekPicker, DateTimePicker])(
        '$__name 展开后可直接用方向键选择日期，关闭后回到触发按钮',
        async component => {
            const root = mountPicker(component, { clearable: false })
            const { trigger } = getControls(root)
            trigger.focus()
            await userEvent.keyboard('{Enter}')
            const focusedDay = () => document.querySelector<HTMLElement>('.vc-day.in-month .vc-day-content:focus')
            await expect.poll(() => focusedDay()?.getAttribute('aria-disabled')).toBe('false')
            const start = Number(focusedDay()!.textContent)
            if (component !== WeekPicker) expect(start).toBe(VALUE.getDate())
            await userEvent.keyboard('{ArrowRight}')
            await expect.poll(() => Number(focusedDay()?.textContent)).toBe(start + 1)
            await userEvent.keyboard('{Escape}')
            await expect.element(trigger).toHaveFocus()
        },
    )

    it('可用的快捷项优先获得焦点', async () => {
        const root = mountPicker(DatePicker, { shortcuts: [{ label: '选定日', value: VALUE }] })
        getControls(root).trigger.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: '选定日' })).toHaveFocus()
        await expect.poll(() => document.querySelector('.vc-day.in-month')).toBeTruthy()
        await expect.element(page.getByRole('option', { name: '选定日' })).toHaveFocus()
    })
})

describe('Date picker selected value layout', () => {
    it.each(PICKERS)('$name 极窄栏中的读数独占一行，清除与展开按钮对齐', async ({ component }) => {
        const root = mountPicker(component) as HTMLElement
        root.style.width = TIGHT_TRIGGER_WIDTH
        await document.fonts.ready
        const { trigger, clear } = getControls(root)
        const label = trigger.querySelector<HTMLElement>('.font-mono')!
        const arrow = trigger.querySelector('svg:last-child')!.getBoundingClientRect()
        const action = clear!.getBoundingClientRect()
        const text = label.getBoundingClientRect()
        expect(text.top).toBeGreaterThanOrEqual(action.bottom)
        expect(text.right).toBeGreaterThan(action.right)
        expect(action.right).toBeLessThan(arrow.left)
        expect(action.top + action.height / 2).toBeCloseTo(arrow.top + arrow.height / 2, 0)
        expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth)
        expect(trigger.scrollHeight).toBeLessThanOrEqual(trigger.clientHeight)
    })

    it.each([{ modelValue: null }, { modelValue: RANGE_VALUE }])('日期范围窄栏中的英文分隔词保持完整 %#', async ({ modelValue }) => {
        const root = mountPicker(DatePickerRange, {
            modelValue, separator: 'to', startPlaceholder: 'Start date', endPlaceholder: 'End date',
        }) as HTMLElement
        root.style.width = TIGHT_TRIGGER_WIDTH
        const { trigger } = getControls(root)
        await document.fonts.ready
        const separator = [...trigger.querySelectorAll('span')].find(n => n.textContent === 'to')!
        const text = document.createRange()
        text.selectNodeContents(separator)
        expect(text.getClientRects()).toHaveLength(1)
    })

    it.each(PICKERS)('$name 只读时保留键盘入口并告知用户面板不可操作', async ({ component }) => {
        const { trigger, clear, pointerRest } = getControls(mountPicker(component, { readonly: true }))
        expect(clear).toBeNull()
        expect(trigger.getAttribute('aria-disabled')).toBe('true')
        await userEvent.hover(pointerRest)
        await settleMovement()
        const before = trigger.getBoundingClientRect()
        await userEvent.hover(trigger)
        await settleMovement()
        expect(trigger.getBoundingClientRect().x).toBe(before.x)
        expect(trigger.getBoundingClientRect().y).toBe(before.y)
        trigger.focus()
        await userEvent.keyboard('{Enter}')
        expect(document.activeElement).toBe(trigger)
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
    })

    it.each(PICKERS)('$name 窄栏中保留完整读数，宽度恢复后显示日历图标', async ({ component }) => {
        const root = mountPicker(component, { size: 'lg' }) as HTMLElement
        root.style.width = COMPACT_TRIGGER_WIDTH
        const { trigger } = getControls(root)
        const value = trigger.querySelector<HTMLElement>('.font-mono')!
        const calendar = trigger.querySelector('svg')!
        await document.fonts.ready
        expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth)
        expect(trigger.scrollHeight).toBeLessThanOrEqual(trigger.clientHeight)
        const bounds = trigger.getBoundingClientRect()
        const text = value.getBoundingClientRect()
        expect(text.top + text.height / 2).toBeCloseTo(bounds.top + bounds.height / 2, 0)
        expect(calendar.getBoundingClientRect().width).toBe(0)
        root.style.width = HOST_STYLE.width
        expect(calendar.getBoundingClientRect().width).toBeGreaterThan(0)
    })

    it.each([DatePicker, WeekPicker, MonthPicker, YearPicker])('$__name 的长占位文字保持单行', async component => {
        const root = mountPicker(component, {
            modelValue: null, placeholder: '选择一个希望自动提醒的日期以便持续跟进审查结果',
        }) as HTMLElement
        root.style.width = COMPACT_TRIGGER_WIDTH
        const { trigger } = getControls(root)
        const label = trigger.querySelector<HTMLElement>('.font-mono')!
        expect(getComputedStyle(label).whiteSpace).toBe('nowrap')
        expect(trigger.scrollHeight).toBeLessThanOrEqual(trigger.clientHeight)
    })

    it('长日期格式随窄栏换行，选中值全部可读', async () => {
        const root = mountPicker(DatePicker, { displayFormat: 'YYYY 年 MM 月 DD 日' }) as HTMLElement
        root.style.width = COMPACT_TRIGGER_WIDTH
        const { trigger } = getControls(root)
        const value = trigger.querySelector<HTMLElement>('.font-mono')!
        const range = document.createRange()
        range.selectNodeContents(value)
        expect(range.getClientRects().length).toBeGreaterThan(1)
        expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth)
        expect(trigger.scrollHeight).toBeLessThanOrEqual(trigger.clientHeight)
    })

    it.each([
        { component: DatePickerRange, values: ['2026-11-05', '2026-11-09'] },
        { component: DateTimePicker, values: ['2026-11-05', '13:42'] },
    ])('shows both parts of a selected value inside a narrow trigger', async ({ component, values }) => {
        const root = mountPicker(component) as HTMLElement
        root.style.width = COMPACT_TRIGGER_WIDTH
        const { trigger, clear } = getControls(root)
        await document.fonts.ready

        const label = trigger.querySelector('.font-mono')!
        const bounds = label.getBoundingClientRect()
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT)
        const lines = new Set<number>()
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.textContent?.trim()) continue
            const range = document.createRange()
            range.selectNodeContents(node)
            for (const rect of range.getClientRects()) {
                expect(rect.right).toBeLessThanOrEqual(bounds.right)
                expect(rect.bottom).toBeLessThanOrEqual(bounds.bottom)
                lines.add(rect.top)
            }
        }
        for (const value of values) expect(label.textContent).toContain(value)
        expect(lines.size).toBeGreaterThan(1)
        expect(clear!.getBoundingClientRect().left).toBeGreaterThanOrEqual(bounds.right)
    })
})

describe.each(PICKERS)('$name dialog semantics', ({ component }) => {
    it('opens one named dialog', async () => {
        const ariaLabel = 'Choose a delivery date'
        const root = mountPicker(component, { ariaLabel })

        await userEvent.click(getControls(root).trigger)

        const dialogs = document.querySelectorAll('[role="dialog"]')
        expect(dialogs).toHaveLength(1)
        const panel = dialogs[0].querySelector('[role="presentation"]')
        expect(panel).not.toBeNull()
        expect(panel?.hasAttribute('aria-label')).toBe(false)
        expect(document.getElementById(getControls(root).trigger.getAttribute('aria-controls')!)).toBe(dialogs[0])
        await expect.element(page.getByRole('dialog')).toHaveAccessibleName(ariaLabel)
    })
})

describe.each(PICKERS)('$name external accessible name', ({ component }) => {
    it('面板和触发器使用同一原生标签并跟随改名', async () => {
        const id = 'dispatch-date'
        const root = mountPicker(component, { id })
        const label = document.createElement('label')
        label.htmlFor = id
        label.textContent = '发货日期'
        root.prepend(label)
        const { trigger } = getControls(root)
        await userEvent.click(trigger)
        const dialog = page.getByRole('dialog')
        await expect.element(dialog).toBeVisible()
        await expect.element(trigger).toHaveAccessibleName(label.textContent)
        await expect.element(dialog).toHaveAccessibleName(label.textContent)

        label.textContent = '预计发货日期'
        await expect.element(dialog).toHaveAccessibleName(label.textContent)
        await expect.element(trigger).toHaveAccessibleName(label.textContent)
    })

    it.each(['ariaLabelledby', 'aria-labelledby'])('触发器和面板共用 %s 关联的名称', async attribute => {
        const labelId = 'delivery-date-label'
        const label = document.createElement('span')
        label.id = labelId
        label.textContent = 'Delivery date'
        document.body.append(label)

        try {
            const root = mountPicker(component, {
                ariaLabel: 'Fallback date label',
                [attribute]: labelId,
            })
            const { trigger } = getControls(root)
            await expect.element(trigger).toHaveAccessibleName('Delivery date')
            await userEvent.click(trigger)

            const dialog = page.getByRole('dialog')
            await expect.element(dialog).toHaveAccessibleName('Delivery date')
            await expect.element(dialog).toHaveAttribute('aria-labelledby', labelId)
        } finally {
            label.remove()
        }
    })
})

describe.each(PICKERS)('$name trigger movement', ({ component }) => {
    it.each(SIZES)('keeps the clear action aligned during %s hover motion', async size => {
        const root = mountPicker(component, { size })
        const { trigger, clear, pointerRest } = getControls(root)
        expect(clear).not.toBeNull()
        await userEvent.hover(pointerRest)
        await settleMovement()
        const triggerBefore = trigger.getBoundingClientRect()
        const clearBefore = clear!.getBoundingClientRect()

        await userEvent.hover(trigger)
        await settleMovement()
        const triggerAfter = trigger.getBoundingClientRect()
        const clearAfter = clear!.getBoundingClientRect()

        expect(triggerAfter.x).toBe(triggerBefore.x)
        expect(triggerAfter.y).toBeLessThan(triggerBefore.y)
        expect(clearAfter.x - triggerAfter.x).toBeCloseTo(clearBefore.x - triggerBefore.x)
        expect(clearAfter.y - triggerAfter.y).toBeCloseTo(clearBefore.y - triggerBefore.y)
    })

    it.each(SIZES)('keeps the clear action aligned during %s press motion', async size => {
        const root = mountPicker(component, { size })
        const { trigger, clear, pointerRest } = getControls(root)
        expect(clear).not.toBeNull()
        await userEvent.hover(pointerRest)
        await settleMovement()
        await userEvent.hover(trigger)
        await expect.poll(() => trigger.matches(':hover')).toBe(true)
        await settleMovement()
        const triggerBefore = trigger.getBoundingClientRect()
        const clearBefore = clear!.getBoundingClientRect()

        await commands.pressPrimaryPointer()
        try {
            await expect.poll(() => trigger.matches(':active')).toBe(true)
            await settleMovement()
            expect(trigger.matches(':active')).toBe(true)
            const triggerAfter = trigger.getBoundingClientRect()
            const clearAfter = clear!.getBoundingClientRect()
            const triggerDelta = [triggerAfter.x - triggerBefore.x, triggerAfter.y - triggerBefore.y]
            const clearDelta = [clearAfter.x - clearBefore.x, clearAfter.y - clearBefore.y]

            expect(triggerDelta[0]).toBe(0)
            expect(triggerDelta[1]).toBeGreaterThan(0)
            expect(clearDelta[0]).toBeCloseTo(triggerDelta[0])
            expect(clearDelta[1]).toBeCloseTo(triggerDelta[1])
        } finally {
            await commands.releasePrimaryPointer()
        }
    })

    it('keeps the disabled trigger stationary and hides its clear action', async () => {
        const root = mountPicker(component, { disabled: true })
        const { trigger, clear, pointerRest } = getControls(root)
        const control = trigger.parentElement!
        expect((trigger as HTMLButtonElement).disabled).toBe(true)
        expect(clear).toBeNull()
        expect(getComputedStyle(control).pointerEvents).toBe('none')
        const controlBefore = control.getBoundingClientRect()
        const triggerBefore = trigger.getBoundingClientRect()
        await userEvent.hover(pointerRest)
        await settleMovement()
        const controlAfter = control.getBoundingClientRect()
        const triggerAfter = trigger.getBoundingClientRect()
        expect(controlAfter.x).toBe(controlBefore.x)
        expect(controlAfter.y).toBe(controlBefore.y)
        expect(triggerAfter.x).toBe(triggerBefore.x)
        expect(triggerAfter.y).toBe(triggerBefore.y)
    })
})

describe('DatePickerRange readonly keyboard behavior', () => {
    it('allows forward and backward Tab navigation while keeping Enter and Space inactive', async () => {
        wrapper = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { 'data-before': '' }, 'Before'),
                h(DatePickerRange, { readonly: true }),
                h('button', { 'data-after': '' }, 'After'),
            ]),
        }))

        const root = wrapper.element
        const before = root.querySelector<HTMLButtonElement>('[data-before]')!
        const trigger = root.querySelector<HTMLButtonElement>('[role="combobox"]')!
        const after = root.querySelector<HTMLButtonElement>('[data-after]')!

        await userEvent.tab()
        expect(document.activeElement).toBe(before)
        await userEvent.tab()
        expect(document.activeElement).toBe(trigger)
        await userEvent.tab()
        expect(document.activeElement).toBe(after)

        await userEvent.tab({ shift: true })
        expect(document.activeElement).toBe(trigger)
        await userEvent.keyboard('{Enter}')
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
        await userEvent.keyboard('{Space}')
        expect(trigger.getAttribute('aria-expanded')).toBe('false')

        await userEvent.tab({ shift: true })
        expect(document.activeElement).toBe(before)
    })
})

describe.each(CALENDAR_PICKERS)('$name readonly transition', ({ component }) => {
    it('cancels the open panel and restores interaction when editing resumes', async () => {
        const readonly = ref(false)
        const { root, emitted } = mountControlledPicker(component, () => ({ readonly: readonly.value }))
        const { trigger } = getControls(root)

        await userEvent.click(trigger)
        expect(trigger.getAttribute('aria-expanded')).toBe('true')
        const panel = document.querySelector<HTMLElement>('[role="dialog"]')!
        const panelButtons = Array.from(panel.querySelectorAll('button')).filter(button =>
            /^(Clear|清除|Confirm|确认)$/.test(button.textContent?.trim() ?? ''),
        )
        expect(panelButtons).toHaveLength(2)
        readonly.value = true
        await nextTick()

        expect(trigger.getAttribute('aria-expanded')).toBe('false')
        expect(getControls(root).clear).toBeNull()
        for (const button of panelButtons) button.click()
        trigger.click()
        trigger.focus()
        await userEvent.keyboard('{Enter}{Space}')
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
        expect(emitted.updates).toEqual([])
        expect(emitted.changes).toEqual([])
        expect(emitted.opens).toHaveLength(1)
        expect(emitted.closes).toHaveLength(1)

        readonly.value = false
        await nextTick()
        await userEvent.click(trigger)
        expect(trigger.getAttribute('aria-expanded')).toBe('true')
        expect(emitted.opens).toHaveLength(2)
    })
})

describe.each([
    { component: DatePicker, format: 'YYYY-MM-DD', type: 'date' },
    { component: DateTimePicker, format: 'YYYY-MM-DD HH:mm:ss', type: 'datetime-local' },
])('calendar year form submission with $type', ({ component, format, type }) => {
    it.each(['0099', '0100', '0999', '2026'])('selects a day in year %s and submits its date', async (year) => {
        const date = new Date(2026, 0, 5)
        date.setFullYear(Number(year))
        if (type === 'datetime-local') date.setHours(14, 30, 45)
        const model = ref<Date | null>(date)
        const updates: Array<Date | null> = []
        const changes: Array<Date | null> = []
        const fieldName = 'selected-date'
        wrapper = mount(defineComponent({
            setup: () => () => h('form', [
                h(component, {
                    name: fieldName,
                    modelValue: model.value,
                    showSeconds: true,
                    clearable: true,
                    'onUpdate:modelValue': (value: Date | null) => {
                        updates.push(value)
                        model.value = value
                    },
                    onChange: (value: Date | null) => changes.push(value),
                }),
            ]),
        }))

        await userEvent.click(getControls(wrapper.element).trigger)
        await expect.poll(() => document.querySelector('.vc-title')?.textContent).toContain(year)
        const findDay = () => Array.from(document.querySelectorAll<HTMLElement>('.vc-day:not(.is-not-in-month) [role="button"]'))
            .find(element => element.textContent?.trim() === '6')
        await expect.poll(findDay).toBeDefined()
        const dayButton = findDay()!
        expect(dayButton.getAttribute('aria-label')).toContain(String(Number(year)))
        await userEvent.click(dayButton)
        const confirm = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button'))
            .find(button => /^(Confirm|确认)$/.test(button.textContent?.trim() ?? ''))!
        await userEvent.click(confirm)
        expect(updates).toHaveLength(2)
        expect(changes).toEqual([model.value])
        expect(model.value?.getFullYear()).toBe(Number(year))
        expect(model.value?.getDate()).toBe(6)

        const day = `${year}-01-06`
        const expected = type === 'date' ? day : `${day} 14:30:45`
        const submitted = new FormData(wrapper.element as HTMLFormElement).get(fieldName)
        expect(submitted).toBe(expected)
        const parsed = parseFormattedDate(String(submitted), format)
        if (type === 'date') {
            const midnight = new Date(model.value!)
            midnight.setHours(0, 0, 0, 0)
            expect(parsed).toEqual(midnight)
        } else {
            expect(parsed).toEqual(model.value)
        }
        const native = document.createElement('input')
        native.type = type
        native.value = String(submitted)
        expect(native.value).toBe(expected.replace(' ', 'T'))
    })
})

describe.each(CLEAR_PICKERS)('$name clear action focus', ({ component, hasHiddenInput }) => {
    it.each(SIZES)('%s 清除按钮在两种阅读方向下都独立于日期和下拉图标', async size => {
        const root = mountPicker(component, { size }) as HTMLElement
        root.style.width = NARROW_TRIGGER_WIDTH
        const { trigger, clear } = getControls(root)
        for (const dir of ['rtl', 'ltr']) {
            root.dir = dir
            const label = trigger.querySelector('.font-mono')!.getBoundingClientRect()
            const arrow = [...trigger.querySelectorAll('svg')].at(-1)!.getBoundingClientRect()
            const action = clear!.getBoundingClientRect()
            const [left, right] = dir === 'ltr' ? [label, arrow] : [arrow, label]
            expect(action.left).toBeGreaterThan(left.right)
            expect(action.right).toBeLessThan(right.left)
            expect(Math.min(action.width, action.height)).toBeGreaterThanOrEqual(MIN_CLEAR_TARGET)
            expect(trigger.scrollWidth).toBeLessThanOrEqual(trigger.clientWidth)
        }
    })

    it('returns focus to the trigger after controlled keyboard clearing', async () => {
        const { root, emitted } = mountControlledPicker(component)
        const { trigger, clear } = getControls(root)
        expect(clear).not.toBeNull()
        expect(clear!.classList.contains('focus-visible:ring-2')).toBe(true)

        await userEvent.tab()
        expect(document.activeElement).toBe(trigger)
        await userEvent.tab()
        expect(document.activeElement).toBe(clear)
        if (hasHiddenInput) {
            expect(new FormData(root as HTMLFormElement).get('selected-date')).not.toBe('')
        }

        await userEvent.keyboard('{Enter}')
        await nextTick()

        expect(root.querySelector('button[aria-label="清除"], button[aria-label="Clear"]')).toBeNull()
        expect(document.activeElement).toBe(trigger)
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
        expect(emitted.updates).toEqual([null])
        expect(emitted.changes).toEqual([null])
        expect(emitted.opens).toHaveLength(0)
        expect(emitted.closes).toHaveLength(0)
        if (hasHiddenInput) {
            expect(new FormData(root as HTMLFormElement).get('selected-date')).toBe('')
        }
    })

    it.each([
        { name: 'disabled', props: { disabled: true } },
        { name: 'readonly', props: { readonly: true } },
    ])('keeps a $name value out of the clear path', async ({ props }) => {
        const { root, emitted } = mountControlledPicker(component, props)
        const { clear, trigger } = getControls(root)
        expect(clear).toBeNull()
        if (trigger) {
            if (!('disabled' in props)) trigger.focus()
            if (hasHiddenInput) {
                const fieldValue = new FormData(root as HTMLFormElement).get('selected-date')
                expect(fieldValue === null).toBe('disabled' in props)
                if ('readonly' in props) expect(fieldValue).not.toBe('')
            }
            if (!('disabled' in props)) {
                await userEvent.keyboard('{Enter}')
                await userEvent.keyboard('{Space}')
            }
            expect(trigger.getAttribute('aria-expanded')).toBe('false')
        }
        expect(emitted.updates).toHaveLength(0)
        expect(emitted.changes).toHaveLength(0)
    })
})
