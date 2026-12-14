import { mount } from '@vue/test-utils'
import { expect, it, onTestFinished, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import { getFormValueEntries, prepareNativeFormReset, useAfterNativeFormReset, useNativeFormReset } from './native-form-reset'

function dispatchReset(form: HTMLFormElement) {
    return form.dispatchEvent(new Event('reset', { bubbles: true, cancelable: true }))
}

it('重置监听器读取当前文本，只有已登记的字段采用表单初值', () => {
    const wrapper = mount({
        render: () => h('form', [
            h('input', { name: 'code', value: 'draft' }),
            h('textarea', { name: 'note', value: 'note' }),
            h('input', { name: 'unchanged', value: 'other' }),
            h('input', { name: 'choice', type: 'checkbox', value: 'one' }),
            h('button', { name: 'action' }),
        ]),
    })
    onTestFinished(() => wrapper.unmount())
    const form = wrapper.element as HTMLFormElement
    const code = wrapper.get<HTMLInputElement>('[name="code"]').element
    const note = wrapper.get<HTMLTextAreaElement>('textarea').element
    const unchanged = wrapper.get<HTMLInputElement>('[name="unchanged"]').element
    const resolve = vi.fn((name: string) => {
        if (name === 'code') return { value: 42 }
        if (name === 'note') return { value: null }
        return undefined
    })
    const previous = unchanged.defaultValue
    form.addEventListener('reset', event => {
        prepareNativeFormReset(form, resolve, event)
        event.preventDefault()
    })
    expect(dispatchReset(form)).toBe(false)
    expect(resolve.mock.calls.flat()).toEqual(['code', 'note', 'unchanged'])
    expect([code.value, code.defaultValue]).toEqual(['draft', '42'])
    expect([note.value, note.defaultValue]).toEqual(['note', ''])
    expect(unchanged.defaultValue).toBe(previous)
})

it('单选框更新默认选项时保留当前选择，多选和缺失的选项维持原样', () => {
    const options = () => [h('option', { value: 'a', selected: true }, '甲'), h('option', { value: 'b' }, '乙')]
    const wrapper = mount({
        render: () => h('form', [
            h('select', { name: 'single' }, options()),
            h('select', { name: 'multiple', multiple: true }, options()),
            h('select', { name: 'removed' }, options()),
            h('select', { name: 'other' }, options()),
        ]),
    })
    onTestFinished(() => wrapper.unmount())
    const form = wrapper.element as HTMLFormElement
    const single = wrapper.get<HTMLSelectElement>('[name="single"]').element
    const other = Array.from(form.querySelectorAll('select')).filter(select => select !== single)
    const defaults = (select: HTMLSelectElement) => Array.from(select.options, item => item.defaultSelected)
    const previous = other.map(defaults)
    prepareNativeFormReset(form, name => {
        if (name === 'other') return undefined
        return { value: name === 'removed' ? 'missing' : 'b' }
    }, new Event('reset'))
    expect(single.value).toBe('a')
    expect(defaults(single)).toEqual([false, true])
    expect(other.map(defaults)).toEqual(previous)
})

function mountSelect(initial: string | undefined) {
    const reset = vi.fn()
    const wrapper = mount({
        setup() {
            const select = ref<HTMLSelectElement>()
            const { bindFormReset } = useNativeFormReset(() => undefined, initial, reset, () => select.value)
            return () => h('form', [
                h('select', { ref: select, name: 'tier', onVnodeMounted: bindFormReset }, [
                    h('option', { value: 'basic' }, '基础'),
                    h('option', { value: 'pro' }, '专业'),
                ]),
            ])
        },
    })
    onTestFinished(() => wrapper.unmount())
    return { form: wrapper.element as HTMLFormElement, select: wrapper.get<HTMLSelectElement>('select').element, reset }
}

it('代理选择框重置时只拦截同步值产生的 change，之后继续派发用户变更', async () => {
    const { form, select, reset } = mountSelect('pro')
    const change = vi.fn()
    form.addEventListener('change', change)
    const notify = () => select.dispatchEvent(new Event('change', { bubbles: true }))
    reset.mockImplementation(notify)
    dispatchReset(form)
    await nextTick()
    expect(reset).toHaveBeenCalledOnce()
    expect(select.options[1]!.defaultSelected).toBe(true)
    expect(change).not.toHaveBeenCalled()
    await nextTick()
    notify()
    expect(change).toHaveBeenCalledOnce()
})

it.each([
    { initial: undefined, disabled: false },
    { initial: '', disabled: true },
    { initial: 'removed', disabled: true },
])('代理选择框初值为 $initial 时，取消重置后清理占位项并保留选择', async ({ initial, disabled }) => {
    const { form, select, reset } = mountSelect(initial)
    select.value = 'pro'
    form.addEventListener('reset', event => event.preventDefault())
    expect(dispatchReset(form)).toBe(false)
    const placeholder = select.options[0]!
    expect(placeholder.value).toBe('')
    expect(placeholder.defaultSelected).toBe(true)
    expect(placeholder.disabled).toBe(disabled)
    expect(select.value).toBe('pro')
    await nextTick()
    await nextTick()
    expect(select.options).toHaveLength(2)
    expect(select.value).toBe('pro')
    expect(reset).not.toHaveBeenCalled()
})

it('同一次重置在派发结束后只同步一次，并尊重后续监听器的取消', async () => {
    const reset = vi.fn()
    const wrapper = mount({
        setup() {
            const { schedule, flush } = useAfterNativeFormReset(reset)
            return () => h('form', {
                onReset(event: Event) {
                    schedule(event)
                    schedule(event)
                    flush()
                },
            })
        },
    })
    onTestFinished(() => wrapper.unmount())
    const form = wrapper.element as HTMLFormElement
    form.addEventListener('reset', event => event.preventDefault(), { once: true })
    expect(dispatchReset(form)).toBe(false)
    await nextTick()
    expect(reset).not.toHaveBeenCalled()
    expect(dispatchReset(form)).toBe(true)
    expect(reset).not.toHaveBeenCalled()
    await nextTick()
    expect(reset).toHaveBeenCalledOnce()
})

it('表单按数组下标与对象键提交，必填空数组保留空值', () => {
    expect(getFormValueEntries('items', [{ label: '甲', id: 0 }, { label: null, id: 2 }])).toEqual([
        ['items[0][label]', '甲'], ['items[0][id]', '0'], ['items[1][label]', ''], ['items[1][id]', '2'],
    ])
    expect(getFormValueEntries('items', [], true)).toEqual([['items', '']])
    expect(getFormValueEntries('items', [])).toEqual([])
    expect(getFormValueEntries('item', null)).toEqual([['item', '']])
})
