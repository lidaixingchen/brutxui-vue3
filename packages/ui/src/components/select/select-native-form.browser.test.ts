import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { SelectValue } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import Form from '../form/Form.vue'
import FormField from '../form/FormField.vue'
import Select from './Select.vue'
import SelectContent from './SelectContent.vue'
import SelectItem from './SelectItem.vue'
import SelectTrigger from './SelectTrigger.vue'

const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }]
const placeholder = '请选择'

async function choose(name: string, label: string) {
    const trigger = page.getByRole('combobox', { name })
    await userEvent.click(trigger)
    await userEvent.click(page.getByRole('option', { name: label }))
    await expect.element(trigger).toHaveTextContent(label)
}

describe('Select 原生表单', () => {
    it('受控字段与同名插槽字段按各自的初值重置，并立即影响原生提交与校验', async () => {
        const model = ref<string | undefined>('a')
        const onUpdate = vi.fn((value: string | undefined) => { model.value = value })
        const onSlotUpdate = vi.fn()
        const onInput = vi.fn()
        const onChange = vi.fn()
        const onSubmit = vi.fn((event: SubmitEvent) => {
            event.preventDefault()
            return new FormData(event.currentTarget as HTMLFormElement).getAll('choice')
        })
        const disableSlot = ref(false)
        const fixture = mount({
            render: () => h('form', { onSubmit, onInput, onChange }, [
                h(Select, {
                    name: 'choice', required: true, ariaLabel: '受控字段', options, placeholder,
                    modelValue: model.value, 'onUpdate:modelValue': onUpdate,
                }),
                h(Select, {
                    name: 'choice', required: true, disabled: disableSlot.value, 'onUpdate:modelValue': onSlotUpdate,
                }, () => [
                    h(SelectTrigger, { ariaLabel: '插槽字段', disabled: disableSlot.value },
                        () => h(SelectValue, { placeholder })),
                    h(SelectContent, {}, () => options.map(({ value, label }) =>
                        h(SelectItem, { key: value, value }, () => label))),
                ]),
                h('button', { type: 'reset' }, '重置字段'),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const controlled = page.getByRole('combobox', { name: '受控字段' })
            const slot = page.getByRole('combobox', { name: '插槽字段' })
            const values = () => new FormData(form).getAll('choice')
            await expect.poll(values).toEqual(['a', ''])
            expect(form.querySelectorAll('select')).toHaveLength(2)
            expect(form.checkValidity()).toBe(false)

            await choose('受控字段', 'Bravo')
            await choose('插槽字段', 'Alpha')
            expect(values()).toEqual(['b', 'a'])
            expect(onUpdate).toHaveBeenCalledExactlyOnceWith('b')
            expect(onSlotUpdate).toHaveBeenCalledExactlyOnceWith('a')
            expect(onChange).toHaveBeenCalledTimes(2)
            onUpdate.mockClear()
            onSlotUpdate.mockClear()
            onChange.mockClear()

            form.addEventListener('reset', event => event.preventDefault(), { once: true })
            form.reset()
            expect(values()).toEqual(['b', 'a'])
            await nextTick()
            await expect.element(slot).toHaveTextContent('Alpha')
            expect(form.checkValidity()).toBe(true)

            form.reset()
            expect(values()).toEqual(['b', ''])
            expect(form.checkValidity()).toBe(false)
            form.requestSubmit()
            expect(onSubmit).not.toHaveBeenCalled()
            await expect.element(controlled).toHaveTextContent('Bravo')
            await expect.element(slot).toHaveTextContent(placeholder)
            expect(model.value).toBe('b')
            expect(onUpdate).not.toHaveBeenCalled()
            expect(onSlotUpdate).not.toHaveBeenCalled()
            expect(onInput).not.toHaveBeenCalled()
            expect(onChange).not.toHaveBeenCalled()

            await choose('插槽字段', 'Alpha')
            disableSlot.value = true
            await expect.element(slot).toBeDisabled()
            await page.getByRole('button', { name: '重置字段' }).click()
            await expect.element(slot).toHaveTextContent(placeholder)
            expect(values()).toEqual(['b'])
            expect(form.checkValidity()).toBe(true)
            form.reset()
            form.requestSubmit()
            expect(onSubmit).toHaveReturnedWith(['b'])
        } finally {
            fixture.unmount()
        }
    })

    it('父级清空 v-model 后保留空值，原生 input 可以同步到模型', async () => {
        const model = ref<string | undefined>('a')
        const onUpdate = vi.fn((value: string | undefined) => { model.value = value })
        const fixture = mount({
            render: () => h('form', {}, [
                h(Select, {
                    modelValue: model.value, 'onUpdate:modelValue': onUpdate,
                    name: 'choice', ariaLabel: '可清空字段', options, placeholder,
                }),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const value = () => new FormData(form).get('choice')
            await expect.poll(value).toBe('a')
            const proxy = form.querySelector('select')!
            proxy.value = 'b'
            proxy.dispatchEvent(new Event('input', { bubbles: true }))
            await expect.element(page.getByRole('combobox')).toHaveTextContent('Bravo')
            expect(onUpdate).toHaveBeenCalledExactlyOnceWith('b')

            model.value = undefined
            await expect.element(page.getByRole('combobox')).toHaveTextContent(placeholder)
            form.reset()
            expect(value()).toBe('')
            await nextTick()
            expect(value()).toBe('')
            expect(onUpdate).toHaveBeenCalledTimes(1)
        } finally {
            fixture.unmount()
        }
    })

    it('仅传模型初值时，本地编辑在重置后回到挂载值', async () => {
        const fixture = mount({
            render: () => h('form', {}, [
                h(Select, { name: 'choice', modelValue: 'a', ariaLabel: '有初值字段', options }),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const value = () => new FormData(form).get('choice')
            await expect.poll(value).toBe('a')
            await choose('有初值字段', 'Bravo')
            expect(value()).toBe('b')
            form.reset()
            expect(value()).toBe('a')
            await expect.element(page.getByRole('combobox')).toHaveTextContent('Alpha')
            await choose('有初值字段', 'Bravo')
            expect(value()).toBe('b')
        } finally {
            fixture.unmount()
        }
    })

    it('显式空字符串的初值在重置前后均从 FormData 省略', async () => {
        const fixture = mount({
            render: () => h('form', {}, [
                h(Select, { name: 'choice', modelValue: '', required: true, ariaLabel: '空字符串字段', options }),
            ]),
        })
        try {
            const form = fixture.element as HTMLFormElement
            const value = () => new FormData(form).get('choice')
            expect(value()).toBeNull()
            expect(form.checkValidity()).toBe(false)
            await choose('空字符串字段', 'Bravo')
            expect(value()).toBe('b')
            form.reset()
            expect(value()).toBeNull()
            expect(form.checkValidity()).toBe(false)
            await expect.element(page.getByRole('combobox')).toHaveTextContent(placeholder)
            expect(value()).toBeNull()
            expect(form.checkValidity()).toBe(false)
        } finally {
            fixture.unmount()
        }
    })

    it.each([false, true])('必填初始选项移除后，同调用栈重置保持无效（登记字段 %s）', async registered => {
        const choices = ref(options)
        let clearRegisteredField: (() => void) | undefined
        const fixture = mount({
            render: () => {
                const selectProps = { name: 'choice', options: choices.value, required: true, ariaLabel: '动态字段' }
                return registered
                    ? h(Form, { initialValues: { choice: 'a' } }, () =>
                        h(FormField, { name: 'choice' }, {
                            default: ({ componentField }: { componentField: Record<string, unknown> }) => {
                                const setField = componentField['onUpdate:modelValue'] as (value: undefined) => void
                                clearRegisteredField = () => setField(undefined)
                                return h(Select, { ...selectProps, ...componentField })
                            },
                        }))
                    : h('form', {}, h(Select, { ...selectProps, modelValue: 'a' }))
            },
        })
        try {
            const form = fixture.element as HTMLFormElement
            const reads = () => new FormData(form).get('choice')
            const submit = vi.fn((event: Event) => event.preventDefault())
            const change = vi.fn()
            form.addEventListener('submit', submit)
            form.addEventListener('change', change, true)
            await expect.poll(reads).toBe('a')
            await choose('动态字段', 'Bravo')
            expect(change).toHaveBeenCalledTimes(1)
            change.mockClear()
            choices.value = options.slice(1)
            await nextTick()
            expect(reads()).toBe('b')
            form.addEventListener('reset', event => event.preventDefault(), { once: true })
            form.reset()
            expect(reads()).toBe('b')
            expect(form.checkValidity()).toBe(true)

            if (registered) {
                clearRegisteredField!()
                await expect.poll(reads).toBe('')
                change.mockClear()
                form.addEventListener('reset', event => event.preventDefault(), { once: true })
                form.reset()
                expect(reads()).toBe('')
                expect(form.checkValidity()).toBe(false)
            }

            form.reset()
            form.requestSubmit()
            expect(reads()).toBeNull()
            expect(form.checkValidity()).toBe(false)
            expect(submit).not.toHaveBeenCalled()
            await expect.element(page.getByRole('combobox')).toHaveTextContent(placeholder)
            expect(reads()).toBeNull()
            expect(form.checkValidity()).toBe(false)
            expect(change).not.toHaveBeenCalled()
        } finally {
            fixture.unmount()
        }
    })
})
