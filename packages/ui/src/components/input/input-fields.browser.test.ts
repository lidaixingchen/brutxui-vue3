import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, reactive, type Component } from 'vue'
import { Mail } from '@lucide/vue'
import { computeAccessibleName } from 'dom-accessibility-api'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import AuthCard from '../auth-card/AuthCard.vue'
import Input from './Input.vue'
import NumberInput from '../number-input/NumberInput.vue'
import Textarea from '../textarea/Textarea.vue'
import HardcoreInput from '../hardcore-input/HardcoreInput.vue'

const MINIMUM_TARGET_SIZE = 24
const PHONE_WIDTHS = [320, 390]

describe('输入控件的校验提示', () => {
    it.each([
        ['Input', Input],
        ['NumberInput', NumberInput],
        ['Textarea', Textarea],
        ['HardcoreInput', HardcoreInput],
    ] as const)('%s 将描述、方向和原生事件传给编辑区域', async (_, component) => {
        const onInput = vi.fn()
        const onBlur = vi.fn()
        const wrapper = mount({
            render: () => h('div', [
                h('span', { id: 'hint' }, '填写编号'),
                h(component as Component, {
                    dir: 'rtl',
                    'aria-label': '编号',
                    'aria-describedby': 'hint',
                    onInput,
                    onBlur,
                    ...(component === HardcoreInput ? { sound: false } : {}),
                }),
            ]),
        })
        try {
            const field = wrapper.element.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:not([data-hidden]),textarea')!
            expect(field.dir).toBe('rtl')
            expect(computeAccessibleName(field)).toBe('编号')
            expect(field.getAttribute('aria-describedby')).toBe('hint')
            field.focus()
            await userEvent.keyboard('7')
            field.blur()
            expect(onInput).toHaveBeenCalledTimes(1)
            expect(onInput.mock.calls[0]![0].target).toBe(field)
            expect(onBlur).toHaveBeenCalledTimes(1)
            expect(onBlur.mock.calls[0]![0].target).toBe(field)
        } finally {
            wrapper.unmount()
        }
    })

    it('HardcoreInput 的校验图标跟随输入文字的方向，并避开文字区', async () => {
        const value = reactive({ text: 'مرحبا' })
        const wrapper = mount({
            render: () => h(HardcoreInput, {
                dir: 'auto',
                modelValue: value.text,
                sound: false,
                rules: [() => true],
            }),
        })
        try {
            const input = wrapper.element.querySelector('input')!
            input.focus()
            input.blur()
            await nextTick()
            const face = wrapper.element.querySelector('svg')!.parentElement!
            const field = input.getBoundingClientRect()
            const padding = () => Number.parseFloat(getComputedStyle(input).paddingInlineEnd)
            expect(face.getBoundingClientRect().right).toBeLessThanOrEqual(field.left + padding())
            value.text = 'Hello'
            await nextTick()
            expect(face.getBoundingClientRect().left).toBeGreaterThanOrEqual(field.right - padding())
        } finally {
            wrapper.unmount()
        }
    })

    it.each([
        ['Input', Input, {}],
        ['NumberInput', NumberInput, { layout: 'split' }],
        ['NumberInput 堆叠按钮', NumberInput, { layout: 'stacked' }],
        ['Textarea', Textarea, {}],
    ] as const)('%s 保留多条描述，校验错误排在最前且仅关联一次', async (_, component, props) => {
        const state = reactive({ invalid: true, help: 'note format' as string | undefined })
        const wrapper = mount({
            render: () => h('div', [
                h(component as Component, {
                    ...props,
                    variant: state.invalid ? 'error' : 'default',
                    errorMessage: '请输入项目编号',
                    'aria-describedby': state.help,
                }),
                h('span', { id: 'note' }, '可稍后编辑'),
                h('span', { id: 'format' }, '仅填写数字'),
            ]),
        })
        try {
            const alert = wrapper.element.querySelector<HTMLElement>('[role="alert"]')!
            const input = wrapper.element.querySelector('input:not([type="hidden"]),textarea')!
            const ids = () => input.getAttribute('aria-describedby')
            const descriptions = `${alert.id} note format`
            expect(ids()).toBe(descriptions)
            state.help = `note  ${alert.id} format note`
            await nextTick()
            expect(ids()).toBe(descriptions)
            state.help = 'note format'
            state.invalid = false
            await nextTick()
            expect(ids()).toBe(state.help)
            expect(wrapper.element.querySelector('[role="alert"]')).toBeNull()
            state.help = undefined
            await nextTick()
            expect(ids()).toBeNull()
        } finally {
            wrapper.unmount()
        }
    })

    it.each([
        ['Input', Input],
        ['NumberInput', NumberInput],
        ['Textarea', Textarea],
    ] as const)('%s 在窄列中完整展示连续的错误文本', (_, component) => {
        const errorMessage = 'InvalidDraftName_'.repeat(8)
        const wrapper = mount({
            render: () => h('section', { style: { width: `${PHONE_WIDTHS[0]}px` } }, [
                h(component as Component, { variant: 'error', errorMessage }),
            ]),
        })
        try {
            const alert = wrapper.element.querySelector<HTMLElement>('[role="alert"]')!
            const input = wrapper.element.querySelector('input:not([type="hidden"]),textarea')!
            expect(input.getAttribute('aria-describedby')).toBe(alert.id)
            expect(alert.textContent).toBe(errorMessage)
            expect(alert.scrollWidth).toBeLessThanOrEqual(alert.clientWidth)
            expect(wrapper.element.scrollWidth).toBeLessThanOrEqual(wrapper.element.clientWidth)
        } finally {
            wrapper.unmount()
        }
    })
})

describe('Input 浮层尺寸', () => {
    it('可用高度变化时立即适配并保留聚焦投影', async () => {
        const wrapper = mount(Input)
        try {
            const field = wrapper.element.querySelector('input')!
            const box = field.closest<HTMLElement>('.brutal-input-container')!
            const initialHeight = box.offsetHeight
            box.style.maxHeight = `${initialHeight}px`
            expect(box.offsetHeight).toBeGreaterThan(MINIMUM_TARGET_SIZE)
            box.style.maxHeight = `${MINIMUM_TARGET_SIZE}px`
            expect(box.offsetHeight).toBe(MINIMUM_TARGET_SIZE)
            box.style.maxHeight = `${initialHeight}px`
            expect(box.offsetHeight).toBe(initialHeight)
            const shadow = getComputedStyle(box).boxShadow
            field.focus()
            await expect.poll(() => getComputedStyle(box).boxShadow).not.toBe(shadow)
        } finally {
            wrapper.unmount()
        }
    })
})

describe('Input 后缀操作', () => {
    it.each(['ltr', 'rtl'] as const)('%s 搜索框通过后缀按钮统一清除内容', async dir => {
        const onClear = vi.fn()
        const state = reactive({ value: '搜索内容' })
        const wrapper = mount({
            render: () => h(Input, {
                dir,
                type: 'search',
                clearable: true,
                modelValue: state.value,
                'onUpdate:modelValue': (value: string) => { state.value = value },
                onClear,
            }),
        })
        try {
            const field = wrapper.element.querySelector('input')!
            field.focus()
            await nextTick()
            const style = getComputedStyle(field)
            const inset = Number.parseFloat(style.paddingInlineEnd) + Number.parseFloat(style.fontSize) / 2
            const x = dir === 'rtl' ? inset : field.clientWidth - inset
            await userEvent.click(field, { position: { x, y: field.clientHeight / 2 } })
            expect(state.value).toBe('搜索内容')
            await userEvent.click(page.getByRole('button', { name: '清除' }))
            expect(state.value).toBe('')
            expect(onClear).toHaveBeenCalledTimes(1)
            await expect.element(field).toHaveFocus()
        } finally {
            wrapper.unmount()
        }
    })

    it.each(['rtl', 'ltr'] as const)('%s 输入框让前缀和后缀分居两端，字数按已用和上限排列', async dir => {
        const value = 'abc'
        const limit = 24
        const wrapper = mount({
            render: () => h('section', { dir }, [
                h(Input, {
                    modelValue: value, prefixIcon: Mail, clearable: true,
                    maxlength: limit, showWordLimit: true,
                }),
            ]),
        })
        try {
            const field = wrapper.element.querySelector('input')!
            const container = field.closest('.brutal-input-container')!
            field.focus()
            await nextTick()
            const icon = container.querySelector('svg')!.getBoundingClientRect()
            const button = container.querySelector('button')!.getBoundingClientRect()
            const edge = container.getBoundingClientRect()
            expect(dir === 'rtl' ? icon.left > button.right : icon.right < button.left).toBe(true)
            expect(dir === 'rtl' ? button.left - edge.left : edge.right - button.right).toBeGreaterThan(0)
            const count = page.getByText(`${value.length} / ${limit}`, { exact: true })
            expect(getComputedStyle(count.element()).direction).toBe('ltr')
            await userEvent.keyboard('{Tab}')
            await userEvent.keyboard('{Enter}')
            await expect.element(field).toHaveFocus()
        } finally {
            wrapper.unmount()
        }
    })

    it('右向左页面可为整组网址单独设置从左向右的排列', () => {
        const wrapper = mount({
            render: () => h('section', { dir: 'rtl' }, [
                h(Input, { dir: 'ltr', modelValue: 'brutx-ui' }, {
                    prepend: () => 'https://', append: () => '.com',
                }),
            ]),
        })
        try {
            const field = wrapper.element.querySelector('input')!.getBoundingClientRect()
            const protocol = page.getByText('https://', { exact: true }).element()
            const domain = page.getByText('.com', { exact: true }).element()
            expect(protocol.getBoundingClientRect().right).toBeLessThanOrEqual(field.left)
            expect(domain.getBoundingClientRect().left).toBeGreaterThanOrEqual(field.right)
            expect(getComputedStyle(protocol).direction).toBe('ltr')
        } finally {
            wrapper.unmount()
        }
    })

    it.each(PHONE_WIDTHS)('在 %d 像素下，用真实键盘焦点清除输入并继续 Tab', async width => {
        const initialViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(width, initialViewport.height)
        const observed = vi.fn()
        const onClear = vi.fn()
        const state = reactive({ value: '待清除' })
        const wrapper = mount({
            render: () => h('div', [
                h('button', { type: 'button' }, '前一控件'),
                h(Input, {
                    ariaLabel: '待编辑字段',
                    modelValue: state.value,
                    clearable: true,
                    'onUpdate:modelValue': (value: string) => {
                        observed(value)
                        state.value = value
                    },
                    onClear,
                }),
                h('button', { type: 'button' }, '后一控件'),
            ]),
        })
        try {
            const before = page.getByRole('button', { name: '前一控件' })
            const after = page.getByRole('button', { name: '后一控件' })
            const field = page.getByRole('textbox', { name: '待编辑字段' })
            const clear = page.getByRole('button', { name: '清除' })
            await userEvent.click(before)
            await userEvent.tab()
            await expect.element(field).toHaveFocus()
            await userEvent.tab()
            await expect.element(clear).toHaveFocus()
            await userEvent.tab({ shift: true })
            await expect.element(field).toHaveFocus()
            await userEvent.tab({ shift: true })
            await expect.element(before).toHaveFocus()
            await expect.element(clear).not.toBeInTheDocument()
            await userEvent.tab()
            await userEvent.tab()
            await Promise.allSettled(wrapper.element.getAnimations({ subtree: true })
                .filter(animation => animation instanceof CSSTransition)
                .map(animation => animation.finished))
            const bounds = clear.element().getBoundingClientRect()
            expect(bounds.width).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
            expect(bounds.height).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
            expect(field.element().getBoundingClientRect().right).toBeCloseTo(bounds.left)

            await userEvent.keyboard(width === PHONE_WIDTHS[0] ? '{Enter}' : ' ')
            await expect.element(field).toHaveFocus()
            await expect.element(field).toHaveValue('')
            expect(observed).toHaveBeenCalledExactlyOnceWith('')
            expect(onClear).toHaveBeenCalledTimes(1)
            await userEvent.tab()
            await expect.element(after).toHaveFocus()
        } finally {
            wrapper.unmount()
            await page.viewport(initialViewport.width, initialViewport.height)
        }
    })

    it.each(PHONE_WIDTHS)('在 %d 像素下，密码显隐按钮在 Input 与 AuthCard 中有独立热区', async width => {
        const initialViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(width, initialViewport.height)
        const wrapper = mount({
            render: () => h('div', [
                h(Input, { type: 'password', showPassword: true }),
                h(AuthCard),
            ]),
        })
        try {
            const buttons = page.getByRole('button', { name: '显示密码' }).elements()
            const fields = Array.from(wrapper.element.querySelectorAll<HTMLInputElement>('input[type="password"]'))
            expect(buttons).toHaveLength(2)
            for (const [index, button] of buttons.entries()) {
                const bounds = button.getBoundingClientRect()
                expect(bounds.width).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
                expect(bounds.height).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
                expect(fields[index].getBoundingClientRect().right).toBeLessThanOrEqual(bounds.left)
                await userEvent.click(button, { position: { x: bounds.width - 2, y: 2 } })
                expect(fields[index].type).toBe('text')
            }
        } finally {
            wrapper.unmount()
            await page.viewport(initialViewport.width, initialViewport.height)
        }
    })
})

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
