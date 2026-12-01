import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, reactive, type Component } from 'vue'
import { mount } from '@/test/browser-mount'
import DatePicker from '../date-picker/DatePicker.vue'
import Input from '../input/Input.vue'
import NumberInput from '../number-input/NumberInput.vue'
import Select from '../select/Select.vue'
import Textarea from '../textarea/Textarea.vue'
import Form from './Form.vue'
import FormConditional from './FormConditional.vue'
import FormControl from './FormControl.vue'
import FormField from './FormField.vue'
import FormItem from './FormItem.vue'
import FormMessage from './FormMessage.vue'

function field(name: string, control: Component, props: Record<string, unknown> = {}, key?: string) {
    return h(FormField, { name, key }, {
        default: ({ componentField }: { componentField: Record<string, unknown> }) => h(FormItem, null, () => [
            h(FormControl, null, () => h(control, { ...componentField, ...props })),
            h(FormMessage),
        ]),
    })
}

function readFormData(form: HTMLFormElement) {
    return Object.fromEntries(new FormData(form))
}

describe('Form 的原生表单交互', () => {
    it('按字段路径定位可见控件，并随字段名称与挂载状态变化', async () => {
        const state = reactive({ name: 'users[0].alias', show: true })
        const validationSchema = { missing: () => '字段未挂载', visit: () => '请选择日期' }
        let instance: InstanceType<typeof Form> | null = null
        const fixture = mount({
            render: () => h(Form, {
                ref: (vm) => { instance = vm as InstanceType<typeof Form> | null },
                scrollToError: true,
                validationSchema,
            }, () => [
                field('visit', DatePicker),
                field('seats', NumberInput, { id: 'form-seats-control' }),
                field('contact', Input),
                h('input', { type: 'radio', name: 'priority', hidden: true }),
                h('input', { type: 'radio', name: 'priority', value: 'normal' }),
                h('input', { type: 'radio', name: 'priority', value: 'high' }),
                h(FormConditional, { when: () => state.show }, () => field(state.name, Input)),
            ]),
        })
        try {
            const form = instance!
            const root = fixture.element
            const scroll = vi.mocked(Element.prototype.scrollIntoView)
            const assertTarget = (name: string, selector: string) => {
                scroll.mockClear()
                form.scrollToField(name)
                expect(scroll.mock.contexts).toEqual([root.querySelector(selector)])
                expect(scroll).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' })
            }

            scroll.mockClear()
            await expect(form.validate()).resolves.toBe(false)
            expect(scroll.mock.contexts).toEqual([root.querySelector('button[role="combobox"]')])
            assertTarget('visit', 'button[role="combobox"]')
            assertTarget('seats', 'input[role="spinbutton"]')
            assertTarget('contact', 'input[name="contact"]')
            assertTarget('priority', 'input[value="normal"]')
            assertTarget('users.0.alias', 'input[name="users[0].alias"]')

            state.name = 'users[1].alias'
            await nextTick()
            assertTarget('users[1].alias', 'input[name="users[1].alias"]')
            scroll.mockClear()
            form.scrollToField('users[0].alias')
            expect(scroll).not.toHaveBeenCalled()

            state.show = false
            await nextTick()
            form.scrollToField(state.name)
            expect(scroll).not.toHaveBeenCalled()

            state.show = true
            await nextTick()
            assertTarget(state.name, 'input[name="users[1].alias"]')
        } finally {
            fixture.unmount()
        }
    })

    it('由原生重置按钮和 reset() 恢复字段初值与提交值，并尊重取消和独立受控值', async () => {
        const initialValues = { caption: '初始标题', quantity: 3 }
        const onSubmit = vi.fn()
        const onParentUpdate = vi.fn()
        const initialData = { ...initialValues, quantity: '3', external: '7', native: 'default' }
        const fixture = mount({
            render: () => h(Form, { initialValues, onSubmit }, () => [
                field('caption', Input, { 'data-testid': 'form-reset-caption' }),
                field('quantity', NumberInput, { 'data-testid': 'form-reset-quantity' }),
                h(NumberInput, { name: 'external', modelValue: 7, 'onUpdate:modelValue': onParentUpdate }),
                h('input', { name: 'native', defaultValue: 'default' }),
                h('button', { type: 'reset' }, '重置表单'),
                h('button', { type: 'submit' }, '提交表单'),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const caption = page.getByTestId('form-reset-caption')
            const quantity = page.getByTestId('form-reset-quantity')
            const button = page.getByRole('button', { name: '重置表单' })
            const quantityChanges = vi.fn()
            form.addEventListener('change', (event) => {
                if (event.target instanceof HTMLInputElement && event.target.name === 'quantity') quantityChanges()
            })
            const editFields = async () => {
                await caption.fill('编辑标题')
                await quantity.click()
                await userEvent.keyboard('{ArrowUp}')
                form.querySelector<HTMLInputElement>('[role="spinbutton"]')!.blur()
                form.querySelector<HTMLInputElement>('[name="native"]')!.value = 'edited'
                await nextTick()
            }

            await editFields()
            quantityChanges.mockClear()
            const editedData = { ...initialData, caption: '编辑标题', quantity: '4', native: 'edited' }
            expect(readFormData(form)).toEqual(editedData)
            document.addEventListener('reset', event => event.preventDefault(), { once: true })
            await button.click()
            expect(readFormData(form)).toEqual(editedData)

            await button.click()
            await expect.poll(() => readFormData(form)).toEqual(initialData)
            await expect.element(caption).toHaveValue(initialValues.caption)
            await expect.element(quantity).toHaveValue('3')
            expect(quantityChanges).not.toHaveBeenCalled()
            await page.getByRole('button', { name: '提交表单' }).click()
            await expect.poll(() => onSubmit.mock.lastCall?.[0]).toEqual(initialValues)

            onSubmit.mockClear()
            await editFields()
            quantityChanges.mockClear()
            form.reset()
            form.requestSubmit()
            await expect.poll(() => onSubmit.mock.lastCall?.[0]).toEqual(initialValues)
            expect(readFormData(form)).toEqual(initialData)
            expect(quantityChanges).not.toHaveBeenCalled()
            expect(onParentUpdate).not.toHaveBeenCalled()
        } finally {
            fixture.unmount()
        }
    })

    it('同路径控件重排后滚动到当前 DOM 中首个可见控件', async () => {
        const order = reactive(['first', 'second'])
        let instance: InstanceType<typeof Form> | null = null
        const fixture = mount({
            render: () => h(Form, { ref: vm => { instance = vm as InstanceType<typeof Form> | null } },
                () => order.map(id => field('shared', Input, { 'data-testid': id }, id))),
        })
        try {
            const scroll = vi.mocked(Element.prototype.scrollIntoView)
            const first = fixture.element.querySelector('[data-testid="first"]')
            const second = fixture.element.querySelector('[data-testid="second"]')
            scroll.mockClear()
            instance!.scrollToField('shared')
            expect(scroll.mock.contexts).toEqual([first])
            order.reverse()
            await nextTick()
            scroll.mockClear()
            instance!.scrollToField('shared')
            expect(scroll.mock.contexts).toEqual([second])
        } finally {
            fixture.unmount()
        }
    })

    it('同步重置原生 textarea 和 select 的提交值，并允许紧接重置触发必填表单提交', async () => {
        const initialValues = { description: '初始说明', choice: 'b' }
        const options = [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]
        const onSubmit = vi.fn()
        const fixture = mount({
            render: () => h(Form, { initialValues, onSubmit }, () => [
                field('description', Textarea, { required: true, 'data-testid': 'reset-description' }),
                field('choice', Select, { required: true, options, ariaLabel: '选择状态' }),
                h('textarea', { name: 'independent', defaultValue: '原生初值' }),
                h('select', { name: 'independent-choice' }, [
                    h('option', { value: 'x', selected: true }, 'X'),
                    h('option', { value: 'y' }, 'Y'),
                ]),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const textarea = page.getByTestId('reset-description')
            const initialData = { ...initialValues, independent: '原生初值', 'independent-choice': 'x' }
            await expect.poll(() => readFormData(form)).toEqual(initialData)
            const select = form.querySelector<HTMLSelectElement>('select[name="choice"]')!
            const independent = form.querySelector<HTMLTextAreaElement>('textarea[name="independent"]')!
            const independentChoice = form.querySelector<HTMLSelectElement>('select[name="independent-choice"]')!
            const trigger = page.getByRole('combobox', { name: '选择状态' })
            form.reset()
            expect(readFormData(form)).toEqual(initialData)
            form.requestSubmit()
            await expect.poll(() => onSubmit.mock.lastCall?.[0]).toEqual(initialValues)
            await expect.element(trigger).toHaveTextContent('B')
            expect(readFormData(form)).toEqual(initialData)

            await textarea.fill('编辑说明')
            form.querySelector<HTMLTextAreaElement>('[data-testid="reset-description"]')!.blur()
            select.value = 'a'
            select.dispatchEvent(new Event('input', { bubbles: true }))
            independent.value = '原生编辑值'
            independentChoice.value = 'y'
            await nextTick()
            const editedData = { description: '编辑说明', choice: 'a', independent: '原生编辑值', 'independent-choice': 'y' }
            expect(readFormData(form)).toEqual(editedData)
            document.addEventListener('reset', event => event.preventDefault(), { once: true })
            form.reset()
            expect(readFormData(form)).toEqual(editedData)
            await nextTick()
            await expect.element(trigger).toHaveTextContent('A')
            expect(readFormData(form)).toEqual(editedData)

            onSubmit.mockClear()
            form.reset()
            expect(readFormData(form)).toEqual(initialData)
            form.requestSubmit()
            await expect.poll(() => onSubmit.mock.lastCall?.[0]).toEqual(initialValues)
            await expect.element(trigger).toHaveTextContent('B')
            expect(readFormData(form)).toEqual(initialData)
        } finally {
            fixture.unmount()
        }
    })

    it('Select 的初始空值在取消重置时保留已选项，在执行重置时恢复为空', async () => {
        const options = [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }]
        const fixture = mount({
            render: () => h(Form, {}, () => [field('choice', Select, { options, required: true })]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            await expect.poll(() => readFormData(form)).toEqual({ choice: '' })
            const select = form.querySelector<HTMLSelectElement>('select[name="choice"]')!
            select.value = 'b'
            select.dispatchEvent(new Event('input', { bubbles: true }))
            await nextTick()
            expect(readFormData(form)).toEqual({ choice: 'b' })

            form.addEventListener('reset', event => event.preventDefault(), { once: true })
            form.reset()
            expect(readFormData(form)).toEqual({ choice: 'b' })
            await nextTick()
            expect(readFormData(form)).toEqual({ choice: 'b' })

            form.reset()
            expect(readFormData(form)).toEqual({ choice: '' })
            expect(form.checkValidity()).toBe(false)
            await nextTick()
            expect(readFormData(form)).toEqual({ choice: '' })
        } finally {
            fixture.unmount()
        }
    })

    it('恢复 NumberInput 的组件默认值和原生字段，空路径继续由 Form 模型表达', async () => {
        const onSubmit = vi.fn()
        const fixture = mount({
            render: () => h(Form, { onSubmit }, () => [
                field('quantity', NumberInput, { defaultValue: 1 }),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const editor = page.getByRole('spinbutton')
            expect(readFormData(form)).toEqual({ quantity: '1' })
            await editor.click()
            await userEvent.keyboard('{ArrowUp}')
            expect(readFormData(form)).toEqual({ quantity: '2' })
            form.querySelector<HTMLInputElement>('[role="spinbutton"]')!.blur()
            form.reset()
            expect(readFormData(form)).toEqual({ quantity: '1' })
            form.requestSubmit()
            await expect.poll(() => onSubmit.mock.lastCall?.[0]).toEqual({ quantity: undefined })
            await expect.element(editor).toHaveValue('1')
            expect(readFormData(form)).toEqual({ quantity: '1' })
        } finally {
            fixture.unmount()
        }
    })

    it('重置清除已显示错误，并使在途验证与提交失效', async () => {
        const initialValues = { caption: '初始标题' }
        const onSubmit = vi.fn()
        const pending: { resolve: (result: true | string) => void; result: true | string }[] = []
        let hold = false
        const validationSchema = {
            caption: (value: unknown) => {
                if (value === initialValues.caption) return true
                if (hold) {
                    const result = pending.length ? '过期错误' : true
                    return new Promise<true | string>(resolve => { pending.push({ resolve, result }) })
                }
                return '标题不可用'
            },
        }
        let instance: InstanceType<typeof Form> | null = null
        const fixture = mount({
            render: () => h(Form, {
                ref: (vm) => { instance = vm as InstanceType<typeof Form> | null },
                initialValues,
                validationSchema,
                onSubmit,
            }, () => [
                field('caption', Input, { 'data-testid': 'form-validate-caption' }),
                h('button', { type: 'reset' }, '重置校验'),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const caption = page.getByTestId('form-validate-caption')
            await caption.fill('编辑标题')
            await expect(instance!.validate()).resolves.toBe(false)
            await expect.element(page.getByRole('alert')).toHaveTextContent('标题不可用')

            hold = true
            form.requestSubmit()
            await expect.poll(() => pending.length).toBeGreaterThan(0)
            const validating = instance!.validateField('caption')
            await expect.poll(() => pending.length).toBeGreaterThan(1)
            await page.getByRole('button', { name: '重置校验' }).click()
            await expect.element(caption).toHaveValue(initialValues.caption)
            expect(form.querySelector('[role="alert"]')).toBeNull()
            pending.splice(0).forEach(({ resolve, result }) => resolve(result))
            await expect(validating).resolves.toBe(false)
            await expect(instance!.validate()).resolves.toBe(true)
            expect(form.querySelector('[role="alert"]')).toBeNull()
            expect(onSubmit).not.toHaveBeenCalled()
        } finally {
            fixture.unmount()
        }
    })
})
