import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import FormWizard from './FormWizard.vue'
import { useFormWizard } from './form-wizard-utils'
import type { FormStep } from './form-wizard-types'

const globalProvide = { provide: { [LOCALE_INJECTION_KEY]: en } }

const testSteps: FormStep[] = [
    { id: 'step1', title: 'Personal Info' },
    { id: 'step2', title: 'Address' },
    { id: 'step3', title: 'Review' },
]

describe('FormWizard', () => {
    it('renders with steps', () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
            },
            global: globalProvide,
        })
        expect(wrapper.find('[role="form"]').exists()).toBe(true)
    })

    it.each([true, false])('focuses the first editable control after changing steps (indicator: %s)', async showIndicator => {
        const wrapper = mount(FormWizard, {
            props: { steps: testSteps.slice(0, 2), showIndicator },
            slots: {
                'step-step1': '<input aria-label="Name">',
                'step-step2': '<input type="hidden"><input disabled><input readonly><input aria-label="Address">',
            },
            global: globalProvide,
            attachTo: document.body,
        })
        const next = wrapper.findAll('button').find(button => button.text() === 'Next')!
        next.element.focus()
        await next.trigger('click')
        expect(document.activeElement).toBe(wrapper.get('input[aria-label="Address"]').element)
        const previous = wrapper.findAll('button').find(button => button.text() === 'Previous')!
        await previous.trigger('click')
        expect(document.activeElement).toBe(wrapper.get('input[aria-label="Name"]').element)
        wrapper.unmount()
    })

    it('focuses the labelled step panel when a step has no editable control', async () => {
        const wrapper = mount(FormWizard, {
            props: { steps: testSteps.slice(0, 2), showIndicator: false },
            slots: { 'step-step2': '<p>Read the instructions</p>' },
            global: globalProvide,
            attachTo: document.body,
        })
        await wrapper.get('button').trigger('click')
        expect(document.activeElement).toBe(wrapper.get('[role="tabpanel"][aria-label="Address"]').element)
        wrapper.unmount()
    })

    it('keeps focus in the current step if confirmed values block navigation', async () => {
        const errors = { name: 'Enter your name' }
        const wrapper = mount(FormWizard, {
            props: { steps: [
                { ...testSteps[0], validator: () => ({ valid: false, errors }) },
                testSteps[1],
            ], showIndicator: false },
            slots: {
                'step-step1': '<input aria-label="Name">',
                'step-step2': '<input aria-label="Address">',
            },
            global: globalProvide,
            attachTo: document.body,
        })
        const input = wrapper.get<HTMLInputElement>('input[aria-label="Name"]').element
        input.focus()
        await wrapper.get('button').trigger('click')
        expect(document.activeElement).toBe(input)
        expect(wrapper.emitted('step-change')).toBeUndefined()
        wrapper.unmount()
    })

    it('renders step indicator', () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
                showIndicator: true,
            },
            global: globalProvide,
        })
        expect(wrapper.find('[role="list"]').exists()).toBe(true)
    })

    it('hides step indicator when showIndicator is false', () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
                showIndicator: false,
            },
            global: globalProvide,
        })
        expect(wrapper.find('[role="list"]').exists()).toBe(false)
    })

    it('shows first step by default', () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
            },
            global: globalProvide,
            slots: {
                'step-step1': '<div class="step-1">Step 1 Content</div>',
            },
        })
        expect(wrapper.find('.step-1').exists()).toBe(true)
    })

    it('shows next and complete buttons', () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
            },
            global: globalProvide,
        })
        expect(wrapper.text()).toContain('Next')
        expect(wrapper.text()).not.toContain('Previous')
    })

    it('emits stepChange when navigating', async () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
            },
            global: globalProvide,
        })
        const nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')
        await nextButton!.trigger('click')
        expect(wrapper.emitted('step-change')).toBeTruthy()
        expect(wrapper.emitted('step-change')![0]).toEqual([1, 0])
    })

    it('shows previous button after navigating', async () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
            },
            global: globalProvide,
        })
        const nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')
        await nextButton!.trigger('click')
        expect(wrapper.text()).toContain('Previous')
    })

    it('emits complete on last step', async () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
                validateOnNext: false,
            },
            global: globalProvide,
        })
        const nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')
        await nextButton!.trigger('click')
        await nextButton!.trigger('click')
        const completeButton = wrapper.findAll('button').find(b => b.text() === 'Complete')
        await completeButton!.trigger('click')
        expect(wrapper.emitted('complete')).toBeTruthy()
    })

    it('shows step count', () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
            },
            global: globalProvide,
        })
        expect(wrapper.text()).toContain('Step 1 of 3')
    })

    it('applies custom class', () => {
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
                class: 'custom-wizard',
            },
            global: globalProvide,
        })
        expect(wrapper.classes()).toContain('custom-wizard')
    })

    it('validates step when validateOnNext is true', async () => {
        const stepsWithValidation: FormStep[] = [
            {
                id: 'step1',
                title: 'Step 1',
                validator: () => ({ valid: false, errors: { name: 'Name is required' } }),
            },
            { id: 'step2', title: 'Step 2' },
        ]

        const wrapper = mount(FormWizard, {
            props: {
                steps: stepsWithValidation,
                validateOnNext: true,
            },
            global: globalProvide,
        })
        const nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')
        await nextButton!.trigger('click')
        expect(wrapper.emitted('validation-error')).toBeTruthy()
        expect(wrapper.text()).toContain('Name is required')
    })

    it('navigates without checking prerequisites in non-linear mode', async () => {
        const validator = vi.fn(() => ({ valid: false, errors: { name: 'Required' } }))
        const wrapper = mount(FormWizard, {
            props: {
                steps: [{ ...testSteps[0], validator }, ...testSteps.slice(1)],
                linear: false,
            },
            global: globalProvide,
        })
        const stepButtons = wrapper.findAll('[role="listitem"] button')
        await stepButtons[2].trigger('click')
        await wrapper.findAll('button').find(button => button.text() === 'Previous')!.trigger('click')
        await wrapper.findAll('button').find(button => button.text() === 'Next')!.trigger('click')
        expect(wrapper.emitted('step-change')).toEqual([[2, 0], [1, 2], [2, 1]])
        expect(validator).not.toHaveBeenCalled()
    })

    it('clears completedSteps of downstream steps when modelValue changes', async () => {
        // 测试流程：
        // 1. 完成步骤 0、1（completedSteps={0,1}）
        // 2. 返回步骤 0，修改 modelValue，应清除 0 及下游 1、2（completedSteps={}）
        // 3. 点击 Next 完成步骤 0（completedSteps={0}，currentStep=1）
        // 4. linear 模式跳到步骤 2 时，因步骤 1 未完成应被 navigation-blocked 阻止
        const wrapper = mount(FormWizard, {
            props: {
                steps: testSteps,
                validateOnNext: false,
                linear: true,
                modelValue: { name: 'Alice' },
            },
            global: globalProvide,
        })

        const nextButton = () => wrapper.findAll('button').find(b => b.text() === 'Next')!
        const prevButton = () => wrapper.findAll('button').find(b => b.text() === 'Previous')!

        // 前进两步：0 → 1 → 2，completedSteps={0,1}
        await nextButton().trigger('click')
        await nextButton().trigger('click')

        // 返回步骤 0
        await prevButton().trigger('click') // 2 → 1
        await prevButton().trigger('click') // 1 → 0

        // 修改 modelValue：应清除 0、1、2 的 completedSteps
        await wrapper.setProps({ modelValue: { name: 'Bob' } })

        // 点击 Next 完成步骤 0，currentStep → 1
        await nextButton().trigger('click')

        // 记录当前 navigation-blocked 与 step-change 事件次数
        const blockedBefore = wrapper.emitted('navigation-blocked')?.length ?? 0
        const stepChangeBefore = wrapper.emitted('step-change')?.length ?? 0

        // linear 跳到步骤 2：应阻塞（步骤 1 不在 completedSteps）
        const stepButtons = wrapper.findAll('[role="listitem"] button')
        await stepButtons[2].trigger('click')

        const blockedAfter = wrapper.emitted('navigation-blocked')?.length ?? 0
        const stepChangeAfter = wrapper.emitted('step-change')?.length ?? 0

        // navigation-blocked 次数增加，step-change 次数不变
        expect(blockedAfter).toBeGreaterThan(blockedBefore)
        expect(stepChangeAfter).toBe(stepChangeBefore)
    })

    describe('currentStep clamping', () => {
        it('does not crash when steps is empty', () => {
            const wrapper = mount(FormWizard, {
                props: { steps: [] },
                global: globalProvide,
            })
            expect(wrapper.find('[role="form"]').exists()).toBe(true)
        })

        it('小数步骤索引的表单内容和步骤计数对应同一项', () => {
            const wrapper = mount(FormWizard, {
                props: { steps: testSteps, initialStep: 1.5 },
                slots: { 'step-step2': 'Address details' },
                global: globalProvide,
            })
            expect(wrapper.get('[data-active-step]').text()).toBe('Address details')
            expect(wrapper.text()).toContain('Step 2 of 3')
        })

        it('clamps negative initialStep to zero', () => {
            const wrapper = mount(FormWizard, {
                props: { steps: testSteps, initialStep: -3 },
                global: globalProvide,
            })
            expect(wrapper.text()).toContain('Step 1 of 3')
        })

        it('clamps out-of-bounds initialStep to last step', () => {
            const wrapper = mount(FormWizard, {
                props: { steps: testSteps, initialStep: 99 },
                global: globalProvide,
            })
            expect(wrapper.text()).toContain('Step 3 of 3')
        })

        it('re-clamps currentStep when steps shrink dynamically', async () => {
            const wrapper = mount(FormWizard, {
                props: { steps: testSteps, initialStep: 2 },
                global: globalProvide,
            })
            expect(wrapper.text()).toContain('Step 3 of 3')

            // 动态收窄为 1 步：currentStep 应被 watch 重新钳制到 0
            await wrapper.setProps({ steps: [testSteps[0]] })
            expect(wrapper.text()).toContain('Step 1 of 1')
        })
    })

    describe('dynamic step identity', () => {
        it('keeps the active step and its errors through insertion and reorder', async () => {
            const errors = { address: 'Address is required' }
            const address = { ...testSteps[1], validator: () => ({ valid: false, errors }) }
            const steps = [testSteps[0], address, testSteps[2]]
            const wrapper = mount(FormWizard, { props: { steps }, global: globalProvide })
            const nextButton = () => wrapper.findAll('button').find(button => button.text() === 'Next')!
            const activePanel = () => wrapper.findAll<HTMLElement>('[role="tabpanel"]')
                .find(panel => panel.element.style.display !== 'none')

            await nextButton().trigger('click')
            await nextButton().trigger('click')
            expect(wrapper.emitted('validation-error')).toEqual([[1, errors]])

            const extra = { id: 'extra', title: 'Extra', optional: true }
            await wrapper.setProps({ steps: [extra, ...steps] })
            expect(activePanel()?.attributes('aria-label')).toBe(address.title)
            expect(wrapper.text()).toContain(errors.address)
            expect(nextButton().attributes('disabled')).toBeDefined()

            await wrapper.setProps({ steps: [address, extra, steps[0], steps[2]] })
            expect(activePanel()?.attributes('aria-label')).toBe(address.title)
            expect(wrapper.emitted('step-change')).toEqual([[1, 0]])

            await wrapper.setProps({ steps: [extra, steps[0], steps[2]] })
            expect(activePanel()?.attributes('aria-label')).toBe(extra.title)
            expect(wrapper.text()).not.toContain(errors.address)
            await wrapper.setProps({ steps: [extra, address, steps[0], steps[2]] })
            await nextButton().trigger('click')
            expect(activePanel()?.attributes('aria-label')).toBe(address.title)
            expect(nextButton().attributes('disabled')).toBeUndefined()
            await nextButton().trigger('click')
            expect(wrapper.emitted('validation-error')).toEqual([[1, errors], [1, errors]])
        })

        it('rechecks required predecessors after a completed step is replaced', async () => {
            const wrapper = mount(FormWizard, { props: { steps: testSteps }, global: globalProvide })
            const nextButton = () => wrapper.findAll('button').find(button => button.text() === 'Next')!
            const replacement = { id: 'replacement', title: 'Replacement' }

            await nextButton().trigger('click')
            await wrapper.setProps({ steps: [replacement, ...testSteps.slice(1)] })
            await nextButton().trigger('click')
            expect(wrapper.emitted('navigation-blocked')).toEqual([[2, 0]])
            expect(wrapper.emitted('step-change')).toEqual([[1, 0]])

            await wrapper.setProps({ steps: [{ ...replacement, optional: true }, ...testSteps.slice(1)] })
            await wrapper.findAll('[role="listitem"] button')[2].trigger('click')
            expect(wrapper.emitted('step-change')).toEqual([[1, 0], [2, 1]])
        })

        it.each(['replace', 'remove'] as const)('clears the affected error when steps %s a validator', async (change) => {
            const firstErrors = { name: 'Name is required' }
            const secondErrors = { address: 'Address is required' }
            const first = { ...testSteps[0], validator: () => ({ valid: false, errors: firstErrors }) }
            const second = { ...testSteps[1], validator: () => ({ valid: false, errors: secondErrors }) }
            const passes = vi.fn(() => ({ valid: true, errors: {} }))
            let wizard!: ReturnType<typeof useFormWizard>
            const Consumer = defineComponent({
                setup() {
                    wizard = useFormWizard()
                    return () => null
                },
            })
            const wrapper = mount(FormWizard, {
                props: { steps: [first, second, testSteps[2]], linear: false },
                global: globalProvide,
                slots: { 'step-step1': () => h(Consumer) },
            })
            wizard.nextStep()
            wizard.goToStep(1)
            wizard.nextStep()
            await wrapper.setProps({ linear: true })

            const nextButton = () => wrapper.findAll('button').find(button => button.text() === 'Next')!
            const revised = { ...second, validator: change === 'replace' ? passes : undefined }
            expect(wizard.currentStep.value).toBe(1)
            expect(nextButton().element.disabled).toBe(true)
            expect(wizard.getStepErrors(1)).toEqual(secondErrors)

            await wrapper.setProps({ steps: [first, revised, testSteps[2]] })
            expect(wizard.currentStep.value).toBe(1)
            expect(wizard.getStepErrors(0)).toEqual(firstErrors)
            expect(wizard.getStepErrors(1)).toBeUndefined()
            expect(wizard.canGoNext.value).toBe(true)
            expect(nextButton().element.disabled).toBe(false)
            expect(passes).not.toHaveBeenCalled()

            // 保持前置步骤的错误，同时分别验证按钮和上下文调用执行当前规则。
            await nextButton().trigger('click')
            wizard.nextStep()
            expect(wrapper.emitted('navigation-blocked')).toEqual([[2, 0], [2, 0]])
            expect(wrapper.emitted('validation-error')).toEqual([[0, firstErrors], [1, secondErrors]])
            expect(passes).toHaveBeenCalledTimes(change === 'replace' ? 2 : 0)
        })

        it('requires completion again only for the step whose validator changed', async () => {
            const valid = () => ({ valid: true, errors: {} })
            const first = { ...testSteps[0], validator: valid }
            const second = { ...testSteps[1], validator: valid }
            const third = { ...testSteps[2], validator: valid }
            const fourth = { id: 'confirm', title: 'Confirm' }
            let wizard!: ReturnType<typeof useFormWizard>
            const Consumer = defineComponent({
                setup() {
                    wizard = useFormWizard()
                    return () => null
                },
            })
            const wrapper = mount(FormWizard, {
                props: { steps: [first, second, third, fourth] },
                global: globalProvide,
                slots: { 'step-step1': () => h(Consumer) },
            })
            wizard.nextStep()
            wizard.nextStep()
            wizard.nextStep()
            expect(wizard.currentStep.value).toBe(3)

            const replacement = vi.fn(valid)
            await wrapper.setProps({ steps: [first, { ...second, validator: replacement }, third, fourth] })
            wizard.goToStep(0)
            wizard.goToStep(3)
            expect(wizard.currentStep.value).toBe(0)
            expect(wrapper.emitted('navigation-blocked')).toEqual([[3, 1]])
            expect(replacement).not.toHaveBeenCalled()

            wizard.goToStep(1)
            wizard.nextStep()
            expect(wizard.currentStep.value).toBe(2)
            wizard.goToStep(3)
            expect(wizard.currentStep.value).toBe(3)
        })
    })

    describe('model update and navigation', () => {
        it('applies the same linear navigation to context writes, methods, and the indicator', async () => {
            const steps = [testSteps[0], { ...testSteps[1], optional: true }, testSteps[2]]
            let wizard!: ReturnType<typeof useFormWizard>
            const Consumer = defineComponent({
                setup() {
                    wizard = useFormWizard()
                    return () => h('span')
                },
            })
            const wrapper = mount(FormWizard, {
                props: { steps },
                global: globalProvide,
                slots: { 'step-step1': () => h(Consumer) },
            })
            const finalIndicator = wrapper.findAll('[data-step-button]')[2]

            wizard.currentStep.value = 2
            wizard.goToStep(2)
            await finalIndicator.trigger('click')
            expect(wizard.currentStep.value).toBe(0)
            expect(wrapper.emitted('navigation-blocked')).toEqual([[2, 0], [2, 0], [2, 0]])
            expect(wrapper.emitted('step-change')).toBeUndefined()

            wizard.nextStep()
            wizard.currentStep.value = 2
            wizard.currentStep.value = 2
            wizard.goToStep(2)
            wizard.nextStep()
            await finalIndicator.trigger('click')
            expect(wizard.currentStep.value).toBe(2)
            expect(wrapper.get('[aria-label="Review"][role="tabpanel"]').isVisible()).toBe(true)
            expect(wrapper.emitted('step-change')).toEqual([[1, 0], [2, 1]])
            expect(wrapper.emitted('complete')).toBeUndefined()
        })

        it('allows skipping an optional prerequisite and validates it on Next and Complete', async () => {
            const errors = { address: 'Address is required' }
            const validator = vi.fn(() => ({ valid: false, errors }))
            const steps = [testSteps[0], { ...testSteps[1], validator, optional: true }, testSteps[2]]
            const wrapper = mount(FormWizard, { props: { steps }, global: globalProvide })
            const navButton = (text: string) => wrapper.findAll('button').find(button => button.text() === text)!

            await navButton('Next').trigger('click')
            expect(validator).not.toHaveBeenCalled()
            await navButton('Next').trigger('click')
            expect(wrapper.emitted('validation-error')).toEqual([[1, errors]])
            expect(wrapper.emitted('step-change')).toEqual([[1, 0]])
            await wrapper.findAll('[data-step-button]')[2].trigger('click')
            expect(validator).toHaveBeenCalledTimes(1)
            expect(wrapper.emitted('navigation-blocked')).toBeUndefined()

            await navButton('Complete').trigger('click')
            expect(wrapper.emitted('complete')).toBeUndefined()
            expect(wrapper.emitted('validation-error')).toEqual([[1, errors], [1, errors]])
            expect(wrapper.emitted('step-change')).toEqual([[1, 0], [2, 1], [1, 2]])
        })

        it.each([true, false])('checks prerequisites against the parent model after a downstream edit (accepted: %s)', async (accept) => {
            const errors = { paymentAllowed: 'Payment unavailable' }
            const validator = vi.fn((values: Record<string, unknown>) => ({ valid: Boolean(values.paymentAllowed), errors }))
            const steps = [{ ...testSteps[0], validator }, ...testSteps.slice(1)]
            let wizard!: ReturnType<typeof useFormWizard>
            const Consumer = defineComponent({
                setup() {
                    wizard = useFormWizard()
                    return () => h('span')
                },
            })
            const modelValue = ref<Record<string, unknown>>({ paymentAllowed: true })
            const Host = defineComponent({
                setup() {
                    return () => h(FormWizard, {
                        steps,
                        modelValue: modelValue.value,
                        'onUpdate:modelValue': (values) => {
                            if (accept) modelValue.value = values
                        },
                    }, { 'step-step1': () => h(Consumer) })
                },
            })
            const host = mount(Host, { global: globalProvide })
            const wrapper = host.getComponent(FormWizard)
            const nextButton = () => host.findAll('button').find(button => button.text() === 'Next')!

            await nextButton().trigger('click')
            wizard.updateValues({ paymentAllowed: false })
            await nextButton().trigger('click')
            await flushPromises()

            expect(validator.mock.calls).toEqual([[{ paymentAllowed: true }], [{ paymentAllowed: !accept }]])
            expect(wizard.currentStep.value).toBe(accept ? 1 : 2)
            expect(wrapper.emitted('step-change')).toEqual(accept ? [[1, 0]] : [[1, 0], [2, 1]])
            expect(wrapper.emitted('navigation-blocked')).toEqual(accept ? [[2, 0]] : undefined)
            expect(wrapper.emitted('validation-error')).toEqual(accept ? [[0, errors]] : undefined)
            expect(wizard.getStepErrors(0)).toEqual(accept ? errors : undefined)

            if (accept) {
                wizard.updateValues({ paymentAllowed: true })
                await nextButton().trigger('click')
                await flushPromises()
                expect(wizard.currentStep.value).toBe(2)
                expect(wizard.getStepErrors(0)).toBeUndefined()
                expect(wrapper.emitted('step-change')).toEqual([[1, 0], [2, 1]])
            }
        })

        it.each(['accept', 'normalize-first', 'reject-first'] as const)('merges consecutive proposals against the committed model (%s)', async (policy) => {
            const Consumer = defineComponent({
                setup() {
                    const { updateValues, complete } = useFormWizard()
                    return () => h('button', {
                        onClick: () => {
                            updateValues({ b: 'B' })
                            updateValues({ c: 'C' })
                            complete()
                        },
                    }, 'Save both')
                },
            })
            const initialValues = { a: 'A' }
            const committedAfterFirst = policy === 'reject-first'
                ? initialValues
                : { ...initialValues, b: policy === 'normalize-first' ? 'Normalized' : 'B' }
            const finalValues = { ...committedAfterFirst, c: 'C' }
            const Host = defineComponent({
                setup() {
                    const modelValue = ref<Record<string, unknown>>(initialValues)
                    return () => h(FormWizard, {
                        steps: testSteps,
                        modelValue: modelValue.value,
                        'onUpdate:modelValue': (values) => {
                            if ('c' in values || policy === 'accept') modelValue.value = values
                            else if (policy === 'normalize-first') modelValue.value = { ...values, b: 'Normalized' }
                        },
                    }, { 'step-step1': () => h(Consumer) })
                },
            })
            const host = mount(Host, { global: globalProvide })
            const wizard = host.getComponent(FormWizard)
            const click = host.findAll('button').find(button => button.text() === 'Save both')!.trigger('click')
            expect(wizard.emitted('update:modelValue')?.[0]).toEqual([{ ...initialValues, b: 'B' }])
            await click
            await flushPromises()

            expect(wizard.emitted('update:modelValue')).toEqual([[{ ...initialValues, b: 'B' }], [finalValues]])
            expect(wizard.emitted('complete')).toEqual([[finalValues]])
        })

        it.each([true, false])('checks completion after a model proposal during a direct forward jump (accepted: %s)', async (accept) => {
            const readBackwardIndex = vi.fn()
            const steps = [
                { ...testSteps[0], validator: (values: Record<string, unknown>) => ({ valid: Boolean(values.name), errors: { name: 'Required' } }) },
                { ...testSteps[1], optional: true },
                testSteps[2],
            ]
            const FirstStep = defineComponent({
                setup() {
                    const { updateValues, goToStep } = useFormWizard()
                    return () => [
                        h('button', { id: 'jump', onClick: () => goToStep(2) }, 'Jump'),
                        h('button', {
                            id: 'clear-and-jump',
                            onClick: () => {
                                updateValues({ name: '' })
                                goToStep(2)
                            },
                        }, 'Clear and jump'),
                    ]
                },
            })
            const OptionalStep = defineComponent({
                setup() {
                    const { currentStep, updateValues, previousStep } = useFormWizard()
                    return () => h('button', {
                        id: 'save-and-back',
                        onClick: () => {
                            updateValues({ optional: 'Saved' })
                            previousStep()
                            readBackwardIndex(currentStep.value)
                        },
                    }, 'Save and back')
                },
            })
            const Host = defineComponent({
                setup() {
                    const modelValue = ref<Record<string, unknown>>({ name: 'A' })
                    return () => h(FormWizard, {
                        steps,
                        modelValue: modelValue.value,
                        'onUpdate:modelValue': (values) => {
                            if (accept || values.name) modelValue.value = values
                        },
                    }, { 'step-step1': () => h(FirstStep), 'step-step2': () => h(OptionalStep) })
                },
            })
            const host = mount(Host, { global: globalProvide })
            const wizard = host.getComponent(FormWizard)
            const navButton = (text: string) => host.findAll('button').find(button => button.text() === text)!
            await navButton('Next').trigger('click')
            await host.get('#save-and-back').trigger('click')
            await flushPromises()
            expect(readBackwardIndex).toHaveBeenCalledExactlyOnceWith(0)

            const jump = host.get('#jump').trigger('click')
            expect(wizard.emitted('step-change')?.at(-1)).toEqual([2, 0])
            await jump
            await navButton('Previous').trigger('click')
            await navButton('Previous').trigger('click')
            await host.get('#clear-and-jump').trigger('click')
            await flushPromises()

            expect(wizard.emitted('navigation-blocked')).toEqual(accept ? [[2, 0]] : undefined)
            expect(wizard.emitted('step-change')?.at(-1)).toEqual(accept ? [0, 1] : [2, 0])
        })

        it.each([
            { accept: true, action: 'nextStep' },
            { accept: false, action: 'nextStep' },
            { accept: true, action: 'complete' },
            { accept: false, action: 'complete' },
        ] as const)('$action validates the actual model value after an update (accepted: $accept)', async ({ accept, action }) => {
            const errors = { name: 'Name is required' }
            const validator = vi.fn((values: Record<string, unknown>) => ({ valid: Boolean(values.name), errors }))
            const steps = [{ ...testSteps[0], validator }, testSteps[1]]
            const confirmedValues = { name: 'Accepted' }
            const Consumer = defineComponent({
                setup() {
                    const wizard = useFormWizard()
                    return () => h('button', {
                        onClick: () => {
                            wizard.updateValues({ name: 'Proposed' })
                            wizard[action]()
                        },
                    }, 'Save')
                },
            })
            const Host = defineComponent({
                setup() {
                    const modelValue = ref<Record<string, unknown>>({})
                    return () => h(FormWizard, {
                        steps,
                        modelValue: modelValue.value,
                        'onUpdate:modelValue': () => {
                            if (accept) modelValue.value = confirmedValues
                        },
                    }, { 'step-step1': () => h(Consumer) })
                },
            })
            const host = mount(Host, { global: globalProvide })
            const wizard = host.getComponent(FormWizard)

            await host.findAll('button').find(button => button.text() === 'Save')!.trigger('click')
            await flushPromises()

            expect(wizard.emitted('update:modelValue')).toEqual([[{ name: 'Proposed' }]])
            expect(validator).toHaveBeenCalledExactlyOnceWith(accept ? confirmedValues : {})
            expect(wizard.emitted('step-change')).toEqual(accept && action === 'nextStep' ? [[1, 0]] : undefined)
            expect(wizard.emitted('complete')).toEqual(accept && action === 'complete' ? [[confirmedValues]] : undefined)
            expect(wizard.emitted('validation-error')).toEqual(accept ? undefined : [[0, errors]])
        })

        it('discards queued advancement when its originating step is replaced', async () => {
            const validator = vi.fn(() => ({ valid: true, errors: {} }))
            const Consumer = defineComponent({
                setup() {
                    const { updateValues, nextStep } = useFormWizard()
                    return () => h('button', {
                        onClick: () => {
                            updateValues({ name: 'Proposed' })
                            nextStep()
                        },
                    }, 'Save and next')
                },
            })
            const Host = defineComponent({
                setup() {
                    const steps = ref(testSteps)
                    return () => h(FormWizard, {
                        steps: steps.value,
                        'onUpdate:modelValue': () => {
                            steps.value = [{ id: 'replacement', title: 'Replacement', validator }, ...testSteps.slice(1)]
                        },
                    }, { 'step-step1': () => h(Consumer) })
                },
            })
            const host = mount(Host, { global: globalProvide })

            await host.findAll('button').find(button => button.text() === 'Save and next')!.trigger('click')
            await flushPromises()

            expect(host.text()).toContain('Step 1 of 3')
            expect(validator).not.toHaveBeenCalled()
            expect(host.getComponent(FormWizard).emitted('step-change')).toBeUndefined()
        })
    })

    describe('complete 全量校验与错误保留', () => {
        it('complete 校验失败时跳转到第一个失败步骤', async () => {
            const steps: FormStep[] = [
                { id: 's1', title: 'S1', validator: () => ({ valid: false, errors: { n: 'Err' } }) },
                { id: 's2', title: 'S2' },
            ]
            const wrapper = mount(FormWizard, {
                props: { steps, validateOnNext: true, linear: false },
                global: globalProvide,
            })

            // 经指示器直接跳到最后一步（linear=false 不检查 completedSteps）
            const stepButtons = wrapper.findAll('[role="listitem"] button')
            await stepButtons[1].trigger('click')
            const completeButton = wrapper.findAll('button').find(b => b.text() === 'Complete')
            await completeButton!.trigger('click')

            // 步骤 0 校验失败 → 不 emit complete，跳回步骤 0
            expect(wrapper.emitted('complete')).toBeFalsy()
            expect(wrapper.emitted('step-change')!.slice(-1)[0]).toEqual([0, 1])
        })

        it('返回再进入校验失败的步骤时错误保留、Next 保持禁用', async () => {
            const steps: FormStep[] = [
                { id: 's1', title: 'S1', validator: () => ({ valid: true, errors: {} }) },
                {
                    id: 's2',
                    title: 'S2',
                    validator: () => ({ valid: false, errors: { n: 'Req' } }),
                },
                { id: 's3', title: 'S3' },
            ]
            const wrapper = mount(FormWizard, {
                props: { steps, validateOnNext: true, linear: true, modelValue: {} },
                global: globalProvide,
            })

            // 前进到步骤 1（index 1）：离开步骤 0 时校验通过
            let nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')!
            await nextButton.trigger('click')
            // 尝试离开步骤 1：校验失败 → 停留，错误记录，Next 禁用
            nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')!
            await nextButton.trigger('click')
            expect(wrapper.text()).toContain('Req')
            expect((nextButton.element as HTMLButtonElement).disabled).toBe(true)

            // 返回步骤 0 再重新进入步骤 1：错误保留（不随进入步骤被清除），Next 仍禁用
            const prevButton = wrapper.findAll('button').find(b => b.text() === 'Previous')!
            await prevButton.trigger('click')
            nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')!
            await nextButton.trigger('click')
            nextButton = wrapper.findAll('button').find(b => b.text() === 'Next')!
            await nextButton.trigger('click')
            expect(wrapper.text()).toContain('Req')
            expect((nextButton.element as HTMLButtonElement).disabled).toBe(true)
        })

        it('updateValues 浅合并而非覆盖既有字段', async () => {
            const Consumer = {
                template: '<button @click="merge">merge</button>',
                setup() {
                    const { updateValues } = useFormWizard()
                    return { merge: () => updateValues({ b: 2 }) }
                },
            }
            const wrapper = mount(FormWizard, {
                props: { steps: testSteps, modelValue: { a: 1 }, validateOnNext: false },
                global: globalProvide,
                slots: {
                    'step-step1': () => h(Consumer),
                },
            })

            await wrapper.findAll('button').find(b => b.text() === 'merge')!.trigger('click')
            const emitted = wrapper.emitted('update:modelValue')!
            expect(emitted[0][0]).toEqual({ a: 1, b: 2 })
        })
    })
})
