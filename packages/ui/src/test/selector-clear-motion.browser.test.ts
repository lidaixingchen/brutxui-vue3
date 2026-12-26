import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../dist/styles.css'
import Select from '../components/select/Select.vue'
import Cascader from '../components/cascader/Cascader.vue'
import TreeSelect from '../components/tree-select/TreeSelect.vue'
import { cascaderTriggerVariants } from '../components/cascader'
import { treeSelectTriggerVariants } from '../components/tree-select'
import { datePickerTriggerVariants } from '../components/date-picker'

const HOST_STYLE = { margin: '3rem', width: '20rem' }
const SELECTORS = ['select', 'cascader', 'tree-select'] as const
const LONG_LABEL = '资料管理与任务安排 · 设计与开发操作指南'
const MIN_CLEAR_SIZE = 24
const FIELD_SIZES = ['sm', 'default', 'lg'] as const
let wrapper: ReturnType<typeof mount> | undefined

function mountSelector(kind: typeof SELECTORS[number], {
    dir = 'ltr',
    size = 'default',
    iconSize,
    triggerClass,
}: {
    dir?: string
    size?: typeof FIELD_SIZES[number]
    iconSize?: 'md' | '2xl'
    triggerClass?: string
} = {}) {
    const update = vi.fn()
    const config = { clearable: true, size, 'onUpdate:modelValue': update }
    const options = [{ value: 'root', label: LONG_LABEL }]
    const nodes = [{ id: 'root', label: LONG_LABEL }]
    const render = () => {
        switch (kind) {
            case 'select': return h(Select, { ...config, options, triggerClass, modelValue: 'root' })
            case 'cascader': return h(Cascader, { ...config, options, modelValue: ['root'] })
            case 'tree-select': return h(TreeSelect, { ...config, nodes, iconSize, modelValue: 'root' })
        }
    }
    wrapper = mount({ render: () => h('div', { dir, style: HOST_STYLE }, [render()]) })
    const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
    const clear = wrapper.element.querySelector<HTMLButtonElement>('button[aria-label="清除"]')!
    expect(clear).not.toBeNull()
    expect(trigger.contains(clear)).toBe(false)
    return { trigger, clear, update }
}

async function settleMovement() {
    await Promise.all(wrapper!.element.getAnimations({ subtree: true }).map(animation => animation.finished))
}

afterEach(() => { wrapper?.unmount(); wrapper = undefined })

it.each([
    { name: 'Cascader', classes: cascaderTriggerVariants() },
    { name: 'TreeSelect', classes: treeSelectTriggerVariants() },
    { name: 'DatePicker', classes: datePickerTriggerVariants() },
])('$name 公开触发器样式单独使用时，内容与图标在同一行', ({ classes }) => {
    wrapper = mount({ render: () => h('div', { style: HOST_STYLE }, [
        h('div', { class: classes }, [h('span', '选择'), h('span', '⌄')]),
    ]) })
    const [label, icon] = [...wrapper.element.querySelectorAll('span')].map(item => item.getBoundingClientRect())
    expect(label.top).toBeCloseTo(icon.top)
    expect(icon.left).toBeGreaterThan(label.right)
})

describe('选择器清除按钮位置', () => {
    describe.each(['ltr', 'rtl'])('%s 清除按钮在长文本与下拉图标之间独立占位', dir => {
        it.each(FIELD_SIZES.flatMap(size => [
            { kind: 'select', size, iconSize: undefined },
            { kind: 'cascader', size, iconSize: undefined },
            { kind: 'tree-select', size, iconSize: 'md' as const },
            { kind: 'tree-select', size, iconSize: '2xl' as const },
        ] as const))('$kind / $size / $iconSize', async ({ kind, size, iconSize }) => {
            const { trigger, clear, update } = mountSelector(kind, { dir, size, iconSize })
            trigger.focus()
            await nextTick()
            const text = trigger.querySelector('span')!.getBoundingClientRect()
            const icon = trigger.querySelector('svg')!.getBoundingClientRect()
            const bounds = clear.getBoundingClientRect()
            const [left, right] = dir === 'ltr' ? [text, icon] : [icon, text]
            expect(bounds.left).toBeGreaterThan(left.right)
            expect(bounds.right).toBeLessThan(right.left)
            expect(Math.min(bounds.width, bounds.height)).toBeGreaterThanOrEqual(MIN_CLEAR_SIZE)
            await userEvent.click(clear)
            expect(update).toHaveBeenCalledTimes(1)
            expect(trigger.getAttribute('aria-expanded')).toBe('false')
        })
    })

    it.each(['ltr', 'rtl'])('Select 在 %s 布局下保留触发器的百分比宽度', dir => {
        const { trigger, clear } = mountSelector('select', { dir, triggerClass: 'w-1/2' })
        const box = trigger.getBoundingClientRect()
        const button = clear.getBoundingClientRect()
        expect(box.width).toBeCloseTo(wrapper!.element.getBoundingClientRect().width / 2)
        expect(button.left).toBeGreaterThan(box.left)
        expect(button.right).toBeLessThan(box.right)
    })

    it.each(SELECTORS)('%s 通过键盘可以到达并执行清除动作', async (kind) => {
        const { trigger, clear, update } = mountSelector(kind)
        trigger.focus()
        await userEvent.keyboard('{Tab}')
        expect(document.activeElement).toBe(clear)
        await userEvent.keyboard('{Enter}')
        expect(document.activeElement).toBe(trigger)
        expect(update).toHaveBeenCalledTimes(1)
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
    })

    it.each(SELECTORS)('%s 指针在触发器与清除动作之间移动时保持相对位置', async (kind) => {
        const { trigger, clear } = mountSelector(kind)
        await userEvent.hover(trigger)
        await settleMovement()
        const beforeTrigger = trigger.getBoundingClientRect()
        const beforeClear = clear.getBoundingClientRect()

        await userEvent.hover(clear)
        await settleMovement()
        const afterTrigger = trigger.getBoundingClientRect()
        const afterClear = clear.getBoundingClientRect()
        expect(afterClear.x - afterTrigger.x).toBeCloseTo(beforeClear.x - beforeTrigger.x)
        expect(afterClear.y - afterTrigger.y).toBeCloseTo(beforeClear.y - beforeTrigger.y)
    })
})
