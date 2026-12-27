import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { type Component, h, nextTick, ref } from 'vue'
import { SelectValue } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import Checkbox from '@/components/checkbox/Checkbox.vue'
import NumberInput from '@/components/number-input/NumberInput.vue'
import RadioGroup from '@/components/radio-group/RadioGroup.vue'
import RadioGroupItem from '@/components/radio-group/RadioGroupItem.vue'
import Select from '@/components/select/Select.vue'
import SelectContent from '@/components/select/SelectContent.vue'
import SelectItem from '@/components/select/SelectItem.vue'
import SelectTrigger from '@/components/select/SelectTrigger.vue'
import Slider from '@/components/slider/Slider.vue'
import Switch from '@/components/switch/Switch.vue'
import TagsInput from '@/components/tags-input/TagsInput.vue'
import TagsInputInput from '@/components/tags-input/TagsInputInput.vue'
import Toggle from '@/components/toggle/Toggle.vue'
import ToggleGroup from '@/components/toggle-group/ToggleGroup.vue'
import ToggleGroupItem from '@/components/toggle-group/ToggleGroupItem.vue'

const formId = 'required-fields'
const name = 'choice'
let fixture: ReturnType<typeof mount>

afterEach(() => fixture?.unmount())

function mountFields(fields: () => ReturnType<typeof h>[], external = false) {
    const invalid = vi.fn()
    const input = vi.fn()
    const change = vi.fn()
    const submit = vi.fn((event: Event) => {
        event.preventDefault()
        return Array.from(new FormData(event.target as HTMLFormElement).entries())
    })
    const formProps = { id: formId, onInvalidCapture: invalid, onSubmit: submit, onInput: input, onChange: change }
    fixture = mount({
        render: () => external ? h('div', [h('form', formProps), ...fields()]) : h('form', formProps, fields()),
    })
    const form = document.getElementById(formId) as HTMLFormElement
    return { form, invalid, input, change, submit, value: () => new FormData(form).get(name) }
}

describe('原生必填校验焦点', () => {
    it('原生校验提示定位在当前可见按钮底边，显示完成后释放临时位移', async () => {
        const { form } = mountFields(() => [
            h(Toggle, { name, required: true }, () => '加粗'),
        ])
        const button = form.querySelector('button')!
        const proxy = form.querySelector('input')!
        expect(proxy.getBoundingClientRect().top).toBeGreaterThanOrEqual(form.getBoundingClientRect().top)
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).toBe(button)
        const target = button.getBoundingClientRect()
        const anchor = proxy.getBoundingClientRect()
        expect(anchor.left).toBeCloseTo(target.left)
        expect(anchor.bottom).toBeCloseTo(target.bottom)
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
        expect(proxy.style.translate).toBe('')
    })

    it('连续校验时原生字段先完成聚焦，若焦点已被移动则保留用户选择', async () => {
        const { form } = mountFields(() => [
            h(Toggle, { name, required: true }, () => '同意'),
            h('button', { type: 'button' }, '取消'),
        ])
        const proxy = form.querySelector('input')!
        const control = page.getByRole('button', { name: '同意' })
        const cancel = page.getByRole('button', { name: '取消' }).element() as HTMLButtonElement
        const focused: EventTarget[] = []
        form.addEventListener('focusin', event => { focused.push(event.target!) })

        form.requestSubmit()
        await nextTick()
        expect(focused).toEqual([proxy, control.element()])
        cancel.focus()
        form.requestSubmit()
        cancel.focus()
        await nextTick()
        expect(document.activeElement).toBe(cancel)
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).toBe(control.element())
    })

    it('单选、标签和范围滑块随外部表单归属一起移动', async () => {
        const owner = ref(formId)
        const disabled = ref(false)
        const nextOwner = 'next-owner'
        const fields = () => ({ form: owner.value, disabled: disabled.value, required: true })
        const { form } = mountFields(() => [
            h('form', { id: nextOwner }),
            h(RadioGroup, { ...fields(), name, modelValue: 'ivory', ariaLabel: '纸张' }, () =>
                h(RadioGroupItem, { value: 'ivory', 'aria-label': '象牙白' })),
            h(TagsInput, { ...fields(), name: 'ink', modelValue: ['蓝色'] }, () => h(TagsInputInput)),
            h(Slider, { ...fields(), name: 'tone', modelValue: [25, 75], ariaLabel: '浓度' }),
        ], true)
        const next = document.getElementById(nextOwner) as HTMLFormElement
        const entries = [[name, 'ivory'], ['ink[0]', '蓝色'], ['tone[0]', '25'], ['tone[1]', '75']]
        expect(Array.from(new FormData(form))).toEqual(entries)
        expect(Array.from(new FormData(next))).toEqual([])
        owner.value = nextOwner
        await nextTick()
        expect(Array.from(new FormData(form))).toEqual([])
        expect(Array.from(new FormData(next))).toEqual(entries)
        disabled.value = true
        await nextTick()
        expect(Array.from(new FormData(next))).toEqual([])
        disabled.value = false
        await nextTick()
        expect(Array.from(new FormData(next))).toEqual(entries)
    })

    it('保留单选、标签和滑块的提交值，并只向辅助技术公开可见控件', async () => {
        const tags = ref(['蓝色'])
        const range = ref([20])
        const { form } = mountFields(() => [
            h(RadioGroup, { name, modelValue: 'a', ariaLabel: '选项' }, () =>
                h(RadioGroupItem, { value: 'a', 'aria-label': 'A' })),
            h(TagsInput, { name: 'tags', modelValue: tags.value }, () => h(TagsInputInput)),
            h(Slider, { name: 'range', modelValue: range.value, ariaLabel: '区间' }),
        ])
        const exposed = () => form.querySelectorAll('input[data-hidden]:not([aria-hidden="true"])')
        expect(exposed()).toHaveLength(0)
        tags.value = ['绿色', '蓝色']
        range.value = [30, 80]
        await nextTick()
        expect(exposed()).toHaveLength(0)
        expect(Array.from(new FormData(form))).toEqual([
            [name, 'a'], ['tags[0]', '绿色'], ['tags[1]', '蓝色'], ['range[0]', '30'], ['range[1]', '80'],
        ])
    })

    it.each(['single', 'multiple'] as const)('切换组 %s 校验失败聚焦可用按钮，空格选择后可提交', async type => {
        const { form, submit } = mountFields(() => [
            h(ToggleGroup, { name, type, required: true }, () => [
                h(ToggleGroupItem, { value: 'a', disabled: true }, () => 'A'),
                h(ToggleGroupItem, { value: 'b' }, () => 'B'),
            ]),
        ])
        form.requestSubmit()
        const option = page.getByRole('button', { name: 'B' })
        await nextTick()
        expect(document.activeElement).toBe(option.element())
        await userEvent.keyboard(' ')
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[type === 'single' ? name : `${name}[0]`, 'b']])
        expect(form.querySelector('input[data-hidden]:not([aria-hidden="true"])')).toBeNull()
    })

    it.each([
        { control: Checkbox, role: 'checkbox', model: 'checked', value: 'on' },
        { control: Switch, role: 'switch', model: 'modelValue', value: 'on' },
        { control: Toggle, role: 'button', model: 'modelValue', value: 'true' },
    ] as const)('$role 校验后通过空格更新可见控件，重置后仍能定位', async ({ control, role, model, value }) => {
        const selected = ref(false)
        const update = vi.fn((value: boolean) => { selected.value = value })
        const { form, invalid, input, change, submit, value: submittedValue } = mountFields(() => [
            h(control as Component, { name, required: true, ariaLabel: '同意条款', [model]: selected.value, [`onUpdate:${model}`]: update }),
        ])
        const target = page.getByRole(role, { name: '同意条款' })
        form.requestSubmit()
        expect(invalid).toHaveBeenCalledTimes(1)
        expect(submit).not.toHaveBeenCalled()
        await nextTick()
        expect(document.activeElement).toBe(target.element())
        expect(submittedValue()).toBeNull()
        if (role === 'button') await expect.element(target).toHaveAttribute('aria-invalid', 'true')

        await userEvent.keyboard(' ')
        expect(update).toHaveBeenCalledExactlyOnceWith(true)
        await expect.element(target).toHaveAttribute(role === 'button' ? 'aria-pressed' : 'aria-checked', 'true')
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[name, value]])
        if (role === 'button') expect(target.element().hasAttribute('aria-invalid')).toBe(false)
        if (role !== 'button') {
            expect(input).toHaveBeenCalledTimes(1)
            expect(change).toHaveBeenCalledTimes(1)
        }

        selected.value = false
        await nextTick()
        update.mockClear()
        form.reset()
        expect(submittedValue()).toBeNull()
        expect(form.reportValidity()).toBe(false)
        await nextTick()
        expect(document.activeElement).toBe(target.element())
        expect(update).not.toHaveBeenCalled()
    })

    it('外部表单的数字字段接收草稿并仅提交已确认数值', async () => {
        const model = ref<number | null>(null)
        const update = vi.fn((value: number | null) => { model.value = value })
        const { form, submit, value } = mountFields(() => [
            h(NumberInput, { name, required: true, form: formId, modelValue: model.value, 'onUpdate:modelValue': update }),
        ], true)
        const target = page.getByRole('spinbutton')
        expect(form.checkValidity()).toBe(false)
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).toBe(target.element())

        await userEvent.keyboard('27')
        expect(update).not.toHaveBeenCalled()
        expect(value()).toBe('')
        expect(form.checkValidity()).toBe(false)

        await userEvent.keyboard('{Tab}')
        expect(update).toHaveBeenCalledExactlyOnceWith(27)
        expect(value()).toBe('27')
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[name, '27']])
    })

    it.each([true, false])('标签自定义外壳的必填校验定位到所属编辑框（外部表单 %s）', async external => {
        const { form, submit } = mountFields(() => [
            h(TagsInput, { name, asChild: true, required: true, form: external ? formId : undefined }, () =>
                h('section', [h(TagsInputInput, { 'aria-label': '标签编辑框' })])),
        ], external)
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).toBe(page.getByRole('textbox', { name: '标签编辑框' }).element())
        await userEvent.keyboard('alpha,')
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[`${name}[0]`, 'alpha']])
    })

    it('标签草稿保持无效，分隔符确认后才提交标签', async () => {
        const update = vi.fn()
        const { form, submit, value } = mountFields(() => [
            h(TagsInput, { name, required: true, 'onUpdate:modelValue': update }, () => h(TagsInputInput, { 'aria-label': '标签编辑框' })),
        ])
        const target = page.getByRole('textbox', { name: '标签编辑框' })
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).toBe(target.element())
        await userEvent.keyboard('alpha')
        await expect.element(target).toHaveValue('alpha')
        expect(update).not.toHaveBeenCalled()
        expect(value()).toBe('')
        form.requestSubmit()
        expect(submit).not.toHaveBeenCalled()

        await userEvent.keyboard(',')
        expect(update).toHaveBeenCalledExactlyOnceWith(['alpha'])
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[`${name}[0]`, 'alpha']])
    })

    it('纯展示标签没有可编辑输入框时，代理仍保持空值', async () => {
        const { form, submit, value } = mountFields(() => [h(TagsInput, { name, required: true })])
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).not.toBe(form.querySelector('input'))
        await userEvent.keyboard('alpha')
        expect(value()).toBe('')
        form.requestSubmit()
        expect(submit).not.toHaveBeenCalled()
    })

    it('Select 自定义触发器在校验后可用键盘选择', async () => {
        const update = vi.fn()
        const { form, submit } = mountFields(() => [
            h(Select, { name, required: true, 'onUpdate:modelValue': update }, () => [
                h(SelectTrigger, { ariaLabel: '颜色' }, () => h(SelectValue, { placeholder: '选颜色' })),
                h(SelectContent, {}, () => h(SelectItem, { value: 'yellow' }, () => '黄色')),
            ]),
        ])
        const target = page.getByRole('combobox', { name: '颜色' })
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).toBe(target.element())
        expect(submit).not.toHaveBeenCalled()
        const alert = page.getByRole('alert')
        await expect.element(alert).toHaveTextContent(form.querySelector('select')!.validationMessage)
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(page.getByRole('option', { name: '黄色' })).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(update).toHaveBeenCalledExactlyOnceWith('yellow')
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[name, 'yellow']])
        await expect.element(alert).not.toBeInTheDocument()
    })

    it('Select 内置触发器在真实提交后显示校验文本并在重置时清除', async () => {
        const { form, submit } = mountFields(() => [
            h(Select, { name, required: true, ariaLabel: '颜色', options: [{ value: 'yellow', label: '黄色' }] }),
            h('button', { type: 'submit' }, '提交'),
        ])
        const target = page.getByRole('combobox', { name: '颜色' })
        expect(form.checkValidity()).toBe(false)
        expect(target.element().hasAttribute('aria-invalid')).toBe(false)
        await page.getByRole('button', { name: '提交' }).click()
        await expect.element(target).toHaveFocus()
        await expect.element(target).toHaveAttribute('aria-invalid', 'true')
        await expect.element(page.getByRole('alert')).toHaveTextContent(form.querySelector('select')!.validationMessage)
        expect(form.checkValidity()).toBe(false)
        expect(form.querySelector('select')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(form.getBoundingClientRect().top)
        expect(submit).not.toHaveBeenCalled()
        form.reset()
        await expect.element(page.getByRole('alert')).not.toBeInTheDocument()
        expect(form.checkValidity()).toBe(false)
    })

    it.each(['props', '插槽'] as const)('Select 保持受控值并在匹配选项通过原生校验后清除错误（%s）', async source => {
        const model = ref('a')
        const choices = ref<{ value: string; label: string }[]>([])
        const update = vi.fn((value: string | undefined) => { model.value = value ?? '' })
        const { form, submit } = mountFields(() => {
            const props = { name, required: true, modelValue: model.value, 'onUpdate:modelValue': update }
            return [source === 'props'
                ? h(Select, { ...props, options: choices.value, ariaLabel: '异步选项' })
                : h(Select, props, () => [
                    h(SelectTrigger, { ariaLabel: '异步选项' }),
                    h(SelectContent, {}, () => choices.value.map(option =>
                        h(SelectItem, { key: option.value, value: option.value }, () => option.label))),
                ])]
        })
        const target = page.getByRole('combobox', { name: '异步选项' })
        const alert = page.getByRole('alert')
        form.requestSubmit()
        await expect.element(alert).toHaveTextContent(form.querySelector('select')!.validationMessage)
        if (source === 'props') await expect.element(target).toHaveAttribute('aria-invalid', 'true')
        expect(submit).not.toHaveBeenCalled()

        choices.value = [{ value: 'b', label: 'Bravo' }]
        await expect.poll(() => form.querySelector('select option')?.getAttribute('value')).toBe('b')
        expect(form.checkValidity()).toBe(false)
        expect(form.querySelector('select')!.getBoundingClientRect().top).toBeGreaterThanOrEqual(form.getBoundingClientRect().top)
        await expect.element(alert).toBeInTheDocument()

        choices.value = [{ value: 'a', label: 'Alpha' }]
        await expect.poll(() => form.checkValidity()).toBe(true)
        await expect.element(alert).not.toBeInTheDocument()
        expect(target.element().hasAttribute('aria-invalid')).toBe(false)
        expect(model.value).toBe('a')
        expect(update).not.toHaveBeenCalled()
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[name, 'a']])
    })

    it.each(['false', 'grammar'] as const)('Toggle 的原生错误优先于调用方的 aria-invalid，校验通过后恢复 %s', async callerInvalid => {
        const { form, submit } = mountFields(() => [
            h(Toggle, { name, required: true, 'aria-invalid': callerInvalid, 'aria-busy': 'true' }, () => '同意条款'),
        ])
        const target = page.getByRole('button', { name: '同意条款' })
        await expect.element(target).toHaveAttribute('aria-invalid', callerInvalid)
        await expect.element(target).toHaveAttribute('aria-busy', 'true')
        form.requestSubmit()
        expect(submit).not.toHaveBeenCalled()
        await nextTick()
        expect(document.activeElement).toBe(target.element())
        await expect.element(target).toHaveAttribute('aria-invalid', 'true')

        await userEvent.keyboard(' ')
        await expect.element(target).toHaveAttribute('aria-invalid', callerInvalid)
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[name, 'true']])
    })

    it('尊重被取消的 invalid，下一项仍可以接收焦点', async () => {
        const { form, invalid, submit } = mountFields(() => [
            h(Switch, { name, required: true, ariaLabel: '已取消' }),
            h(NumberInput, { name: 'number', required: true, ariaLabel: '下一个字段' }),
        ])
        form.querySelector('input[required]')!.addEventListener('invalid', event => event.preventDefault())
        form.requestSubmit()
        expect(invalid).toHaveBeenCalledTimes(2)
        expect(submit).not.toHaveBeenCalled()
        await nextTick()
        expect(document.activeElement).toBe(page.getByRole('spinbutton').element())
    })

    it('RadioGroup 透传的必填校验定位到可用选项', async () => {
        const update = vi.fn()
        const { form, submit, value } = mountFields(() => [
            h(RadioGroup, { name, required: true, 'onUpdate:modelValue': update }, () => [
                h(RadioGroupItem, { value: 'a', disabled: true, 'aria-label': 'A' }),
                h(RadioGroupItem, { value: 'b', 'aria-label': 'B' }),
            ]),
        ])
        const target = page.getByRole('radio', { name: 'B' })
        form.requestSubmit()
        await nextTick()
        expect(document.activeElement).toBe(target.element())
        expect(value()).toBe('')
        await userEvent.keyboard(' ')
        expect(update).toHaveBeenCalledExactlyOnceWith('b')
        form.requestSubmit()
        expect(submit).toHaveReturnedWith([[name, 'b']])
    })

    it.each([false, true])('按原生字段顺序仅定位首个失败项，并保留 invalid 事件（首项为原生输入框 %s）', async nativeFirst => {
        const { form, invalid } = mountFields(() => [
            ...(nativeFirst ? [h('input', { 'aria-label': '原生字段', required: true })] : []),
            h(Switch, { name, required: true, ariaLabel: '首个代理字段' }),
            h(NumberInput, { name: 'number', required: true, ariaLabel: '末尾字段' }),
            h('button', { type: 'button' }, '起始焦点'),
        ])
        const start = page.getByRole('button', { name: '起始焦点' }).element() as HTMLElement
        start.focus()
        expect(form.checkValidity()).toBe(false)
        expect(document.activeElement).toBe(start)
        invalid.mockClear()
        form.requestSubmit()
        expect(invalid).toHaveBeenCalledTimes(nativeFirst ? 3 : 2)
        const first = nativeFirst ? page.getByRole('textbox', { name: '原生字段' }) : page.getByRole('switch')
        await nextTick()
        expect(document.activeElement).toBe(first.element())
    })
})
