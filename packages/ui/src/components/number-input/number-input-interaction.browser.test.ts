import { afterEach, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import Form from '@/components/form/Form.vue'
import FormField from '@/components/form/FormField.vue'
import NumberInput from './NumberInput.vue'

const name = 'quantity'
let wrapper: ReturnType<typeof mount> | undefined

afterEach(() => wrapper?.unmount())

function mountField(props: InstanceType<typeof NumberInput>['$props']) {
    const submitted = vi.fn()
    wrapper = mount({
        render: () => h('form', {
            onSubmit(event: Event) {
                event.preventDefault()
                submitted(new FormData(event.target as HTMLFormElement).get(name))
            },
        }, [
            h(NumberInput, { name, ...props }),
            h('button', { type: 'submit' }, '提交'),
        ]),
    })
    const form = wrapper.element as HTMLFormElement
    return {
        form,
        input: form.querySelector<HTMLInputElement>('[role="spinbutton"]')!,
        field: page.getByRole('spinbutton'),
        increment: page.getByRole('button', { name: '增加数值' }),
        decrement: page.getByRole('button', { name: '减少数值' }),
        formValue: () => new FormData(form).get(name),
        submitted,
    }
}

it.each(['split', 'stacked'] as const)('从 %s 切换布局时保留编辑焦点、光标和未提交的草稿', async initial => {
    const layout = ref<'split' | 'stacked'>(initial)
    const update = vi.fn()
    const onInput = vi.fn()
    const onBlur = vi.fn()
    const { field, input, formValue } = mountField({
        get layout() { return layout.value },
        defaultValue: 3,
        onInput,
        onBlur,
        'onUpdate:modelValue': update,
    })
    await field.fill('85')
    const position = 1
    input.setSelectionRange(position, position)
    expect(onInput).toHaveBeenCalledTimes(1)
    layout.value = initial === 'split' ? 'stacked' : 'split'
    await nextTick()
    expect(field.element()).toBe(input)
    expect(document.activeElement).toBe(input)
    expect(input.selectionStart).toBe(position)
    expect(input.selectionEnd).toBe(position)
    expect(input.value).toBe('85')
    expect(formValue()).toBe('3')
    expect(update).not.toHaveBeenCalled()
    expect(onBlur).not.toHaveBeenCalled()
    await userEvent.keyboard('{ArrowUp}')
    expect(update).toHaveBeenCalledExactlyOnceWith(86)
    expect(formValue()).toBe('86')
})

it.each(['接受', '拒绝', '忽略', '非受控'] as const)('确认清空后保持数值、文本和原生表单一致（%s）', async (mode) => {
    const initialValue = 5
    const defaultValue = 3
    const model = ref<number | null>(initialValue)
    const update = vi.fn((value: number | null) => {
        if (mode === '接受') model.value = value
        if (mode === '拒绝') model.value = initialValue
    })
    const { form, field, formValue, submitted } = mountField({
        required: true,
        defaultValue,
        get modelValue() { return mode === '非受控' ? undefined : model.value },
        'onUpdate:modelValue': mode === '忽略' ? undefined : update,
    })

    await field.fill('')
    await userEvent.keyboard('{Enter}{Tab}')

    const acceptsEmpty = mode === '接受' || mode === '非受控'
    const afterClear = acceptsEmpty ? '' : String(initialValue)
    await expect.element(field).toHaveValue(afterClear)
    expect(formValue()).toBe(afterClear)
    expect(form.checkValidity()).toBe(!acceptsEmpty)
    expect(model.value).toBe(mode === '接受' ? null : initialValue)
    if (mode !== '忽略') expect(update).toHaveBeenCalledExactlyOnceWith(null)
    if (acceptsEmpty) expect(submitted).not.toHaveBeenCalled()
    else expect(submitted).toHaveBeenCalledExactlyOnceWith(afterClear)

    form.reset()
    const reset = mode === '非受控' ? String(defaultValue) : afterClear
    expect(formValue()).toBe(reset)
    await expect.element(field).toHaveValue(reset)
    if (mode !== '忽略') expect(update).toHaveBeenCalledTimes(1)
})

it('离开输入框时提交清空，后续输入仍按当前语言解析', async () => {
    const update = vi.fn()
    const { field, formValue } = mountField({ defaultValue: 5, stepSnapping: false, locale: 'de-DE', 'onUpdate:modelValue': update })
    await field.fill('')
    await userEvent.keyboard('{Tab}')
    expect(update).toHaveBeenCalledExactlyOnceWith(null)
    expect(formValue()).toBe('')

    await field.fill('1.234,5')
    await userEvent.keyboard('{Tab}')
    expect(update).toHaveBeenLastCalledWith(1234.5)
    await expect.element(field).toHaveValue('1.234,5')
    expect(formValue()).toBe('1234.5')
})

it.each([
    { layout: 'split', mode: '非受控', timing: '立即' },
    { layout: 'stacked', mode: '受控', timing: '立即' },
    { layout: 'stacked', mode: '非受控', timing: '更新后' },
    { layout: 'split', mode: '受控', timing: '更新后' },
] as const)('失焦后同一帧重新编辑，保留并提交最新草稿（$layout，$mode，$timing）', async ({ layout, mode, timing }) => {
    const model = ref<number | null>(null)
    const update = vi.fn((value: number | null) => { model.value = value })
    const { field, input, formValue } = mountField({
        layout,
        get modelValue() { return mode === '受控' ? model.value : undefined },
        'onUpdate:modelValue': update,
    })
    await field.fill('8')
    input.blur()
    if (timing === '更新后') await nextTick()
    expect(update).toHaveBeenCalledExactlyOnceWith(8)
    update.mockClear()

    input.select()
    expect(document.execCommand('insertText', false, '7')).toBe(true)
    expect(input.value).toBe('7')
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))

    expect(input.value).toBe('7')
    expect(formValue()).toBe('8')
    expect(update).not.toHaveBeenCalled()
    input.blur()
    expect(update).toHaveBeenCalledExactlyOnceWith(7)
    await expect.element(field).toHaveAttribute('aria-valuenow', '7')
    expect(formValue()).toBe('7')
})

it('父级在后续更新中设置先前提交的数值时覆盖当前草稿', async () => {
    const model = ref(1)
    const update = vi.fn()
    const { field, input, formValue } = mountField({
        get modelValue() { return model.value },
        'onUpdate:modelValue': update,
    })
    await field.fill('8')
    input.blur()
    await nextTick()
    expect(input.value).toBe('1')

    await field.fill('7')
    model.value = 8
    await nextTick()
    expect(input.value).toBe('8')
    input.blur()
    expect(update).toHaveBeenCalledExactlyOnceWith(8)
    expect(formValue()).toBe('8')
})

it.each([
    { mode: '非受控', layout: 'split', value: 0.24, display: '0.2' },
    { mode: '受控', layout: 'stacked', value: 0.86, display: '0.9' },
    { mode: '无默认值', layout: 'split', value: null, display: '' },
] as const)('重置后立即失焦并提交原有精度（$mode）', async ({ mode, layout, value, display }) => {
    const update = vi.fn()
    const { field, form, input, formValue, submitted } = mountField({
        defaultValue: value === null ? undefined : 0.24,
        modelValue: mode === '受控' ? value : undefined,
        layout,
        locale: 'en-US',
        required: value !== null,
        stepSnapping: false,
        formatOptions: { maximumFractionDigits: 1 },
        'onUpdate:modelValue': update,
    })
    if (mode !== '受控') {
        await field.fill('0.8')
        input.blur()
        await expect.element(field).toHaveAttribute('aria-valuenow', '0.8')
    }
    update.mockClear()
    await field.fill('0.7')

    form.reset()
    input.blur()
    form.requestSubmit()

    const submittedValue = String(value ?? '')
    expect(input.value).toBe(display)
    expect(submitted).toHaveBeenCalledExactlyOnceWith(submittedValue)
    await expect.element(field).toHaveValue(display)
    expect(input.getAttribute('aria-valuenow')).toBe(value === null ? null : submittedValue)
    expect(formValue()).toBe(submittedValue)
    expect(update).not.toHaveBeenCalled()
})

it.each([
    { mode: '取消重置', edit: undefined, wait: false, expected: 0.7 },
    { mode: '重置后继续编辑', edit: '0.6', wait: true, expected: 0.6 },
    { mode: '重置后立即重新输入原值', edit: '0.8', wait: false, expected: 0.8 },
])('$mode 后失焦提交当前草稿', async ({ mode, edit, wait, expected }) => {
    const update = vi.fn()
    const { field, form, input, formValue } = mountField({
        defaultValue: 0.24,
        locale: 'en-US',
        stepSnapping: false,
        formatOptions: { maximumFractionDigits: 1 },
        'onUpdate:modelValue': update,
    })
    await field.fill('0.8')
    input.blur()
    await expect.element(field).toHaveAttribute('aria-valuenow', '0.8')
    update.mockClear()
    await field.fill('0.7')

    if (mode === '取消重置') form.addEventListener('reset', event => event.preventDefault(), { once: true })
    form.reset()
    if (edit !== undefined) {
        input.select()
        expect(document.execCommand('insertText', false, edit)).toBe(true)
        if (wait) await nextTick()
        expect(input.value).toBe(edit)
    }
    input.blur()

    expect(update).toHaveBeenCalledExactlyOnceWith(expected)
    await expect.element(field).toHaveAttribute('aria-valuenow', String(expected))
    await expect.poll(formValue).toBe(String(expected))
})

it.each([
    { edit: '0.6', wait: true },
    { edit: '0.8', wait: false },
])('FormField 恢复初值时保留重置后输入的 $edit', async ({ edit, wait }) => {
    const update = vi.fn()
    type FieldSlot = { componentField: Record<string, unknown> & { 'onUpdate:modelValue': (value: number | null) => void } }
    wrapper = mount({
        render: () => h(Form, { initialValues: { [name]: 0.24 } }, () => [
            h(FormField, { name }, {
                default: ({ componentField }: FieldSlot) => h(NumberInput, {
                    ...componentField,
                    locale: 'en-US',
                    stepSnapping: false,
                    formatOptions: { maximumFractionDigits: 1 },
                    'onUpdate:modelValue'(value: number | null) {
                        update(value)
                        componentField['onUpdate:modelValue'](value)
                    },
                }),
            }),
        ]),
    })
    const form = wrapper.element as HTMLFormElement
    const field = page.getByRole('spinbutton')
    const input = field.element() as HTMLInputElement
    await field.fill('0.8')
    input.blur()
    await expect.element(field).toHaveAttribute('aria-valuenow', '0.8')
    update.mockClear()
    await field.fill('0.7')

    form.reset()
    expect(new FormData(form).get(name)).toBe('0.24')
    input.select()
    expect(document.execCommand('insertText', false, edit)).toBe(true)
    if (wait) await nextTick()
    expect(input.value).toBe(edit)
    input.blur()

    expect(update).toHaveBeenCalledExactlyOnceWith(Number(edit))
    await expect.element(field).toHaveAttribute('aria-valuenow', edit)
    await expect.poll(() => new FormData(form).get(name)).toBe(edit)
})

it.each([
    { setting: '语言', afterReset: false, display: '1.234,2' },
    { setting: '语言', afterReset: true, display: '1.234,2' },
    { setting: '格式选项', afterReset: true, display: '1,234.24' },
] as const)('切换$setting后按当前格式显示已提交值（重置后编辑 $afterReset）', async ({ setting, afterReset, display }) => {
    const locale = ref('en-US')
    const precision = ref(1)
    const update = vi.fn()
    const value = 1234.24
    const { field, form, input, formValue } = mountField({
        defaultValue: value,
        get locale() { return locale.value },
        get formatOptions() { return { maximumFractionDigits: precision.value } },
        stepSnapping: false,
        'onUpdate:modelValue': update,
    })
    if (afterReset) {
        input.focus()
        form.reset()
        input.select()
        expect(document.execCommand('insertText', false, '0.6')).toBe(true)
    } else {
        await field.fill('0.6')
    }
    if (setting === '语言') locale.value = 'de-DE'
    else precision.value = 2
    await nextTick()
    input.blur()

    expect(update).not.toHaveBeenCalled()
    await expect.element(field).toHaveValue(display)
    expect(formValue()).toBe(String(value))
})

it('重置后父级下发的新值优先于草稿，即使格式化文本相同', async () => {
    const model = ref(0.24)
    const update = vi.fn()
    const { field, form, input, formValue } = mountField({
        get modelValue() { return model.value },
        locale: 'en-US',
        formatOptions: { maximumFractionDigits: 1 },
        stepSnapping: false,
        'onUpdate:modelValue': update,
    })
    input.focus()
    form.reset()
    input.select()
    expect(document.execCommand('insertText', false, '0.6')).toBe(true)
    model.value = 0.21
    await nextTick()
    input.blur()

    expect(update).not.toHaveBeenCalled()
    await expect.element(field).toHaveValue('0.2')
    expect(formValue()).toBe('0.21')
})

it.each(['readonly', 'disabled'] as const)('%s 禁止按键和步进按钮改值', async (lock) => {
    const update = vi.fn()
    const value = 5
    const { field, input, increment, decrement, formValue } = mountField({
        [lock]: true,
        min: 0, max: 10, defaultValue: value, 'onUpdate:modelValue': update,
    })
    input.focus()
    await userEvent.keyboard('{Home}{End}{ArrowUp}{ArrowDown}{PageUp}{PageDown}{Enter}')
    const wheel = new WheelEvent('wheel', { deltaY: 1, cancelable: true })
    input.dispatchEvent(wheel)
    expect(wheel.defaultPrevented).toBe(false)
    await expect.element(increment).toBeDisabled()
    await expect.element(decrement).toBeDisabled()
    await expect.element(field).toHaveValue(String(value))
    expect(update).not.toHaveBeenCalled()
    expect(formValue()).toBe(lock === 'readonly' ? String(value) : null)
})

it.each(['按钮', '方向键', '键盘点击', '长按', '滚轮'] as const)('%s 使用相同的步进终点', async (method) => {
    const initial = method === '长按' ? 2 : 8
    const max = 10
    const update = vi.fn()
    const { field, input, increment, formValue } = mountField({
        defaultValue: initial, min: 0, max, step: 3, stepSnapping: false, 'onUpdate:modelValue': update,
    })
    await expect.element(increment).toBeEnabled()
    if (method === '按钮') await increment.click()
    if (method === '方向键') {
        input.focus()
        await userEvent.keyboard('{ArrowUp}')
    }
    if (method === '键盘点击') {
        (increment.element() as HTMLButtonElement).focus()
        await userEvent.keyboard('[Space]')
    }
    if (method === '长按') {
        await increment.hover()
        await commands.pressPrimaryPointer()
        try {
            await expect.element(field).toHaveValue(String(max))
        } finally {
            await commands.releasePrimaryPointer()
        }
    }
    if (method === '滚轮') {
        input.focus()
        input.dispatchEvent(new WheelEvent('wheel', { deltaY: 1, cancelable: true }))
        await nextTick()
    }
    await expect.element(field).toHaveValue(String(max))
    await expect.element(increment).toBeDisabled()
    expect(formValue()).toBe(String(max))
    expect(update.mock.calls.map(([value]) => value)).toEqual(method === '长按' ? [5, 8, max] : [max])
})

it('允许最后一个对齐步距并在其后禁用增加按钮', async () => {
    const { field, increment, formValue } = mountField({ defaultValue: 8, min: 0, max: 10, step: 3 })
    await increment.click()
    await expect.element(field).toHaveValue('9')
    await expect.element(increment).toBeDisabled()
    expect(formValue()).toBe('9')
})

it.each([
    { entry: '按钮', layout: 'split' },
    { entry: '方向键', layout: 'stacked' },
    { entry: '滚轮', layout: 'split' },
] as const)('未对齐的受控上界通过$entry步进时保持方向', async ({ entry, layout }) => {
    const max = 0.3
    const step = 0.2
    const model = ref(max)
    const update = vi.fn((value: number | null) => {
        if (value !== null) model.value = value
    })
    const { field, input, increment, decrement, formValue } = mountField({
        get modelValue() { return model.value },
        min: 0, max, step, layout, locale: 'en-US',
        'onUpdate:modelValue': update,
    })
    const wheel = (deltaY: number) => input.dispatchEvent(new WheelEvent('wheel', { deltaY, cancelable: true }))

    await expect.element(increment).toBeDisabled()
    await expect.element(decrement).toBeEnabled()
    input.focus()
    if (entry === '按钮') (increment.element() as HTMLButtonElement).click()
    if (entry === '方向键') await userEvent.keyboard('{ArrowUp}')
    if (entry === '滚轮') wheel(1)
    await expect.element(field).toHaveAttribute('aria-valuenow', String(max))
    await expect.element(field).toHaveAttribute('aria-valuemax', String(max))
    await expect.element(field).toHaveValue(String(max))
    expect(formValue()).toBe(String(max))
    expect(update).not.toHaveBeenCalled()

    if (entry === '按钮') await decrement.click()
    if (entry === '方向键') await userEvent.keyboard('{ArrowDown}')
    if (entry === '滚轮') wheel(-1)
    await expect.element(field).toHaveAttribute('aria-valuenow', String(step))
    expect(formValue()).toBe(String(step))
    expect(update).toHaveBeenCalledExactlyOnceWith(step)
})

it.each([
    { draft: '0.4', direction: 1, entry: '方向键', min: 0, initial: 0.2, next: undefined },
    { draft: '0.4', direction: 1, entry: '按钮', min: 0, initial: 0.2, next: undefined },
    { draft: '0.05', direction: -1, entry: '滚轮', min: 0.1, initial: 0.2, next: undefined },
    { draft: '0.4', direction: -1, entry: '方向键', min: 0, initial: 0.1, next: 0.2 },
    { draft: '0.05', direction: 1, entry: '滚轮', min: 0.1, initial: 0.2, next: 0.3 },
] as const)('越界草稿 $draft 通过$entry按 $direction 步进后提交 $next', async ({ draft, direction, entry, min, initial, next }) => {
    const model = ref<number>(initial)
    const update = vi.fn((value: number | null) => {
        if (value !== null) model.value = value
    })
    const { field, input, increment, decrement, formValue } = mountField({
        get modelValue() { return model.value },
        min, max: 0.3, step: 0.2, locale: 'en-US',
        'onUpdate:modelValue': update,
    })
    await field.fill(draft)
    await expect.element(field).toHaveValue(draft)
    if (entry === '方向键') await userEvent.keyboard(direction > 0 ? '{ArrowUp}' : '{ArrowDown}')
    if (entry === '按钮') await (direction > 0 ? increment : decrement).click()
    if (entry === '滚轮') input.dispatchEvent(new WheelEvent('wheel', { deltaY: direction, cancelable: true }))

    const expected = String(next ?? initial)
    await expect.element(field).toHaveValue(expected)
    await expect.element(field).toHaveAttribute('aria-valuenow', expected)
    expect(formValue()).toBe(expected)
    expect(update.mock.calls).toEqual(next === undefined ? [] : [[next]])
})

it('边界和步进保留实际小数值，即使本地化显示会四舍五入', async () => {
    const update = vi.fn()
    const min = 0.21
    const max = 0.27
    const { field, input, increment, decrement, formValue } = mountField({
        defaultValue: 0.23, min, max, step: 0.01, stepSnapping: false, locale: 'en-US',
        formatOptions: { maximumFractionDigits: 1 }, 'onUpdate:modelValue': update,
    })
    input.focus()
    await userEvent.keyboard('{End}')
    await expect.element(field).toHaveValue('0.3')
    await expect.element(field).toHaveAttribute('aria-valuenow', String(max))
    await expect.element(increment).toBeDisabled()
    expect(formValue()).toBe(String(max))
    await userEvent.keyboard('{ArrowDown}')
    expect(formValue()).toBe('0.26')
    await userEvent.keyboard('{Home}')
    await expect.element(decrement).toBeDisabled()
    expect(formValue()).toBe(String(min))
    expect(update.mock.calls.map(([value]) => value)).toEqual([max, 0.26, min])
})

it.each([
    { draft: '0.5', expected: -1, display: '-1', entry: '方向键', options: {} },
    { draft: '100', expected: 9, display: '9', entry: '按钮', options: { min: 0, max: 10, step: 3 } },
    {
        draft: '1,24', expected: 1.25, display: '1,3', entry: '滚轮',
        options: { step: 0.01, stepSnapping: false, locale: 'de-DE', formatOptions: { maximumFractionDigits: 1 } },
    },
    {
        draft: '($1.24)', expected: -1.25, display: '($1.3)', entry: '方向键',
        options: {
            step: 0.01, stepSnapping: false,
            formatOptions: {
                style: 'currency', currency: 'USD', currencySign: 'accounting', maximumFractionDigits: 1,
            } satisfies Intl.NumberFormatOptions,
        },
    },
])('$entry 从原始草稿 $draft 步进后提交 $expected', async ({ draft, expected, display, entry, options }) => {
    const update = vi.fn()
    const { field, form, input, decrement } = mountField({ defaultValue: 5, locale: 'en-US', ...options, 'onUpdate:modelValue': update })

    await field.fill(draft)
    if (entry === '方向键') await userEvent.keyboard('{ArrowDown}')
    if (entry === '按钮') await decrement.click()
    if (entry === '滚轮') input.dispatchEvent(new WheelEvent('wheel', { deltaY: 1, cancelable: true }))

    await expect.element(field).toHaveValue(display)
    await expect.element(field).toHaveAttribute('aria-valuenow', String(expected))
    expect(new FormData(form).getAll(name)).toEqual([String(expected)])
    expect(form.querySelectorAll('[role="group"]')).toHaveLength(1)
    expect(update).toHaveBeenCalledExactlyOnceWith(expected)
})
