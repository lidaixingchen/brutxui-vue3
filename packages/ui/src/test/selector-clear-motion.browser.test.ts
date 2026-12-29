import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../dist/styles.css'
import Select from '../components/select/Select.vue'
import Cascader from '../components/cascader/Cascader.vue'
import TreeSelect from '../components/tree-select/TreeSelect.vue'
import { cascaderTriggerVariants } from '../components/cascader'
import { treeSelectTriggerVariants } from '../components/tree-select'
import { datePickerTriggerVariants } from '../components/date-picker'

const EDGE_VIEWPORT = { width: 480, height: 480 }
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
    label = LONG_LABEL,
}: {
    dir?: string
    size?: typeof FIELD_SIZES[number]
    iconSize?: 'md' | '2xl'
    triggerClass?: string
    label?: string
} = {}) {
    const update = vi.fn()
    const config = { clearable: true, size, 'onUpdate:modelValue': update }
    const options = [{ value: 'root', label }]
    const nodes = [{ id: 'root', label }]
    const render = () => {
        switch (kind) {
            case 'select': return h(Select, { ...config, options, triggerClass, modelValue: 'root' })
            case 'cascader': return h(Cascader, { ...config, class: triggerClass, options, modelValue: ['root'] })
            case 'tree-select': return h(TreeSelect, { ...config, class: triggerClass, nodes, iconSize, modelValue: 'root' })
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
    await expect.poll(() => wrapper!.element.getAnimations({ subtree: true })
        .some(animation => animation.playState === 'running')).toBe(false)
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

    it.each(SELECTORS.flatMap(kind => ['ltr', 'rtl'].map(dir => ({ kind, dir }))))('$kind 在 $dir 布局下保留触发器的百分比宽度', ({ kind, dir }) => {
        const { trigger, clear } = mountSelector(kind, { dir, triggerClass: 'w-1/2' })
        const box = trigger.getBoundingClientRect()
        const button = clear.getBoundingClientRect()
        expect(box.width).toBeCloseTo(wrapper!.element.getBoundingClientRect().width / 2)
        expect(button.left).toBeGreaterThan(box.left)
        expect(button.right).toBeLessThan(box.right)
    })

    it.each(SELECTORS)('%s 仅在主按钮和清除按钮上响应悬停', async kind => {
        const { trigger } = mountSelector(kind, { triggerClass: 'w-32' })
        const host = wrapper!.element as HTMLElement
        await userEvent.hover(document.body, { position: { x: 1, y: 1 } })
        await settleMovement()
        const relativePosition = () => {
            const rect = trigger.getBoundingClientRect()
            const parent = host.getBoundingClientRect()
            return { x: rect.x - parent.x, y: rect.y - parent.y }
        }
        const before = relativePosition()
        const shadow = getComputedStyle(trigger).boxShadow
        await userEvent.hover(host)
        await settleMovement()
        expect(trigger.matches(':hover')).toBe(false)
        expect(relativePosition()).toEqual(before)
        expect(getComputedStyle(trigger).boxShadow).toBe(shadow)
        await userEvent.hover(trigger, { position: { x: trigger.clientWidth / 4, y: trigger.clientHeight / 2 } })
        await settleMovement()
        expect(relativePosition().y).toBeLessThan(before.y)
    })

    describe('指针边界', () => {
        const originalViewport = { width: innerWidth, height: innerHeight }
        beforeAll(() => page.viewport(EDGE_VIEWPORT.width, EDGE_VIEWPORT.height))
        afterAll(() => page.viewport(originalViewport.width, originalViewport.height))

        const edges = ['bottom', 'right', 'aboveClear', 'clearBottom'] as const
        it.each(SELECTORS.flatMap(kind => edges.map(edge => ({ kind, edge }))))('$kind 抬起后点击 $edge 保持原始动作', async ({ kind, edge }) => {
            const { trigger, clear, update } = mountSelector(kind)
            const host = wrapper!.element as HTMLElement
            await userEvent.hover(document.body, { position: { x: 1, y: 1 } })
            await settleMovement()
            const box = trigger.getBoundingClientRect()
            const action = clear.getBoundingClientRect()
            const parent = host.getBoundingClientRect()
            const inset = 1
            const points = {
                bottom: [box.left + box.width / 2, box.bottom - inset],
                right: [box.right - inset, box.top + box.height / 2],
                aboveClear: [action.left + action.width / 2, action.top - inset],
                clearBottom: [action.left + action.width / 2, action.bottom - inset],
            }
            const [x, y] = points[edge]
            const position = { x: x - parent.x, y: y - parent.y }
            const clears = edge === 'clearBottom'
            await userEvent.hover(host, { position: { ...position }, force: true })
            await settleMovement()
            const bounds = host.getBoundingClientRect()
            expect(document.elementFromPoint(bounds.x + position.x, bounds.y + position.y)?.closest('button')).toBe(clears ? clear : trigger)
            await userEvent.click(host, { position, force: true })
            await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe(String(!clears))
            expect(update).toHaveBeenCalledTimes(clears ? 1 : 0)
            await userEvent.keyboard('{Escape}')
        })
    })

    it.each(SELECTORS)('%s 大字窄栏内保留短选项名与清除目标', kind => {
        const previousSize = document.documentElement.style.fontSize
        document.documentElement.style.fontSize = '24px'
        try {
            const { trigger, clear } = mountSelector(kind, { size: 'lg', label: 'Vue' })
            const host = wrapper!.element as HTMLElement
            host.style.width = '144px'
            const text = trigger.querySelector('span')!
            expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
            Object.assign(text.style, { fontFamily: 'monospace', letterSpacing: '0.12em' })
            expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
            expect(clear.getBoundingClientRect().width).toBeGreaterThanOrEqual(MIN_CLEAR_SIZE)
        } finally {
            document.documentElement.style.fontSize = previousSize
        }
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
