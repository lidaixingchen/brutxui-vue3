import { describe, expect, it } from 'vitest'
import { h, nextTick, reactive, type Component } from 'vue'
import { computeAccessibleName } from 'dom-accessibility-api'
import { mount } from '@/test/browser-mount'
import Input from './Input.vue'
import Textarea from '../textarea/Textarea.vue'
import HardcoreInput from '../hardcore-input/HardcoreInput.vue'

const FIELDS: ReadonlyArray<readonly [string, Component]> = [
    ['Input', Input],
    ['Textarea', Textarea],
    ['HardcoreInput', HardcoreInput],
]

const IME_FIELDS: ReadonlyArray<readonly [string, Component]> = [
    ['Input', Input],
    ['HardcoreInput', HardcoreInput],
]

describe.each(IME_FIELDS)('%s 组合输入', (_name, component) => {
    it.each([
        { duplicate: false, reset: false, nextValue: '中A', sequence: '随后直接输入新值' },
        { duplicate: true, reset: false, nextValue: '中A', sequence: '随后重复提交同值再输入新值' },
        { duplicate: false, reset: true, nextValue: '中', sequence: '模型重置后重新输入同值' },
    ])('发布组合结果和下一次编辑（$sequence）', async ({ duplicate, reset, nextValue }) => {
        const observed: string[] = []
        const state = reactive({ value: '' })
        const wrapper = mount({
            render: () => h(component, {
                modelValue: state.value,
                ...(component === HardcoreInput ? { sound: false } : {}),
                'onUpdate:modelValue': (value: string) => {
                    observed.push(value)
                    state.value = value
                },
            }),
        })
        try {
            const field = wrapper.element.querySelector('input')!
            function input(value: string, isComposing = false) {
                field.value = value
                field.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing }))
            }

            field.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
            input('中', true)
            expect(observed).toEqual([])

            field.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '中' }))
            await nextTick()
            expect(observed).toEqual(['中'])

            if (duplicate) input('中')
            if (reset) {
                state.value = ''
                await nextTick()
                expect(field.value).toBe('')
            }
            input(nextValue)
            await nextTick()
            expect(observed).toEqual(['中', nextValue])
            expect(state.value).toBe(field.value)
        } finally {
            wrapper.unmount()
        }
    })
})

describe.each(FIELDS)('%s 原生表单契约', (_name, component) => {
    it('关联可见名称、必填校验和实际提交值，并排除禁用字段', async () => {
        const state = reactive({ value: '', disabled: false })
        const wrapper = mount({
            render: () => h('form', [
                h('label', { for: 'native-field' }, '联系信息'),
                h(component, {
                    id: 'native-field', name: 'contact', required: true,
                    modelValue: state.value, disabled: state.disabled,
                    ...(component === HardcoreInput ? { sound: false } : {}),
                    'onUpdate:modelValue': (value: string | number) => { state.value = String(value) },
                }),
            ]),
        })
        try {
            const form = wrapper.element as HTMLFormElement
            const field = form.querySelector<HTMLInputElement | HTMLTextAreaElement>('#native-field')!
            expect(computeAccessibleName(field)).toBe('联系信息')
            expect(form.checkValidity()).toBe(false)

            field.value = '已填写'
            field.dispatchEvent(new Event('input', { bubbles: true }))
            await nextTick()
            expect(form.checkValidity()).toBe(true)
            expect(new FormData(form).get('contact')).toBe('已填写')

            state.disabled = true
            await nextTick()
            expect(new FormData(form).has('contact')).toBe(false)
            expect(form.checkValidity()).toBe(true)
        } finally {
            wrapper.unmount()
        }
    })
})
