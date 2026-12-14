import { mount } from '@vue/test-utils'
import { computeAccessibleName } from 'dom-accessibility-api'
import { vi, beforeEach, onTestFinished } from 'vitest'
import { nextTick } from 'vue'
import { prepareNativeFormReset } from '@/lib/native-form-reset'
import NumberInput from './NumberInput.vue'

const hapticsMocks = vi.hoisted(() => {
    const snap = vi.fn()
    const click = vi.fn()
    const beep = vi.fn()
    const useBrutalHaptics = vi.fn((_options?: { sound?: any }) => ({ snap, click, beep }))
    return { snap, click, beep, useBrutalHaptics }
})

vi.mock('@/composables/useBrutalHaptics', () => ({
    useBrutalHaptics: hapticsMocks.useBrutalHaptics,
}))

const reducedMotionMocks = vi.hoisted(() => ({
    useReducedMotion: vi.fn(() => ({ value: false })),
}))

vi.mock('@/composables/useReducedMotion', () => ({
    useReducedMotion: reducedMotionMocks.useReducedMotion,
}))

describe('NumberInput', () => {
    beforeEach(() => {
        hapticsMocks.click.mockClear()
        hapticsMocks.useBrutalHaptics.mockClear()
        hapticsMocks.useBrutalHaptics.mockImplementation(() => ({
            snap: hapticsMocks.snap,
            click: hapticsMocks.click,
            beep: hapticsMocks.beep,
        }))
        reducedMotionMocks.useReducedMotion.mockReturnValue({ value: false })
    })

    it('renders with split layout by default', () => {
        const wrapper = mount(NumberInput)
        const root = wrapper.find('[role="group"]')
        expect(root.exists()).toBe(true)
        expect(root.classes()).toContain('flex')
        expect(root.classes()).toContain('border-3')
        expect(root.classes()).toContain('border-brutal')
        expect(root.classes()).toContain('shadow-brutal')
        expect(root.classes()).toContain('rounded-brutal')
    })

    it('renders with stacked layout', () => {
        const wrapper = mount(NumberInput, {
            props: { layout: 'stacked' },
        })
        const root = wrapper.find('[role="group"]')
        expect(root.exists()).toBe(true)
        expect(root.classes()).toContain('flex')
        const input = wrapper.find('[role="spinbutton"]')
        expect(input.exists()).toBe(true)
    })

    it('applies custom class', () => {
        const wrapper = mount(NumberInput, {
            props: { class: 'custom-class' },
        })
        const root = wrapper.find('[role="group"]')
        expect(root.classes()).toContain('custom-class')
    })

    it('passes placeholder prop to input', () => {
        const wrapper = mount(NumberInput, {
            props: { placeholder: 'Enter number' },
        })
        const input = wrapper.find('input')
        expect(input.attributes('placeholder')).toBe('Enter number')
    })

    it('renders split layout with decrement and increment buttons', () => {
        const wrapper = mount(NumberInput, {
            props: { layout: 'split' },
        })
        const decrement = wrapper.find('[aria-label="减少数值"]')
        const increment = wrapper.find('[aria-label="增加数值"]')
        expect(decrement.exists()).toBe(true)
        expect(increment.exists()).toBe(true)
    })

    it('renders stacked layout with increment and decrement buttons', () => {
        const wrapper = mount(NumberInput, {
            props: { layout: 'stacked' },
        })
        const decrement = wrapper.find('[aria-label="减少数值"]')
        const increment = wrapper.find('[aria-label="增加数值"]')
        expect(decrement.exists()).toBe(true)
        expect(increment.exists()).toBe(true)
        expect(decrement.classes()).toContain('border-t-3')
        expect(decrement.classes()).not.toContain('border-b-3')
    })

    it('applies root variant classes', () => {
        const wrapper = mount(NumberInput)
        const root = wrapper.find('[role="group"]')
        expect(root.classes()).toContain('bg-brutal-bg')
        expect(root.classes()).toContain('overflow-hidden')
        expect(root.classes()).toContain('transition-all')
    })

    it('has input with spinbutton role', () => {
        const wrapper = mount(NumberInput, {
            attachTo: document.body,
        })
        const input = wrapper.find('[role="spinbutton"]')
        expect(input.exists()).toBe(true)
    })

    it('displays initial modelValue', () => {
        const wrapper = mount(NumberInput, {
            props: { modelValue: 42 },
            attachTo: document.body,
        })
        const input = wrapper.find('input')
        expect((input.element as HTMLInputElement).value).toBe('42')
    })

    it('increment button has correct aria-label', () => {
        const wrapper = mount(NumberInput, {
            attachTo: document.body,
        })
        expect(wrapper.find('[aria-label="增加数值"]').exists()).toBe(true)
    })

    it('decrement button has correct aria-label', () => {
        const wrapper = mount(NumberInput, {
            attachTo: document.body,
        })
        expect(wrapper.find('[aria-label="减少数值"]').exists()).toBe(true)
    })

    it('applies default icon size to increment/decrement icons', () => {
        const wrapper = mount(NumberInput, {
            props: { layout: 'split' },
        })
        const icons = wrapper.findAll('[role="group"] svg')
        expect(icons.length).toBeGreaterThan(0)
        for (const icon of icons) {
            expect(icon.classes()).toContain('h-4')
            expect(icon.classes()).toContain('w-4')
        }
    })

    it('links icon size to lg via iconSize prop', () => {
        const wrapper = mount(NumberInput, {
            props: { layout: 'split', iconSize: 'lg' },
        })
        const icons = wrapper.findAll('[role="group"] svg')
        expect(icons.length).toBeGreaterThan(0)
        for (const icon of icons) {
            expect(icon.classes()).toContain('h-5')
            expect(icon.classes()).toContain('w-5')
            expect(icon.classes()).not.toContain('h-4')
        }
    })

    it('does not leak iconSize as an unknown attribute onto the root element', () => {
        const wrapper = mount(NumberInput, {
            props: { layout: 'split', iconSize: 'lg' },
        })
        const root = wrapper.find('[role="group"]')
        expect(root.attributes('iconsize')).toBeUndefined()
        expect(root.attributes('iconSize')).toBeUndefined()
    })
})

describe('NumberInput accessible name attributes', () => {
    it('uses a native label for the spinbutton when no ARIA name is provided', () => {
        const label = document.createElement('label')
        label.htmlFor = 'quantity'
        label.textContent = 'Quantity'
        document.body.append(label)

        const wrapper = mount(NumberInput, {
            props: { id: 'quantity' },
            attachTo: document.body,
        })
        const input = wrapper.find('[role="spinbutton"]').element

        expect(input.id).toBe('quantity')
        expect(computeAccessibleName(input)).toBe('Quantity')

        wrapper.unmount()
        label.remove()
    })

    it('forwards ARIA attributes to the spinbutton and prioritizes aria-labelledby', async () => {
        const labelledby = document.createElement('span')
        labelledby.id = 'quantity-label'
        labelledby.textContent = 'Preferred quantity'
        const updatedLabel = document.createElement('span')
        updatedLabel.id = 'updated-quantity-label'
        updatedLabel.textContent = 'Updated quantity'
        const description = document.createElement('span')
        description.id = 'quantity-help'
        description.textContent = 'Choose a quantity'
        document.body.append(labelledby, updatedLabel, description)

        const wrapper = mount(NumberInput, {
            attrs: {
                'aria-label': 'Fallback quantity',
                'aria-labelledby': 'quantity-label',
                'aria-describedby': 'quantity-help',
                'aria-keyshortcuts': 'Alt+Q',
            },
            attachTo: document.body,
        })
        const input = wrapper.find('[role="spinbutton"]')

        expect(input.attributes('aria-label')).toBeUndefined()
        expect(input.attributes('aria-labelledby')).toBe('quantity-label')
        expect(input.attributes('aria-describedby')).toBe('quantity-help')
        expect(input.attributes('aria-keyshortcuts')).toBe('Alt+Q')
        expect(computeAccessibleName(input.element)).toBe('Preferred quantity')

        await wrapper.setProps({ ariaLabelledby: 'updated-quantity-label' })
        expect(computeAccessibleName(input.element)).toBe('Updated quantity')
        await wrapper.setProps({ ariaLabelledby: undefined })
        expect(input.attributes('aria-labelledby')).toBeUndefined()
        expect(input.attributes('aria-label')).toBe('Fallback quantity')
        expect(computeAccessibleName(input.element)).toBe('Fallback quantity')

        wrapper.unmount()
        labelledby.remove()
        updatedLabel.remove()
        description.remove()
    })
})

describe('NumberInput 草稿与表单提交', () => {
    function mountField(props: InstanceType<typeof NumberInput>['$props']) {
        const form = document.createElement('form')
        document.body.append(form)
        const wrapper = mount(NumberInput, { attachTo: form, props: { name: 'quantity', locale: 'en-US', ...props } })
        onTestFinished(() => {
            wrapper.unmount()
            form.remove()
        })
        const input = wrapper.get<HTMLInputElement>('[role="spinbutton"]')
        const submitted = () => new FormData(form).get('quantity')
        return { form, wrapper, input, submitted }
    }

    it('同轮提交后开始编辑，回传值只更新表单而保留新草稿', async () => {
        const { input, wrapper, submitted } = mountField({ modelValue: 1 })
        input.element.focus()
        await input.setValue('8')
        input.element.blur()
        const accepted = wrapper.setProps({ modelValue: 8 })
        input.element.value = '7'
        await input.trigger('input')
        await accepted
        expect(input.element.value).toBe('7')
        expect(submitted()).toBe('8')
        await input.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('update:modelValue')).toEqual([[8], [7]])
    })

    it('按当前区域解析小数并在格式变化时恢复已提交值', async () => {
        const { input, wrapper, submitted } = mountField({ locale: 'de-DE', stepSnapping: false })
        await input.setValue('1.234,5')
        await input.trigger('blur')
        expect(submitted()).toBe('1234.5')
        await input.setValue('99')
        await wrapper.setProps({ locale: 'en-US' })
        expect(input.element.value).toBe('1,234.5')
        await input.setValue('')
        await input.trigger('blur')
        expect(submitted()).toBe('')
        expect(wrapper.emitted('update:modelValue')).toEqual([[1234.5], [null]])
    })

    it('表单重置使用精确初值，提交重置后立即键入的新草稿', async () => {
        const { form, input, wrapper, submitted } = mountField({
            defaultValue: 0.24, stepSnapping: false, formatOptions: { maximumFractionDigits: 1 },
        })
        const proxy = wrapper.get<HTMLInputElement>('[name="quantity"]').element
        proxy.focus()
        expect(document.activeElement).toBe(input.element)
        await input.setValue('0.8')
        await input.trigger('blur')
        form.addEventListener('reset', event => prepareNativeFormReset(form, () => ({ value: 0.24 }), event))
        form.reset()
        expect(input.element.defaultValue).toBe('0.2')
        expect(proxy.defaultValue).toBe('0.24')
        await input.setValue('0.6')
        await input.trigger('blur')
        expect(submitted()).toBe('0.6')
        expect(wrapper.emitted('update:modelValue')).toEqual([[0.8], [0.6]])
    })

    it('取消重置后保留草稿，重复确认同一数值只提交一次', async () => {
        const { form, input, wrapper, submitted } = mountField({ defaultValue: 1 })
        await input.setValue('5')
        form.addEventListener('reset', event => event.preventDefault())
        expect(form.dispatchEvent(new Event('reset', { bubbles: true, cancelable: true }))).toBe(false)
        await nextTick()
        expect(input.element.value).toBe('5')
        expect(submitted()).toBe('1')
        await input.trigger('keydown', { key: 'Enter' })
        await input.trigger('blur')
        expect(wrapper.emitted('update:modelValue')).toEqual([[5]])
    })

    it('连续步进从刚输入的草稿出发，达到最后一个对齐值后保持边界', async () => {
        const { input, wrapper, submitted } = mountField({ defaultValue: 3, min: 0, max: 11, step: 3, layout: 'stacked' })
        await input.setValue('8')
        await input.trigger('keydown', { key: 'ArrowUp' })
        expect(input.element.value).toBe('9')
        expect(submitted()).toBe('9')
        await input.trigger('keydown', { key: 'ArrowUp' })
        await input.trigger('keydown', { key: 'Home' })
        expect(submitted()).toBe('0')
        await input.trigger('keydown', { key: 'End' })
        await input.trigger('keydown', { key: 'ArrowDown' })
        expect(submitted()).toBe('6')
        expect(wrapper.emitted('update:modelValue')).toEqual([[9], [0], [9], [6]])
    })

    it('单独输入负号后失焦恢复已提交值，清空后从下界步进', async () => {
        const { input, wrapper, submitted } = mountField({ defaultValue: 5, min: -2, stepSnapping: false })
        await input.setValue('-')
        await input.trigger('blur')
        expect(input.element.value).toBe('5')
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        await input.setValue('')
        await input.trigger('blur')
        await input.trigger('keydown', { key: 'ArrowUp' })
        expect(submitted()).toBe('-2')
        expect(wrapper.emitted('update:modelValue')).toEqual([[null], [-2]])
    })

    it('只读状态保留数值，退出受控模式后恢复默认值', async () => {
        const { input, wrapper, submitted } = mountField({ modelValue: 6, defaultValue: 2, readonly: true, min: 0 })
        for (const key of ['ArrowUp', 'Home', 'Enter']) await input.trigger('keydown', { key })
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        expect(submitted()).toBe('6')
        await wrapper.setProps({ modelValue: undefined, readonly: false })
        expect(input.element.value).toBe('2')
        expect(submitted()).toBe('2')
    })
})

describe('NumberInput 步进按钮交互与 Drum Ticker', () => {
    beforeEach(() => {
        hapticsMocks.click.mockClear()
        hapticsMocks.useBrutalHaptics.mockClear()
        hapticsMocks.useBrutalHaptics.mockImplementation(() => ({
            snap: hapticsMocks.snap,
            click: hapticsMocks.click,
            beep: hapticsMocks.beep,
        }))
        reducedMotionMocks.useReducedMotion.mockReturnValue({ value: false })
    })

    it('步进按钮应用平整结构与高反差悬浮反色契约', () => {
        const wrapper = mount(NumberInput)
        for (const btn of wrapper.findAll('button')) {
            expect(btn.classes()).not.toContain('border-b-4')
            expect(btn.classes()).not.toContain('hover:-translate-y-0.5')
            expect(btn.classes()).toContain('hover:bg-brutal-fg')
            expect(btn.classes()).toContain('hover:text-brutal-bg')
        }
    })

    it('sound=true 时点击步进触发 click 音效，sound 选项随 prop 传递', async () => {
        const wrapper = mount(NumberInput, { props: { sound: true } })
        const callArg = hapticsMocks.useBrutalHaptics.mock.calls.at(-1)?.[0]
        expect(typeof callArg?.sound === 'function' ? callArg.sound() : callArg?.sound).toBe(true)
        await wrapper.findAll('button')[0]!.trigger('click')
        expect(hapticsMocks.click).toHaveBeenCalledTimes(1)
        wrapper.unmount()
    })

    it('默认静音：sound 缺省时以 false 传递给门面', () => {
        mount(NumberInput)
        const callArg = hapticsMocks.useBrutalHaptics.mock.calls.at(-1)?.[0]
        expect(typeof callArg?.sound === 'function' ? callArg.sound() : callArg?.sound).toBe(false)
    })

    it('响应式切换 sound prop 时动态更新门面', async () => {
        const wrapper = mount(NumberInput, { props: { sound: false } })
        const callArg = hapticsMocks.useBrutalHaptics.mock.calls.at(-1)?.[0]
        expect(callArg?.sound()).toBe(false)

        await wrapper.setProps({ sound: true })
        expect(callArg?.sound()).toBe(true)
        wrapper.unmount()
    })

    it('modelValue 变化触发 Drum Ticker 翻页动效类并在动画结束后清除', async () => {
        vi.useFakeTimers()
        const wrapper = mount(NumberInput, {
            props: { modelValue: 1 },
            attachTo: document.body,
        })
        await vi.advanceTimersByTimeAsync(0)
        await wrapper.setProps({ modelValue: 2 })
        expect(wrapper.html()).toContain('animate-brutal-drum')

        const input = wrapper.find('input')
        await input.trigger('animationend')
        expect(wrapper.html()).not.toContain('animate-brutal-drum')
        vi.useRealTimers()
        wrapper.unmount()
    })

    it('prefers-reduced-motion 下数值变化不播 Drum Ticker 动画', async () => {
        reducedMotionMocks.useReducedMotion.mockReturnValue({ value: true })
        const wrapper = mount(NumberInput, {
            props: { modelValue: 1 },
            attachTo: document.body,
        })
        await wrapper.setProps({ modelValue: 2 })
        expect(wrapper.html()).not.toContain('animate-brutal-drum')
        wrapper.unmount()
    })

    it('animationend 未触发时由 200ms 兜底定时器清除动效类', async () => {
        vi.useFakeTimers()
        const wrapper = mount(NumberInput, {
            props: { modelValue: 1 },
            attachTo: document.body,
        })
        await vi.advanceTimersByTimeAsync(0)
        await wrapper.setProps({ modelValue: 2 })
        expect(wrapper.html()).toContain('animate-brutal-drum')

        // 不触发 animationend，仅推进时间越过兜底阈值
        await vi.advanceTimersByTimeAsync(200)
        expect(wrapper.html()).not.toContain('animate-brutal-drum')
        vi.useRealTimers()
        wrapper.unmount()
    })
})
