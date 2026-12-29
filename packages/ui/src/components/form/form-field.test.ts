import { flushPromises, mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick } from 'vue'
import Form from './Form.vue'
import FormControl from './FormControl.vue'
import FormField from './FormField.vue'
import FormItem from './FormItem.vue'
import FormMessage from './FormMessage.vue'
import Input from '../input/Input.vue'

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((fulfill) => {
        resolve = fulfill
    })
    return { promise, resolve }
}

function mountField(initialValue: string, validationSchema?: Record<string, (value: unknown) => true | string | Promise<string>>) {
    return mount(Form, {
        props: {
            initialValues: { username: initialValue },
            validationSchema,
        },
        slots: {
            default: {
                components: { FormField, FormControl, FormItem, FormMessage, Input },
                template: `
                    <FormField name="username" v-slot="{ componentField }">
                        <FormItem>
                            <FormControl>
                                <Input v-bind="componentField" />
                            </FormControl>
                            <FormMessage />
                        </FormItem>
                    </FormField>
                `,
            } as any,
        },
    })
}

describe('FormField textField', () => {
    const content = defineComponent({
        components: { FormField, FieldInput: Input },
        template: `<FormField name="username" v-slot="{ textField }">
            <FieldInput v-bind="textField" />
        </FormField>`,
    })

    it('保留文本字段的名称、失焦校验、编辑和重置行为', async () => {
        const validator = vi.fn((value: unknown) => !!value || '必填')
        const wrapper = mount(Form, {
            props: { initialValues: { username: '初始' }, validationSchema: { username: validator } },
            slots: { default: content },
        })
        const input = wrapper.get('input')
        expect(input.attributes('name')).toBe('username')
        expect(input.element.value).toBe('初始')
        await input.setValue('')
        await flushPromises()
        validator.mockClear()
        await input.trigger('focusout')
        await vi.waitFor(() => expect(validator).toHaveBeenCalled())
        await input.setValue('编辑')
        await wrapper.get('form').trigger('submit')
        await vi.waitFor(() => expect(wrapper.emitted('submit')).toEqual([[{ username: '编辑' }]]))
        wrapper.vm.resetFields()
        await nextTick()
        expect(input.element.value).toBe('初始')
    })

    it.each([null, { id: 'record' }])('文本绑定用空串展示 %j，提交保留字段原值', async initialValue => {
        const wrapper = mount(Form, {
            props: { initialValues: { username: initialValue } },
            slots: { default: content },
        })
        expect(wrapper.findComponent(Input).props('modelValue')).toBe('')
        await wrapper.get('form').trigger('submit')
        await vi.waitFor(() => expect(wrapper.emitted('submit')).toEqual([[{ username: initialValue }]]))
    })
})

describe('FormField componentField', () => {
    it('binds the initial form value to the component input', () => {
        const wrapper = mountField('seed')

        expect((wrapper.get('input').element as HTMLInputElement).value).toBe('seed')
    })

    it('submits edited component input values', async () => {
        const wrapper = mountField('seed')
        const input = wrapper.findComponent(Input)
        await wrapper.get('input').setValue('edited')
        expect(input.emitted('update:modelValue')).toEqual([['edited']])
        expect(input.props('modelValue')).toBe('edited')
        await wrapper.get('form').trigger('submit')
        await flushPromises()

        expect(wrapper.emitted('submit')?.[0]).toEqual([{ username: 'edited' }])
    })

    it('validates the field on focus leaving the component input', async () => {
        const validator = vi.fn((value: unknown) => value ? true : 'Username is required')
        const wrapper = mountField('', { username: validator })
        expect(wrapper.text()).not.toContain('Username is required')
        validator.mockClear()

        await wrapper.get('input').trigger('focusout')
        await vi.waitFor(() => expect(wrapper.text()).toContain('Username is required'))

        expect(validator).toHaveBeenCalled()
    })

    it('uses the current schema on every validation entry point throughout one mount', async () => {
        const required = 'Username is required'
        const replacementError = 'Use an available username'
        const requireUsername = vi.fn((value: unknown) => !!value || required)
        const rejectTakenUsername = vi.fn((value: unknown) => value !== 'taken' || replacementError)
        const schema = { username: requireUsername }
        const wrapper = mountField('seed')
        const input = wrapper.get('input')
        const form = wrapper.get('form')

        await input.setValue('')
        await input.trigger('focusout')
        expect(await wrapper.vm.validateField('username')).toBe(true)
        expect(await wrapper.vm.validate()).toBe(true)
        await form.trigger('submit')
        await flushPromises()
        expect(wrapper.emitted('submit')).toEqual([[{ username: '' }]])

        await wrapper.setProps({ validationSchema: schema })
        await input.trigger('focusout')
        await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe(required))
        expect(await wrapper.vm.validateField('username')).toBe(false)
        expect(await wrapper.vm.validate()).toBe(false)
        requireUsername.mockClear()
        await form.trigger('submit')
        await vi.waitFor(() => expect(requireUsername).toHaveBeenCalled())
        await flushPromises()
        expect(wrapper.emitted('submit')).toHaveLength(1)

        await input.setValue('taken')
        await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(false))
        expect(await wrapper.vm.validate()).toBe(true)
        await wrapper.setProps({ validationSchema: { username: rejectTakenUsername } })
        await input.trigger('focusout')
        await vi.waitFor(() => expect(wrapper.get('[role="alert"]').text()).toBe(replacementError))
        expect(await wrapper.vm.validateField('username')).toBe(false)
        expect(await wrapper.vm.validate()).toBe(false)
        rejectTakenUsername.mockClear()
        await form.trigger('submit')
        await vi.waitFor(() => expect(rejectTakenUsername).toHaveBeenCalled())
        await flushPromises()
        expect(wrapper.emitted('submit')).toHaveLength(1)

        await wrapper.setProps({ validationSchema: undefined })
        await input.trigger('focusout')
        await vi.waitFor(() => expect(wrapper.find('[role="alert"]').exists()).toBe(false))
        expect(await wrapper.vm.validateField('username')).toBe(true)
        expect(await wrapper.vm.validate()).toBe(true)
        await form.trigger('submit')
        await vi.waitFor(() => expect(wrapper.emitted('submit')).toEqual([
            [{ username: '' }],
            [{ username: 'taken' }],
        ]))
        expect(wrapper.get('input').element).toBe(input.element)
        expect(input.element.value).toBe('taken')

        wrapper.vm.resetFields()
        await nextTick()
        expect(input.element.value).toBe('seed')
    })

    it.each(['replace', 'remove'])('ignores a pending schema error after rule %s', async (change) => {
        const started = deferred<void>()
        const pending = deferred<string>()
        const wrapper = mountField('initial')
        let pause = false
        await wrapper.setProps({
            validationSchema: {
                username() {
                    if (!pause) return true
                    started.resolve()
                    return pending.promise
                },
            },
        })
        expect(await wrapper.vm.validate()).toBe(true)
        pause = true
        await wrapper.get('input').trigger('focusout')
        await started.promise

        await wrapper.setProps({
            validationSchema: change === 'remove' ? undefined : { username: () => 'Current error' },
        })
        const valid = await wrapper.vm.validate()
        expect(valid).toBe(change === 'remove')
        pending.resolve('Outdated error')
        await flushPromises()

        expect(wrapper.find('[role="alert"]').exists()).toBe(change === 'replace')
        if (change === 'replace') {
            expect(wrapper.get('[role="alert"]').text()).toBe('Current error')
        }
    })

    it.each(['resetFields', 'validate'] as const)(
        'ignores an older input schema error after %s',
        async (action) => {
            const started = deferred<void>()
            const pending = deferred<string>()
            let pause = false
            const wrapper = mountField('initial', {
                username(value) {
                    if (pause && value === 'pending') {
                        started.resolve()
                        return pending.promise
                    }
                    return true
                },
            })
            expect(await wrapper.vm.validate()).toBe(true)
            pause = true

            const input = wrapper.get('input')
            await input.setValue('pending')
            await started.promise
            pause = false
            if (action === 'resetFields') {
                wrapper.vm.resetFields()
                await nextTick()
                expect(input.element.value).toBe('initial')
            } else {
                expect(await wrapper.vm.validate()).toBe(true)
            }
            pending.resolve('Old input error')
            await flushPromises()

            expect(wrapper.get('input').element).toBe(input.element)
            expect(wrapper.find('[role="alert"]').exists()).toBe(false)
        },
    )

    it('validates and resets a registered component input without a schema', async () => {
        const wrapper = mountField('initial')
        const input = wrapper.get('input')
        await input.setValue('edited')
        await input.trigger('focusout')
        expect(await wrapper.vm.validateField('username')).toBe(true)
        expect(await wrapper.vm.validate()).toBe(true)

        wrapper.vm.resetFields()
        await nextTick()

        expect(wrapper.get('input').element).toBe(input.element)
        expect(input.element.value).toBe('initial')
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    })
})
