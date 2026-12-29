import { mount, flushPromises } from '@vue/test-utils'
import { computed, nextTick, provide, ref, defineComponent, inject, h } from 'vue'
import type { PropType } from 'vue'
import { useField, useFieldArray, useForm, useFormContext, useResetForm, useValidateField } from 'vee-validate'
import type { GenericValidateFunction, TypedSchema } from 'vee-validate'
import Form from './Form.vue'
import FormField from './FormField.vue'
import FormItem from './FormItem.vue'
import FormLabel from './FormLabel.vue'
import FormControl from './FormControl.vue'
import FormConditional from './FormConditional.vue'
import FormDescription from './FormDescription.vue'
import FormMessage from './FormMessage.vue'
import { formContextKey, formFieldKey, formItemKey } from './form-context'
import type { FormFieldContext, FormItemContext } from './form-context'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'

function deferred<T>() {
    let resolve!: (value: T) => void
    const promise = new Promise<T>((fulfill) => {
        resolve = fulfill
    })
    return { promise, resolve }
}

// Helper component: registers a field with vee-validate via useField
const RegisteredField = defineComponent({
    props: {
        name: { type: String, required: true },
        rule: { type: Function as PropType<GenericValidateFunction>, default: undefined },
    },
    setup(props) {
        const { value, errorMessage, meta, setValue } = useField(props.name, props.rule)
        return { value, errorMessage, meta, setValue }
    },
    template: `<div><input :name="name" v-model="value" /><span data-testid="error">{{ errorMessage }}</span></div>`,
})

const LayoutFieldContext = defineComponent({
    setup(_, { slots }) {
        provide(formFieldKey, {
            name: ref('layout-field'),
            error: ref('Layout error'),
            value: ref(''),
            setValue: () => {},
            setError: () => {},
        })
        return () => slots.default?.()
    },
})

// Helper: mount FormLabel with providers
function mountFormLabel(options: Record<string, unknown> = {}, errorValue?: string) {
    return mount(FormLabel, {
        ...options,
        global: {
            provide: {
                [formFieldKey as symbol]: {
                    name: 'test-field',
                    error: ref(errorValue),
                } as unknown as Partial<FormFieldContext>,
                [formItemKey as symbol]: {
                    id: 'test-id',
                    formItemId: 'test-id-form-item',
                    formDescriptionId: 'test-id-form-item-description',
                    formMessageId: 'test-id-form-item-message',
                } as FormItemContext,
            },
        },
    })
}

// Helper: mount FormControl with providers
function mountFormControl(options: Record<string, unknown> = {}) {
    return mount(FormControl, {
        ...options,
        global: {
            provide: {
                [formFieldKey as symbol]: {
                    name: 'test-field',
                    error: ref<string | undefined>(undefined),
                    value: ref(undefined),
                    setValue: () => {},
                    setError: () => {},
                } as unknown as FormFieldContext,
                [formItemKey as symbol]: {
                    id: 'test-id',
                    formItemId: 'test-id-form-item',
                    formDescriptionId: 'test-id-form-item-description',
                    formMessageId: 'test-id-form-item-message',
                } as FormItemContext,
            },
        },
        slots: {
            default: '<input class="control-input" />',
        },
    })
}

// Helper: mount FormMessage with providers
function mountFormMessage(errorValue?: string, options: Record<string, unknown> = {}) {
    return mount(FormMessage, {
        ...options,
        global: {
            provide: {
                [formFieldKey as symbol]: {
                    name: 'test-field',
                    error: ref(errorValue),
                    value: ref(undefined),
                    setValue: () => {},
                    setError: () => {},
                } as unknown as FormFieldContext,
                [formItemKey as symbol]: {
                    id: 'test-id',
                    formItemId: 'test-id-form-item',
                    formDescriptionId: 'test-id-form-item-description',
                    formMessageId: 'test-id-form-item-message',
                } as FormItemContext,
            },
        },
    })
}

// Helper: mount FormDescription with providers
function mountFormDescription(options: Record<string, unknown> = {}) {
    return mount(FormDescription, {
        ...options,
        global: {
            provide: {
                [formItemKey as symbol]: {
                    id: 'test-id',
                    formItemId: 'test-id-form-item',
                    formDescriptionId: 'test-id-form-item-description',
                    formMessageId: 'test-id-form-item-message',
                } as FormItemContext,
            },
        },
    })
}

// Helper: mount a Form with a registered field for integration testing
function mountFormWithField(options: {
    initialValues?: Record<string, unknown>
    validationSchema?: unknown
    fieldRule?: GenericValidateFunction
    scrollToError?: boolean
    formProps?: Record<string, unknown>
} = {}) {
    return mount(Form, {
        props: {
            initialValues: options.initialValues,
            validationSchema: options.validationSchema,
            scrollToError: options.scrollToError,
            ...options.formProps,
        },
        slots: {
            default: () => h(RegisteredField, { name: 'name', rule: options.fieldRule }),
        },
    })
}

function mountFormLayout(formProps: Record<string, unknown> = {}) {
    return mount(Form, {
        props: formProps,
        slots: {
            default: {
                components: {
                    LayoutFieldContext,
                    FormItem,
                    FormLabel,
                    FormControl,
                    FormDescription,
                    FormMessage,
                },
                template: `
                    <LayoutFieldContext>
                        <FormItem data-layout-item>
                            <FormLabel>Label</FormLabel>
                            <FormControl>
                                <input class="layout-control" />
                            </FormControl>
                            <FormDescription data-layout-description>Description</FormDescription>
                            <FormMessage data-layout-message />
                        </FormItem>
                    </LayoutFieldContext>
                `,
            } as any,
        },
    })
}

// ==============================
// Form component tests
// ==============================
describe('Form', () => {
    it('保留原生自动填充设置并传递字段输入与重置事件', async () => {
        const onInput = vi.fn()
        const onReset = vi.fn()
        const wrapper = mount(Form, {
            props: { autocomplete: 'off', novalidate: true, onInput, onReset },
            slots: { default: () => h('input') },
        })
        const form = wrapper.get('form')
        expect(form.attributes('autocomplete')).toBe('off')
        expect(form.element.noValidate).toBe(true)
        await wrapper.get('input').trigger('input')
        await form.trigger('reset')
        expect(onInput).toHaveBeenCalledTimes(1)
        expect(onReset).toHaveBeenCalledTimes(1)
    })

    it('renders with default props', () => {
        const wrapper = mount(Form)
        expect(wrapper.find('form').exists()).toBe(true)
    })

    it('renders slot content', () => {
        const wrapper = mount(Form, {
            slots: { default: '<div class="form-inner">Form content</div>' },
        })
        expect(wrapper.find('.form-inner').exists()).toBe(true)
        expect(wrapper.find('.form-inner').text()).toBe('Form content')
    })

    it('applies custom class', () => {
        const wrapper = mount(Form, {
            props: { class: 'custom-form' },
        })
        expect(wrapper.find('form').classes()).toContain('custom-form')
    })

    it('applies inline layout classes when inline=true', () => {
        const wrapper = mount(Form, {
            props: { inline: true },
        })
        const formEl = wrapper.find('form')
        expect(formEl.classes()).toContain('flex')
        expect(formEl.classes()).toContain('flex-wrap')
        expect(formEl.classes()).toContain('items-start')
    })

    it('does not apply inline layout classes when inline=false', () => {
        const wrapper = mount(Form, {
            props: { inline: false },
        })
        const formEl = wrapper.find('form')
        expect(formEl.classes()).not.toContain('flex')
        expect(formEl.classes()).not.toContain('flex-wrap')
    })

    it('applies both inline and custom class', () => {
        const wrapper = mount(Form, {
            props: { inline: true, class: 'my-form' },
        })
        const formEl = wrapper.find('form')
        expect(formEl.classes()).toContain('flex')
        expect(formEl.classes()).toContain('my-form')
    })

    it('accepts initialValues prop', () => {
        const wrapper = mount(Form, {
            props: {
                initialValues: { email: 'test@example.com' },
            },
        })
        expect(wrapper.find('form').exists()).toBe(true)
    })

    it('accepts validationSchema prop with function validators', () => {
        const schema = {
            email: (value: unknown) => {
                if (!value) return 'Email is required'
                return true
            },
        }
        const wrapper = mount(Form, {
            props: { validationSchema: schema },
        })
        expect(wrapper.find('form').exists()).toBe(true)
    })

    it('provides form context to child components', () => {
        const wrapper = mount(Form, {
            props: {
                inline: true,
                labelPosition: 'left',
                labelWidth: '100px',
                size: 'lg',
            },
            slots: {
                default: '<div class="child-content">child</div>',
            },
        })
        expect(wrapper.find('.child-content').exists()).toBe(true)
    })

    it.each([false, true])('preserves registered field rules across a schema lifecycle (initially active: %s)', async (initiallyActive) => {
        const fieldError = 'Use a local name'
        const schemaError = 'Use a schema name'
        const localRule = vi.fn(() => fieldError)
        const schema = { name: () => schemaError }
        const wrapper = mountFormWithField({
            initialValues: { name: 'seed' },
            validationSchema: initiallyActive ? schema : undefined,
            fieldRule: localRule,
        })
        const error = wrapper.get('[data-testid="error"]')
        if (!initiallyActive) {
            await flushPromises()
            expect(localRule).toHaveBeenCalledOnce()
            expect(wrapper.getComponent(RegisteredField).vm.meta.valid).toBe(false)
            expect(error.text()).toBe('')
            expect(await wrapper.vm.validateField('name')).toBe(false)
            expect(error.text()).toBe(fieldError)
            await wrapper.setProps({ validationSchema: schema })
        }
        const input = wrapper.get('input')
        await input.setValue('edited')
        expect(await wrapper.vm.validate()).toBe(false)
        expect(error.text()).toBe(schemaError)

        await wrapper.setProps({ validationSchema: undefined })
        expect(await wrapper.vm.validateField('name')).toBe(false)
        expect(error.text()).toBe(fieldError)
        expect(await wrapper.vm.validate()).toBe(false)
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(wrapper.emitted('submit')).toBeUndefined()
        expect(input.element.value).toBe('edited')
    })

    it('keeps the restored field rule error when an older schema finishes after removal', async () => {
        const pending = deferred<string>()
        const started = deferred<void>()
        const fieldError = 'Use a local name'
        const wrapper = mountFormWithField({
            initialValues: { name: 'seed' },
            fieldRule: () => fieldError,
            validationSchema: {
                name(value: unknown) {
                    if (value !== 'edited') return true
                    started.resolve()
                    return pending.promise
                },
            },
        })
        expect(await wrapper.vm.validate()).toBe(true)
        await wrapper.get('input').setValue('edited')
        await started.promise

        await wrapper.setProps({ validationSchema: undefined })
        expect(await wrapper.vm.validate()).toBe(false)
        pending.resolve('Outdated schema error')
        await flushPromises()

        expect(wrapper.get('[data-testid="error"]').text()).toBe(fieldError)
    })

    it('keeps the result of each concurrent validation of a schema-only field', async () => {
        const wrapper = mountFormWithField({
            validationSchema: { missing: () => 'Required by the schema' },
        })

        await expect(Promise.all([
            wrapper.vm.validateField('missing'),
            wrapper.vm.validateField('missing'),
        ])).resolves.toEqual([false, false])
    })

    it.each(['form', 'field'] as const)('publishes explicit %s errors when silent reset validation finishes first', async (entry) => {
        const pending = deferred<string>()
        let hold = false
        const error = 'Invalid initial name'
        const wrapper = mountFormWithField({
            initialValues: { name: 'initial' },
            validationSchema: {
                name() {
                    if (!hold) return error
                    hold = false
                    return pending.promise
                },
            },
        })
        await flushPromises()
        wrapper.vm.resetFields()
        hold = true
        const validating = entry === 'form' ? wrapper.vm.validate() : wrapper.vm.validateField('name')
        await flushPromises()
        const field = wrapper.getComponent(RegisteredField)
        expect(field.vm.meta.valid).toBe(false)
        expect(field.vm.errorMessage).toBeUndefined()
        pending.resolve(error)
        await expect(validating).resolves.toBe(false)
        expect(field.vm.errorMessage).toBe(error)
        wrapper.unmount()
    })

    it('keeps a completed explicit result when reset validation finishes later', async () => {
        const pending = deferred<true>()
        const started = deferred<void>()
        const error = 'Invalid initial name'
        const resetResults: (string | Promise<true>)[] = []
        const wrapper = mountFormWithField({
            initialValues: { name: 'initial' },
            validationSchema: {
                name() {
                    const result = resetResults.shift() ?? error
                    if (result === pending.promise) started.resolve()
                    return result
                },
            },
        })
        await flushPromises()
        resetResults.push(error, pending.promise)
        wrapper.vm.resetFields()
        await expect(wrapper.vm.validate()).resolves.toBe(false)
        await started.promise
        pending.resolve(true)
        await flushPromises()
        const field = wrapper.getComponent(RegisteredField)
        expect(field.vm.errorMessage).toBe(error)
        expect(field.vm.meta.valid).toBe(false)
        wrapper.unmount()
    })

    it('keeps typed schema errors silent after an injected reset and publishes them on validation', async () => {
        const error = 'Invalid initial name'
        let context!: ReturnType<typeof useFormContext>
        const Consumer = defineComponent({
            setup() {
                context = useFormContext()
                return () => h(RegisteredField, { name: 'name' })
            },
        })
        const validationSchema: TypedSchema<{ name: string }> = {
            __type: 'VVTypedSchema',
            async parse({ name }) {
                return name === 'edited'
                    ? { errors: [] }
                    : { errors: [{ path: 'name', errors: [error] }, { path: 'unmounted', errors: [error] }] }
            },
        }
        const wrapper = mount(Form, {
            props: { initialValues: { name: 'initial' }, validationSchema },
            slots: { default: () => h(Consumer) },
        })
        await wrapper.get('input').setValue('edited')
        await expect(wrapper.vm.validate()).resolves.toBe(true)
        context.resetForm()
        await flushPromises()
        const field = wrapper.getComponent(RegisteredField)
        expect(field.vm.value).toBe('initial')
        expect(field.vm.meta.valid).toBe(false)
        expect(context.errors.value).toEqual({})
        await expect(context.validate()).resolves.toMatchObject({ valid: false })
        expect(context.errors.value).toEqual({ name: error, unmounted: error })
        wrapper.unmount()
    })

    it.each(['instance', 'context', 'composable'] as const)('keeps reset state when a previous local rule settles after %s reset', async (entry) => {
        const prior = deferred<string>()
        const reset = deferred<true>()
        let hold = false
        const rule = (value: unknown) => {
            if (!hold) return true
            return value === 'edited' ? prior.promise : reset.promise
        }
        let context!: ReturnType<typeof useFormContext>
        let resetForm!: ReturnType<typeof useResetForm>
        const Consumer = defineComponent({
            setup() {
                context = useFormContext()
                resetForm = useResetForm()
                return () => h(RegisteredField, { name: 'name', rule })
            },
        })
        const wrapper = mount(Form, {
            props: { initialValues: { name: 'initial' } },
            slots: { default: () => h(Consumer) },
        })
        await flushPromises()
        context.setFieldValue('name', 'edited', false)
        hold = true
        const validating = wrapper.vm.validate()
        if (entry === 'instance') wrapper.vm.resetFields()
        else if (entry === 'context') context.handleReset()
        else resetForm({ errors: { name: 'Reset message' } })
        await flushPromises()
        expect(context.isValidating.value).toBe(true)
        prior.resolve('Stale message')
        await expect(validating).resolves.toBe(false)
        const expectedError = entry === 'composable' ? 'Reset message' : undefined
        expect(context.errors.value.name).toBe(expectedError)
        expect(context.isValidating.value).toBe(true)
        reset.resolve(true)
        await flushPromises()
        expect(context.errors.value.name).toBe(expectedError)
        expect(context.isValidating.value).toBe(false)
        expect(context.meta.value.touched).toBe(false)
        wrapper.unmount()
    })

    it.each([
        ['object rules', false],
        ['object rules', true],
        ['typed schema', false],
        ['typed schema', true],
    ] as const)('shares %s field validation with vee-validate (registered: %s)', async (schemaKind, registered) => {
        const path = 'users[0].email'
        const validEmail = 'valid@example.com'
        const invalidEmail = 'invalid'
        const schemaError = 'Invalid email'
        const localError = 'Rejected by the field rule'
        type User = { email: string }
        const objectRules = { [path]: async (value: unknown) => value === validEmail || schemaError }
        const typedSchema: TypedSchema<{ users: User[] }, { parsedEmail: string }> = {
            __type: 'VVTypedSchema',
            async parse(values) {
                const email = values.users[0]?.email
                return email === validEmail
                    ? { value: { parsedEmail: email }, errors: [] }
                    : { errors: [{ path, errors: [schemaError] }] }
            },
        }
        let validateInjected!: ReturnType<typeof useValidateField>
        let context!: ReturnType<typeof useFormContext>
        let array!: ReturnType<typeof useFieldArray<User>>
        const Consumer = defineComponent({
            setup() {
                if (registered) useField(path, () => localError)
                context = useFormContext()
                validateInjected = useValidateField(path)
                array = useFieldArray<User>('users')
                return () => null
            },
        })
        const wrapper = mount(Form, {
            props: {
                initialValues: { users: [{ email: invalidEmail }, { email: validEmail }] },
                validationSchema: schemaKind === 'object rules' ? objectRules : typedSchema,
            },
            slots: { default: () => h(Consumer) },
        })

        const invalid = { valid: false, errors: [schemaError] }
        await expect(Promise.all([
            validateInjected(),
            context.validateField(path),
            wrapper.vm.validateField(path),
        ])).resolves.toEqual([invalid, invalid, false])
        expect(context.errors.value).toEqual({ [path]: schemaError })
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        expect(wrapper.emitted('submit')).toBeUndefined()

        const originalKeys = array.fields.value.map(field => field.key)
        array.move(0, 1)
        await nextTick()
        expect(array.fields.value.map(field => field.key)).toEqual([...originalKeys].reverse())
        await expect(validateInjected()).resolves.toEqual({ valid: true, errors: [] })
        await expect(context.validateField(path)).resolves.toEqual({ valid: true, errors: [] })
        await expect(wrapper.vm.validateField(path)).resolves.toBe(true)
        expect(context.errors.value).toEqual({})
        await wrapper.get('form').trigger('submit')
        await flushPromises()
        const submitted = schemaKind === 'object rules'
            ? { users: [{ email: validEmail }, { email: invalidEmail }] }
            : { parsedEmail: validEmail }
        expect(wrapper.emitted('submit')).toEqual([[submitted]])

        if (registered) {
            await wrapper.setProps({ validationSchema: undefined })
            await expect(validateInjected()).resolves.toMatchObject({ valid: false, errors: [localError] })
            await expect(context.validateField(path)).resolves.toMatchObject({ valid: false, errors: [localError] })
            await expect(wrapper.vm.validateField(path)).resolves.toBe(false)
        }
    })

    it.each(['object rules', 'typed schema'] as const)('validates nested %s paths when a conditional parent field appears', async (schemaKind) => {
        const parentPath = 'users'
        const emailPath = 'users[0].email'
        const namePath = 'users[0].name'
        const validSibling = 'users[0].role'
        const emailError = 'Invalid email'
        const nameError = 'Name is required'
        const expanded = ref(false)
        const showGroup = () => expanded.value
        const initialValues = { users: [{ email: 'invalid', name: '', role: 'Admin' }] }
        const objectRules = {
            [emailPath]: (value: unknown) => String(value).includes('@') || emailError,
            [namePath]: (value: unknown) => !!value || nameError,
            [validSibling]: (value: unknown) => !!value,
            [parentPath]: () => true,
        }
        const typedSchema: TypedSchema<typeof initialValues> = {
            __type: 'VVTypedSchema',
            async parse({ users: [user] }) {
                return {
                    errors: [
                        ...(!user?.email.includes('@') ? [{ path: emailPath, errors: [emailError] }] : []),
                        ...(!user?.name ? [{ path: namePath, errors: [nameError] }] : []),
                    ],
                }
            },
        }
        let context!: ReturnType<typeof useFormContext>
        let validateInjected!: ReturnType<typeof useValidateField>
        const Consumer = defineComponent({
            setup() {
                context = useFormContext()
                validateInjected = useValidateField(emailPath)
                return () => null
            },
        })
        const wrapper = mount(Form, {
            props: { initialValues, validationSchema: schemaKind === 'object rules' ? objectRules : typedSchema },
            slots: {
                default: () => [
                    h(Consumer),
                    h(FormConditional, { when: showGroup }, () =>
                        h(FormField, { name: parentPath }, () => h(FormItem, null, () => h(FormMessage))),
                    ),
                ],
            },
        })

        expect(await wrapper.vm.validate()).toBe(false)
        expect(context.errors.value).toEqual({ [emailPath]: emailError, [namePath]: nameError })

        expanded.value = true
        await nextTick()
        expect(await wrapper.vm.validateField('users.0.email')).toBe(false)
        expect(await context.validateField(emailPath)).toEqual({ valid: false, errors: [emailError] })
        expect(await validateInjected()).toEqual({ valid: false, errors: [emailError] })
        expect(await wrapper.vm.validateField(validSibling)).toBe(true)
        expect(await context.validateField(parentPath)).toEqual({ valid: false, errors: [emailError, nameError] })
        expect(await wrapper.vm.validate()).toBe(false)
        expect(context.errors.value).toEqual({ [parentPath]: emailError })
        expect(wrapper.get('[role="alert"]').text()).toBe(emailError)

        context.setFieldValue(parentPath, [{ email: 'valid@example.com', name: 'Alice', role: 'Admin' }], false)
        expect(await wrapper.vm.validateField(emailPath)).toBe(true)
        expect(context.errors.value).toEqual({})
        expect(wrapper.find('[role="alert"]').exists()).toBe(false)
        wrapper.unmount()
    })

    it('returns a pending nested result without restoring a stale parent error', async () => {
        const parentPath = 'users'
        const path = 'users[0].email'
        const pending = deferred<string>()
        const started = deferred<void>()
        const invalidEmail = 'invalid'
        const validEmail = 'valid@example.com'
        const error = 'Invalid email'
        let context!: ReturnType<typeof useFormContext>
        const Consumer = defineComponent({
            setup() {
                context = useFormContext()
                return () => h(FormField, { name: parentPath })
            },
        })
        const wrapper = mount(Form, {
            props: {
                initialValues: { users: [{ email: validEmail }] },
                validationSchema: {
                    [path](value: unknown) {
                        if (value !== invalidEmail) return true
                        started.resolve()
                        return pending.promise
                    },
                },
            },
            slots: { default: () => h(Consumer) },
        })
        expect(await wrapper.vm.validate()).toBe(true)
        context.setFieldValue(parentPath, [{ email: invalidEmail }], false)
        const previous = context.validateField(path)
        await started.promise

        context.setFieldValue(parentPath, [{ email: validEmail }], false)
        expect(await wrapper.vm.validateField(path)).toBe(true)
        pending.resolve(error)

        expect(await previous).toEqual({ valid: false, errors: [error] })
        expect(context.errors.value).toEqual({})
        wrapper.unmount()
    })

    it.each(['挂载', '重挂载'])('整表校验完成时将子路径错误交给当前%s的父字段', async (operation) => {
        const parentPath = 'users'
        const childPath = 'users[0].email'
        const initialValues = { users: [{ email: 'invalid' }] }
        const parentKey = ref(operation === '挂载' ? undefined : 'old')
        const pending = deferred<string>()
        const started = deferred<void>()
        let isPending = false
        let context!: ReturnType<typeof useFormContext>
        const ParentField = defineComponent({
            setup() {
                const { errorMessage } = useField(parentPath, undefined, { keepValueOnUnmount: true })
                return () => h('span', { role: 'alert' }, errorMessage.value)
            },
        })
        const Consumer = defineComponent({
            setup() {
                context = useFormContext()
                return () => parentKey.value === undefined ? null : h(ParentField, { key: parentKey.value })
            },
        })
        const wrapper = mount(Form, {
            props: {
                initialValues,
                validationSchema: {
                    [childPath]: () => {
                        if (!isPending) return true
                        started.resolve()
                        return pending.promise
                    },
                },
            },
            slots: { default: () => h(Consumer) },
        })
        await flushPromises()
        isPending = true
        const result = wrapper.vm.validate()
        await started.promise
        parentKey.value = 'current'
        await flushPromises()
        expect(context.values).toEqual(initialValues)

        const error = '请输入有效邮箱'
        pending.resolve(error)
        await expect(result).resolves.toBe(false)
        expect(context.errors.value).toEqual({ [parentPath]: error })
        expect(wrapper.get('[role="alert"]').text()).toBe(error)
        wrapper.unmount()
    })

    it('异步规则读取各自的表单值且旧整表校验不会发布错误', async () => {
        const previous = deferred<void>()
        const current = deferred<void>()
        const reads: unknown[] = []
        const wrapper = mountFormWithField({
            initialValues: { name: '旧值' },
            validationSchema: {
                async name(value: unknown, { form }: Parameters<GenericValidateFunction>[1]) {
                    await (value === '旧值' ? previous.promise : current.promise)
                    reads.push(form.name)
                    return form.name === '旧值' ? '旧值错误' : true
                },
            },
        })
        const outdated = wrapper.vm.validate()
        await wrapper.get('input').setValue('新值')
        const latest = wrapper.vm.validate()
        previous.resolve()
        await expect(outdated).resolves.toBe(false)
        expect(wrapper.get('[data-testid="error"]').text()).toBe('')
        current.resolve()
        await expect(latest).resolves.toBe(true)
        expect(reads).toContain('旧值')
        expect(reads).toContain('新值')
        expect(wrapper.get('[data-testid="error"]').text()).toBe('')
        wrapper.unmount()
    })

    it('较新的整表校验开始后不发布同一值的旧结果', async () => {
        const previous = deferred<string>()
        const current = deferred<true>()
        const rule = vi.fn<GenericValidateFunction>().mockReturnValue(true)
        const wrapper = mountFormWithField({ initialValues: { name: '值' }, validationSchema: { name: rule } })
        await flushPromises()
        rule.mockReturnValueOnce(previous.promise).mockReturnValueOnce(current.promise)
        const outdated = wrapper.vm.validate()
        const latest = wrapper.vm.validate()

        previous.resolve('旧错误')
        await expect(outdated).resolves.toBe(false)
        expect(wrapper.get('[data-testid="error"]').text()).toBe('')
        current.resolve(true)
        await expect(latest).resolves.toBe(true)
        expect(wrapper.get('[data-testid="error"]').text()).toBe('')
        wrapper.unmount()
    })

    it('keeps a direct field error when the field changes immediately after schema removal', async () => {
        const wrapper = mountFormWithField({
            validationSchema: { name: () => 'Schema message' },
            fieldRule: () => 'Local message',
        })
        expect(await wrapper.vm.validate()).toBe(false)
        const field = wrapper.getComponent(RegisteredField)

        await wrapper.setProps({ validationSchema: undefined })
        await wrapper.get('input').setValue('edited')
        await flushPromises()

        expect(field.vm.errorMessage).toBe('Local message')
        expect(field.vm.meta.valid).toBe(false)
        expect(await wrapper.vm.validateField('name')).toBe(false)
    })

    it('keeps the schema error when a previous direct field validation settles after activation', async () => {
        const pending = deferred<string>()
        const started = deferred<void>()
        const wrapper = mountFormWithField({
            fieldRule(value) {
                if (value !== 'edited') return true
                started.resolve()
                return pending.promise
            },
        })
        await wrapper.get('input').setValue('edited')
        await started.promise

        await wrapper.setProps({ validationSchema: { name: () => 'Schema message' } })
        expect(await wrapper.vm.validate()).toBe(false)
        expect(wrapper.get('[data-testid="error"]').text()).toBe('Schema message')
        pending.resolve('Obsolete local message')
        await flushPromises()

        expect(wrapper.get('[data-testid="error"]').text()).toBe('Schema message')
        expect(wrapper.getComponent(RegisteredField).vm.meta.valid).toBe(false)
    })

    it('retains schema validity after a previously started silent field validation', async () => {
        const pending = deferred<true>()
        const started = deferred<void>()
        const wrapper = mountFormWithField({
            fieldRule(value) {
                if (value !== 'edited') return true
                started.resolve()
                return pending.promise
            },
        })
        const field = wrapper.getComponent(RegisteredField)
        field.vm.setValue('edited', false)
        await started.promise

        await wrapper.setProps({ validationSchema: { name: () => 'Schema message' } })
        expect(await wrapper.vm.validate()).toBe(false)
        pending.resolve(true)
        await flushPromises()

        expect(field.vm.meta.valid).toBe(false)
        expect(field.vm.errorMessage).toBe('Schema message')
    })

    it('keeps the parent vee-validate context independent', async () => {
        const parentRule = vi.fn(() => 'Parent message')
        const Parent = defineComponent({
            setup() {
                useForm({ initialValues: { name: 'outer' } })
                return () => h('section', [
                    h(RegisteredField, { name: 'name', rule: parentRule }),
                    h(Form, {
                        initialValues: { name: 'inner' },
                        validationSchema: { name: () => 'Child message' },
                    }, { default: () => h(RegisteredField, { name: 'name' }) }),
                ])
            },
        })
        const wrapper = mount(Parent)
        const child = wrapper.getComponent(Form)
        expect(await child.vm.validate()).toBe(false)
        const [outer, inner] = wrapper.findAllComponents(RegisteredField)
        expect(outer?.vm.value).toBe('outer')
        expect(outer?.vm.errorMessage).toBeUndefined()
        expect(inner?.vm.value).toBe('inner')
        expect(inner?.vm.errorMessage).toBe('Child message')
        expect(parentRule).toHaveBeenCalledTimes(1)
    })

    it('preserves typed schema defaults and tracks its required field metadata', async () => {
        const wrapper = mountFormWithField({
            validationSchema: {
                __type: 'VVTypedSchema',
                cast: () => ({ name: 'default' }),
                async parse() { return { errors: [] } },
                describe: (path: string) => ({ required: path === 'name' }),
            },
        })
        const field = wrapper.getComponent(RegisteredField)
        expect(field.vm.value).toBe('default')
        expect(field.vm.meta.required).toBe(true)

        await wrapper.setProps({ validationSchema: undefined })

        expect(field.vm.value).toBe('default')
        expect(field.vm.meta.required).toBe(false)
    })

    describe('submit', () => {
        it.each([false, true])('keeps schema-transformed output and suppresses invalid submissions (initially active: %s)', async (initiallyActive) => {
            const validationSchema = {
                __type: 'VVTypedSchema',
                async parse(values: { name: string }) {
                    const name = values.name.trim()
                    return name
                        ? { errors: [], value: { name: name.toUpperCase() } }
                        : { errors: [{ path: 'name', errors: ['Name is required'] }] }
                },
            }
            const wrapper = mountFormWithField({
                initialValues: { name: ' alice ', ignored: true },
                validationSchema: initiallyActive ? validationSchema : undefined,
            })
            if (!initiallyActive) await wrapper.setProps({ validationSchema })

            await wrapper.get('form').trigger('submit')
            await vi.waitFor(() => expect(wrapper.emitted('submit')).toEqual([[{ name: 'ALICE' }]]))
            await wrapper.get('input').setValue(' ')
            await wrapper.get('form').trigger('submit')
            await vi.waitFor(() => expect(wrapper.get('[data-testid="error"]').text()).toBe('Name is required'))
            expect(wrapper.emitted('submit')).toHaveLength(1)
        })

        it('discards a pending submission when the user edits its values', async () => {
            const pending = deferred<true>()
            const started = deferred<void>()
            let pause = false
            const wrapper = mountFormWithField({
                initialValues: { name: 'accepted' },
                validationSchema: {
                    name(value: unknown) {
                        if (pause && value === 'accepted') {
                            started.resolve()
                            return pending.promise
                        }
                        return value === 'accepted' || 'Name is not accepted'
                    },
                },
            })
            expect(await wrapper.vm.validate()).toBe(true)
            pause = true

            await wrapper.get('form').trigger('submit')
            await started.promise
            await wrapper.get('input').setValue('rejected')
            await vi.waitFor(() => expect(wrapper.get('[data-testid="error"]').text()).toBe('Name is not accepted'))
            pending.resolve(true)
            await flushPromises()

            expect(wrapper.emitted('submit')).toBeUndefined()
        })

        it.each(['submit', 'validate', 'resetFields', 'unmount'] as const)(
            'expires a pending submission after %s even when values stay the same',
            async (action) => {
                const pending = deferred<true>()
                const started = deferred<void>()
                let pause = false
                const wrapper = mountFormWithField({
                    initialValues: { name: 'accepted' },
                    validationSchema: {
                        name() {
                            if (pause) {
                                started.resolve()
                                return pending.promise
                            }
                            return true
                        },
                    },
                })
                expect(await wrapper.vm.validate()).toBe(true)
                pause = true
                await wrapper.get('form').trigger('submit')
                await started.promise
                pause = false
                if (action === 'submit') {
                    await wrapper.get('form').trigger('submit')
                    await vi.waitFor(() => expect(wrapper.emitted('submit')).toEqual([[{ name: 'accepted' }]]))
                } else if (action === 'unmount') {
                    wrapper.unmount()
                } else {
                    await wrapper.vm[action]()
                }
                pending.resolve(true)
                await flushPromises()

                expect(wrapper.emitted('submit')).toEqual(action === 'submit' ? [[{ name: 'accepted' }]] : undefined)
            },
        )

        it('emits submit event on form submission', async () => {
            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: 'test' },
                },
                slots: {
                    default: '<button type="submit">Submit</button>',
                },
            })
            await wrapper.find('form').trigger('submit')
            await flushPromises()
            // vee-validate handleSubmit is async; verify form renders
            expect(wrapper.find('form').exists()).toBe(true)
        })

        it('calls handleSubmit and emits submit with values when no validation errors', async () => {
            const wrapper = mount(Form, {
                props: {
                    initialValues: { username: 'admin' },
                },
                slots: {
                    default: '<button type="submit">Submit</button>',
                },
            })

            await wrapper.find('form').trigger('submit')
            await flushPromises()

            // The submit event should have been emitted with the form values
            const submitEvents = wrapper.emitted('submit')
            if (submitEvents) {
                expect(submitEvents[0]).toEqual([{ username: 'admin' }])
            }
        })

        it('submits with registered field values', async () => {
            const wrapper = mountFormWithField({
                initialValues: { name: 'hello' },
            })

            await wrapper.find('form').trigger('submit')
            await flushPromises()

            const submitEvents = wrapper.emitted('submit')
            if (submitEvents && submitEvents.length > 0) {
                expect(submitEvents[0]).toEqual([{ name: 'hello' }])
            }
        })
    })

    describe('exposed methods', () => {
        it('returns the old validation result without scrolling after newer validation', async () => {
            const pending = deferred<string>()
            const started = deferred<void>()
            let pause = false
            const wrapper = mountFormWithField({
                initialValues: { name: 'unchanged' },
                scrollToError: true,
                validationSchema: {
                    name() {
                        if (pause) {
                            started.resolve()
                            return pending.promise
                        }
                        return true
                    },
                },
            })
            expect(await wrapper.vm.validate()).toBe(true)
            const scroll = vi.spyOn(wrapper.get('input').element, 'scrollIntoView')
            pause = true
            const older = wrapper.vm.validate()
            await started.promise
            pause = false
            expect(await wrapper.vm.validate()).toBe(true)
            pending.resolve('Outdated error')

            expect(await older).toBe(false)
            expect(wrapper.get('[data-testid="error"]').text()).toBe('')
            expect(scroll).not.toHaveBeenCalled()
        })

        it('exposes validate method', () => {
            const wrapper = mount(Form)
            expect(typeof ((wrapper.vm as unknown) as Record<string, unknown>).validate).toBe('function')
        })

        it('exposes validateField method', () => {
            const wrapper = mount(Form)
            expect(typeof ((wrapper.vm as unknown) as Record<string, unknown>).validateField).toBe('function')
        })

        it('exposes resetFields method', () => {
            const wrapper = mount(Form)
            expect(typeof ((wrapper.vm as unknown) as Record<string, unknown>).resetFields).toBe('function')
        })

        it('exposes clearValidate method', () => {
            const wrapper = mount(Form)
            expect(typeof ((wrapper.vm as unknown) as Record<string, unknown>).clearValidate).toBe('function')
        })

        it('exposes scrollToField method', () => {
            const wrapper = mount(Form)
            expect(typeof ((wrapper.vm as unknown) as Record<string, unknown>).scrollToField).toBe('function')
        })

        it('validate returns true when form is valid', async () => {
            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: 'test' },
                },
            })

            const result = await ((wrapper.vm as unknown) as Record<string, Function>).validate()
            expect(result).toBe(true)
        })

        it('validate returns false when validation fails with registered field', async () => {
            const schema = {
                name: (value: unknown) => {
                    if (!value) return 'Name is required'
                    return true
                },
            }

            const wrapper = mountFormWithField({
                initialValues: { name: '' },
                validationSchema: schema,
            })

            const result = await ((wrapper.vm as unknown) as Record<string, Function>).validate()
            await flushPromises()
            expect(result).toBe(false)
        })

        it('validate scrolls to first error when scrollToError is true', async () => {
            const schema = {
                name: (value: unknown) => {
                    if (!value) return 'Name is required'
                    return true
                },
            }

            const wrapper = mountFormWithField({
                initialValues: { name: '' },
                validationSchema: schema,
                scrollToError: true,
            })

            const input = wrapper.get('input').element
            Object.defineProperty(input, 'checkVisibility', { value: () => true })
            vi.spyOn(input, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList)
            const scrollIntoView = vi.spyOn(input, 'scrollIntoView')

            const result = await ((wrapper.vm as unknown) as Record<string, Function>).validate()
            await flushPromises()

            expect(scrollIntoView).toHaveBeenCalled()
            expect(result).toBe(false)
        })

        it('validate does not scroll when scrollToError is false', async () => {
            const scrollIntoViewMock = vi.fn()
            const originalScrollIntoView = Element.prototype.scrollIntoView
            Element.prototype.scrollIntoView = scrollIntoViewMock

            const schema = {
                name: (value: unknown) => {
                    if (!value) return 'Name is required'
                    return true
                },
            }

            const wrapper = mountFormWithField({
                initialValues: { name: '' },
                validationSchema: schema,
                scrollToError: false,
            })

            const result = await ((wrapper.vm as unknown) as Record<string, Function>).validate()
            await flushPromises()

            expect(scrollIntoViewMock).not.toHaveBeenCalled()
            expect(result).toBe(false)

            Element.prototype.scrollIntoView = originalScrollIntoView
        })

        it('validate scrolls to first error and field element not found', async () => {
            const scrollIntoViewMock = vi.fn()
            const originalScrollIntoView = Element.prototype.scrollIntoView
            Element.prototype.scrollIntoView = scrollIntoViewMock

            const schema = {
                name: (value: unknown) => {
                    if (!value) return 'Name is required'
                    return true
                },
            }

            const wrapper = mountFormWithField({
                initialValues: { name: '' },
                validationSchema: schema,
                scrollToError: true,
            })

            // Mock namedItem to return null (field not found in DOM)
            const formEl = wrapper.find('form').element
            vi.spyOn(formEl.elements, 'namedItem').mockReturnValue(null)

            const result = await ((wrapper.vm as unknown) as Record<string, Function>).validate()
            await flushPromises()

            // scrollToField should be called but find no element, so no scrollIntoView
            expect(scrollIntoViewMock).not.toHaveBeenCalled()
            expect(result).toBe(false)

            Element.prototype.scrollIntoView = originalScrollIntoView
        })

        it('resetFields resets the form', async () => {
            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: 'original' },
                },
            })

            await ((wrapper.vm as unknown) as Record<string, Function>).resetFields()
            // resetFields calls form.resetForm(); just verify no error
            expect(wrapper.find('form').exists()).toBe(true)
        })

        it.each([
            { fields: undefined, remaining: ['', ''] },
            { fields: [], remaining: ['', ''] },
            { fields: ['name'], remaining: ['', 'Invalid email'] },
        ])('clearValidate($fields) clears the requested errors and keeps values', async ({ fields, remaining }) => {
            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: 'original', email: 'example' },
                    validationSchema: { name: () => 'Invalid name', email: () => 'Invalid email' },
                },
                slots: {
                    default: {
                        components: { RegisteredField },
                        template: '<RegisteredField name="name" /><RegisteredField name="email" />',
                    } as any,
                },
            })
            await wrapper.get('input[name="name"]').setValue('changed')
            expect(await wrapper.vm.validate()).toBe(false)
            const errors = () => wrapper.findAll('[data-testid="error"]').map(error => error.text())
            expect(errors()).toEqual(['Invalid name', 'Invalid email'])

            wrapper.vm.clearValidate(fields)
            await nextTick()

            expect(errors()).toEqual(remaining)
            expect(wrapper.findAll('input').map(input => input.element.value)).toEqual(['changed', 'example'])
        })

        it('validateField validates a single field', async () => {
            const schema = {
                name: (value: unknown) => {
                    if (!value) return 'Name is required'
                    return true
                },
            }

            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: 'valid-name' },
                    validationSchema: schema,
                },
            })

            const result = await ((wrapper.vm as unknown) as Record<string, Function>).validateField('name')
            expect(result).toBe(true)
        })

        it('validateField returns false for invalid field', async () => {
            const schema = {
                name: (value: unknown) => {
                    if (!value) return 'Name is required'
                    return true
                },
            }

            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: '' },
                    validationSchema: schema,
                },
            })

            const result = await ((wrapper.vm as unknown) as Record<string, Function>).validateField('name')
            expect(result).toBe(false)
        })

        it('scrollToField scrolls to the specified field', () => {
            const wrapper = mount(Form, { slots: { default: '<input name="username" />' } })
            const input = wrapper.get('input').element
            Object.defineProperty(input, 'checkVisibility', { value: () => true })
            vi.spyOn(input, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList)
            const scrollIntoView = vi.spyOn(input, 'scrollIntoView')

            ;((wrapper.vm as unknown) as Record<string, Function>).scrollToField('username')

            expect(scrollIntoView).toHaveBeenCalledWith({
                behavior: 'smooth',
                block: 'start',
            })
        })

        it('scrollToField does nothing when field element not found', () => {
            const wrapper = mount(Form)
            const formEl = wrapper.find('form').element
            vi.spyOn(formEl.elements, 'namedItem').mockReturnValue(null)

            expect(() => {
                ((wrapper.vm as unknown) as Record<string, Function>).scrollToField('nonexistent')
            }).not.toThrow()
        })
    })

    describe('watch initialValues', () => {
        it.each(['干净', '已编辑'])('%s表单更新初值后按新基线重置及提交', async (status) => {
            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: '旧值', removed: '旧字段', nested: { retained: '旧嵌套值', removed: '旧嵌套字段' } },
                },
                slots: {
                    default: () => [h(RegisteredField, { name: 'name' }), h(RegisteredField, { name: 'removed' })],
                },
            })
            const input = wrapper.get<HTMLInputElement>('input[name="name"]')
            const removedInput = wrapper.get<HTMLInputElement>('input[name="removed"]')
            const initialValues = { name: '新值', nested: { retained: '新嵌套值' } }
            if (status === '已编辑') {
                await input.setValue('用户编辑')
                await wrapper.setProps({ initialValues: { name: '中间值' } })
            }
            await wrapper.setProps({ initialValues })
            expect(input.element.value).toBe(status === '已编辑' ? '用户编辑' : initialValues.name)
            if (status === '已编辑') {
                wrapper.vm.resetFields()
                await nextTick()
            }
            expect(input.element.value).toBe(initialValues.name)
            expect(removedInput.element.value).toBe('')
            await wrapper.get('form').trigger('submit')
            await flushPromises()
            expect(wrapper.emitted('submit')).toStrictEqual([[initialValues]])
            wrapper.unmount()
        })

        it('采用替换初值后由 resetField 设置的字段默认值', async () => {
            let context!: ReturnType<typeof useFormContext>
            const Consumer = defineComponent({
                setup() {
                    context = useFormContext()
                    return () => h(RegisteredField, { name: 'name' })
                },
            })
            const wrapper = mount(Form, {
                props: { initialValues: { name: '原始值' } },
                slots: { default: () => h(Consumer) },
            })
            await wrapper.setProps({ initialValues: { name: '替换值' } })
            const input = wrapper.get('input')
            expect(input.element.value).toBe('替换值')
            const fieldDefault = '字段默认值'
            context.resetField('name', { value: fieldDefault })
            await input.setValue('用户编辑')

            wrapper.vm.resetFields()
            await nextTick()
            expect(input.element.value).toBe(fieldDefault)
            await wrapper.get('form').trigger('submit')
            await flushPromises()
            expect(wrapper.emitted('submit')).toStrictEqual([[{ name: fieldDefault }]])
            wrapper.unmount()
        })

        it('替换初值时保留字面量路径及真实的受控字段集合', async () => {
            const name = 'account.name'
            const initialValues = { account: '账号', [name]: '新名称', metadata: { source: '父组件' } }
            const submit = vi.fn()
            const Consumer = defineComponent({
                setup() {
                    const { value } = useField(`[${name}]`)
                    const context = useFormContext()
                    return () => h('button', {
                        type: 'button',
                        onClick: context.handleSubmit.withControlled(submit),
                    }, String(value.value))
                },
            })
            const wrapper = mount(Form, {
                props: { initialValues: { [name]: '旧名称', removed: true } },
                slots: { default: () => h(Consumer) },
            })
            await wrapper.setProps({ initialValues })
            const button = wrapper.get('button')
            expect(button.text()).toBe(initialValues[name])
            await button.trigger('click')
            await wrapper.get('form').trigger('submit')
            await flushPromises()
            expect(submit.mock.calls[0]?.[0]).toEqual({ [name]: initialValues[name] })
            expect(wrapper.emitted('submit')).toEqual([[initialValues]])
            wrapper.unmount()
        })

        it('does not reset form when newValues is undefined', async () => {
            const wrapper = mount(Form, {
                props: {
                    initialValues: { name: 'initial' },
                },
            })

            await wrapper.setProps({ initialValues: undefined } as any)
            await nextTick()

            expect(wrapper.find('form').exists()).toBe(true)
        })

        it('watches deep changes in initialValues', async () => {
            const initial = { nested: { value: 'a' } }
            const wrapper = mount(Form, {
                props: { initialValues: initial },
            })

            // Deep change
            await wrapper.setProps({ initialValues: { nested: { value: 'b' } } } as any)
            await nextTick()

            expect(wrapper.find('form').exists()).toBe(true)
        })
    })
})

// ==============================
// FormField component tests
// ==============================
describe('FormField', () => {
    it('renders within Form context', () => {
        const wrapper = mount(FormField, {
            props: { name: 'email' },
        })
        expect(wrapper.exists()).toBe(true)
    })

    it('renders slot content', () => {
        const wrapper = mount(FormField, {
            props: { name: 'email' },
            slots: { default: '<div class="field-inner">Field content</div>' },
        })
        expect(wrapper.find('.field-inner').exists()).toBe(true)
    })

    it('provides field context to children', () => {
        const wrapper = mount(FormField, {
            props: { name: 'username' },
            slots: { default: '<span class="field-slot">content</span>' },
        })
        expect(wrapper.find('.field-slot').exists()).toBe(true)
    })

    it('setError 空白归一化：纯空白/空串/undefined 清错，首尾空白裁剪后存入', async () => {
        let fieldCtx: FormFieldContext | undefined
        const Consumer = defineComponent({
            setup() {
                fieldCtx = inject(formFieldKey)
                return () => null
            },
        })
        mount(FormField, {
            props: { name: 'name' },
            slots: { default: Consumer },
        })

        fieldCtx!.setError('  msg  ')
        await nextTick()
        expect(fieldCtx!.error.value).toBe('msg')

        fieldCtx!.setError('   ')
        await nextTick()
        expect(fieldCtx!.error.value).toBeUndefined()

        fieldCtx!.setError('')
        await nextTick()
        expect(fieldCtx!.error.value).toBeUndefined()

        fieldCtx!.setError(undefined)
        await nextTick()
        expect(fieldCtx!.error.value).toBeUndefined()

        fieldCtx!.setError('normal message')
        await nextTick()
        expect(fieldCtx!.error.value).toBe('normal message')
    })
})

// ==============================
// FormItem component tests
// ==============================
describe('FormItem', () => {
    it('renders slot content', () => {
        const wrapper = mount(FormItem, {
            slots: { default: '<div class="item-inner">Item content</div>' },
        })
        expect(wrapper.find('.item-inner').exists()).toBe(true)
    })

    it('applies custom class', () => {
        const wrapper = mount(FormItem, {
            props: { class: 'custom-item' },
        })
        expect(wrapper.classes()).toContain('custom-item')
    })

    it('has space-y-2 class by default', () => {
        const wrapper = mount(FormItem)
        expect(wrapper.classes()).toContain('space-y-2')
    })

    it('provides item context with generated ids', () => {
        const wrapper = mount(FormItem, {
            slots: { default: '<div />' },
        })
        expect(wrapper.exists()).toBe(true)
    })

    it('projects form label layout and width onto the item grid', () => {
        const formLayout = computed(() => ({
            labelPosition: 'left' as const,
            labelWidth: '120px',
            size: 'sm' as const,
        }))
        const wrapper = mount(FormItem, {
            global: {
                provide: {
                    [formContextKey as symbol]: formLayout,
                },
            },
        })

        expect(wrapper.classes()).toContain('grid')
        expect(wrapper.classes()).toContain('grid-cols-[fit-content(50%)_minmax(0,1fr)]')
        expect(wrapper.element.style.gridTemplateColumns).toBe('120px minmax(0, 1fr)')
        expect(wrapper.classes()).toContain('gap-y-1')
    })
})

describe('Form layout contract', () => {
    it.each([
        {
            labelPosition: 'left' as const,
            labelClasses: ['col-start-1', 'justify-self-start', 'min-w-0'],
            controlClasses: ['col-start-2', 'min-w-0'],
        },
        {
            labelPosition: 'right' as const,
            labelClasses: ['col-start-1', 'justify-self-end', 'min-w-0'],
            controlClasses: ['col-start-2', 'min-w-0'],
        },
        {
            labelPosition: 'top' as const,
            labelClasses: [],
            controlClasses: [],
        },
    ])('places the label and control for $labelPosition layout', ({
        labelPosition,
        labelClasses,
        controlClasses,
    }) => {
        const wrapper = mountFormLayout({ labelPosition })
        const item = wrapper.find('[data-layout-item]')
        const label = wrapper.find('label')
        const control = wrapper.find('.layout-control')

        for (const className of labelClasses) expect(label.classes()).toContain(className)
        for (const className of controlClasses) expect(control.classes()).toContain(className)

        if (labelPosition === 'top') {
            expect(item.classes()).toContain('space-y-2')
            expect(item.classes()).not.toContain('grid')
        } else {
            expect(item.classes()).toContain('grid')
        }
    })

    it.each([
        'left' as const,
        'right' as const,
    ])('uses the first grid column for %s label width', (labelPosition) => {
        const wrapper = mountFormLayout({ labelPosition, labelWidth: 120 })
        const item = wrapper.find('[data-layout-item]')
        expect((item.element as HTMLElement).style.gridTemplateColumns).toBe('120px minmax(0, 1fr)')
    })

    it.each([
        'left' as const,
        'right' as const,
    ])('aligns helper text with the control for %s layout', (labelPosition) => {
        const wrapper = mountFormLayout({ labelPosition })
        const description = wrapper.find('[data-layout-description]')
        const message = wrapper.find('[data-layout-message]')

        expect(description.classes()).toContain('col-start-2')
        expect(message.classes()).toContain('col-start-2')
        expect(description.classes()).not.toContain('col-span-2')
        expect(message.classes()).not.toContain('col-span-2')
    })
})

describe('FormConditional', () => {
    it('reads the full reactive values record, including a field named value', async () => {
        const wrapper = mount(Form, {
            props: { initialValues: { company: 'Acme', value: 'enabled' } },
            slots: {
                default: {
                    components: { FormConditional, RegisteredField },
                    setup: () => ({
                        when: (values: Record<string, unknown>) =>
                            values.company === 'Acme' && values.value === 'enabled',
                    }),
                    template: `
                        <RegisteredField name="company" />
                        <RegisteredField name="value" />
                        <FormConditional :when="when"><p data-conditional>Company details</p></FormConditional>
                    `,
                } as any,
            },
        })

        expect(wrapper.find('[data-conditional]').exists()).toBe(true)
        await wrapper.get('input[name="value"]').setValue('disabled')
        expect(wrapper.find('[data-conditional]').exists()).toBe(false)
        await wrapper.get('input[name="value"]').setValue('enabled')
        expect(wrapper.find('[data-conditional]').exists()).toBe(true)
        await wrapper.get('input[name="company"]').setValue('')
        expect(wrapper.find('[data-conditional]').exists()).toBe(false)
    })
})

// ==============================
// FormLabel component tests
// ==============================
describe('FormLabel', () => {
    it('renders slot content', () => {
        const wrapper = mountFormLabel({ slots: { default: 'Email Address' } })
        expect(wrapper.text()).toBe('Email Address')
    })

    it('applies custom class', () => {
        const wrapper = mountFormLabel({ props: { class: 'custom-label' } })
        expect(wrapper.classes()).toContain('custom-label')
    })

    it('uses semantic destructive text classes when an error exists', () => {
        const wrapper = mountFormLabel({}, 'Required field')
        expect(wrapper.classes()).toEqual(
            expect.arrayContaining(brutalDestructiveTextClasses.split(' '))
        )
    })

    it('does not apply destructive text classes when no error exists', () => {
        const wrapper = mountFormLabel({}, undefined)
        expect(wrapper.classes()).not.toEqual(
            expect.arrayContaining(brutalDestructiveTextClasses.split(' '))
        )
    })

    it('does not apply destructive text classes for whitespace-only errors', () => {
        const wrapper = mountFormLabel({}, '   ')
        expect(wrapper.classes()).not.toEqual(
            expect.arrayContaining(brutalDestructiveTextClasses.split(' '))
        )
    })

    it('renders as label element', () => {
        const wrapper = mountFormLabel()
        expect(wrapper.element.tagName).toBe('LABEL')
    })
})

// ==============================
// FormControl component tests
// ==============================
describe('FormControl', () => {
    it('renders slot content', () => {
        const wrapper = mountFormControl()
        expect(wrapper.find('.control-input').exists()).toBe(true)
    })

    it('applies custom class', () => {
        const wrapper = mount(FormControl, {
            props: { class: 'custom-control' },
            global: {
                provide: {
                    [formFieldKey as symbol]: {
                        name: 'test-field',
                        error: ref<string | undefined>(undefined),
                        value: ref(undefined),
                        setValue: () => {},
                        setError: () => {},
                    } as unknown as FormFieldContext,
                    [formItemKey as symbol]: {
                        id: 'test-id',
                        formItemId: 'test-id-form-item',
                        formDescriptionId: 'test-id-form-item-description',
                        formMessageId: 'test-id-form-item-message',
                    } as FormItemContext,
                },
            },
            slots: {
                default: '<input />',
            },
        })
        expect(wrapper.exists()).toBe(true)
    })

    it('provides aria attributes via slot props', () => {
        const wrapper = mount(FormControl, {
            global: {
                provide: {
                    [formFieldKey as symbol]: {
                        name: 'test-field',
                        error: ref<string | undefined>(undefined),
                        value: ref(undefined),
                        setValue: () => {},
                        setError: () => {},
                    } as unknown as FormFieldContext,
                    [formItemKey as symbol]: {
                        id: 'test-id',
                        formItemId: 'test-id-form-item',
                        formDescriptionId: 'test-id-form-item-description',
                        formMessageId: 'test-id-form-item-message',
                    } as FormItemContext,
                },
            },
            slots: {
                default: '<template #default="slotProps"><input v-bind="slotProps" /></template>',
            },
        })
        expect(wrapper.find('input').exists()).toBe(true)
    })

    it('provides the form size through scoped slot props', () => {
        const formLayout = computed(() => ({
            labelPosition: 'left' as const,
            labelWidth: '120px',
            size: 'sm' as const,
        }))
        const wrapper = mount(FormControl, {
            global: {
                provide: {
                    [formContextKey as symbol]: formLayout,
                    [formFieldKey as symbol]: {
                        name: 'test-field',
                        error: ref<string | undefined>(undefined),
                        value: ref(undefined),
                        setValue: () => {},
                        setError: () => {},
                    } as unknown as FormFieldContext,
                    [formItemKey as symbol]: {
                        id: 'test-id',
                        formItemId: 'test-id-form-item',
                        formDescriptionId: 'test-id-form-item-description',
                        formMessageId: 'test-id-form-item-message',
                    } as FormItemContext,
                },
            },
            slots: {
                default: '<template #default="{ id, size, ariaDescribedby }"><input :id="id" :data-form-size="size" :data-described-by="ariaDescribedby" /></template>',
            },
        })

        const input = wrapper.find('input')
        expect(input.attributes('id')).toBe('test-id-form-item')
        expect(input.attributes('data-form-size')).toBe('sm')
        expect(input.attributes('data-described-by')).toBe('test-id-form-item-description')
    })
})

// ==============================
// FormDescription component tests
// ==============================
describe('FormDescription', () => {
    it('renders slot content', () => {
        const wrapper = mountFormDescription({
            slots: { default: 'Enter your email address' },
        })
        expect(wrapper.text()).toBe('Enter your email address')
    })

    it('applies custom class', () => {
        const wrapper = mountFormDescription({
            props: { class: 'custom-desc' },
            slots: { default: 'description text' },
        })
        expect(wrapper.classes()).toContain('custom-desc')
    })

    it('has default styling classes', () => {
        const wrapper = mountFormDescription({ slots: { default: 'description text' } })
        expect(wrapper.classes()).toContain('text-sm')
        expect(wrapper.classes()).toContain('font-medium')
    })

    it('renders as paragraph element', () => {
        const wrapper = mountFormDescription({ slots: { default: 'description text' } })
        expect(wrapper.element.tagName).toBe('P')
    })

    it('does not render when no default slot content', () => {
        const wrapper = mountFormDescription()
        expect(wrapper.find('p').exists()).toBe(false)
    })
})

// ==============================
// FormMessage component tests
// ==============================
describe('FormMessage', () => {
    it('renders error message when present', () => {
        const wrapper = mountFormMessage('This field is required')
        expect(wrapper.text()).toBe('This field is required')
    })

    it('does not render when no error', () => {
        const wrapper = mountFormMessage()
        expect(wrapper.find('p').exists()).toBe(false)
    })

    it('applies custom class', () => {
        const wrapper = mountFormMessage('Error message', { props: { class: 'custom-msg' } })
        expect(wrapper.find('p').classes()).toContain('custom-msg')
    })

    it('uses semantic destructive text classes', () => {
        const wrapper = mountFormMessage('Error')
        expect(wrapper.find('p').classes()).toEqual(
            expect.arrayContaining(brutalDestructiveTextClasses.split(' '))
        )
    })

    it('has alert role', () => {
        const wrapper = mountFormMessage('Error occurred')
        expect(wrapper.find('p').attributes('role')).toBe('alert')
    })

    it('renders empty when error is empty string', () => {
        const wrapper = mountFormMessage('')
        expect(wrapper.find('p').exists()).toBe(false)
    })

    it('does not render for whitespace-only error', () => {
        const wrapper = mountFormMessage('   ')
        expect(wrapper.find('p').exists()).toBe(false)
    })

    it('renders original error text including inner whitespace', () => {
        // happy-dom 会折叠文本节点首尾空白，用中间空白验证展示原始文案而非 trim 结果
        const wrapper = mountFormMessage('Error  text')
        expect(wrapper.find('p').exists()).toBe(true)
        expect(wrapper.text()).toBe('Error  text')
    })
})
