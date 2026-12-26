import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { mount } from '@/test/browser-mount'
import { recordResizeObserverErrors } from '@/test/resize-observer-errors'
import Select from './Select.vue'
import type { SelectOption, SelectProps } from './types'
import '../../../dist/styles.css'

const options = [
    { value: 'disabled', label: '禁用城市', disabled: true },
    { value: 'hangzhou', label: '杭州' },
    { value: 'ningbo', label: '宁波' },
]
let mounted: ReturnType<typeof mount> | undefined

function mountSelect(initialSelection?: string, config: Pick<SelectProps, 'options' | 'position' | 'emptyText' | 'groupField'> = {}) {
    const items = ref<SelectOption[]>(config.options ?? [])
    const selected = ref(initialSelection)
    const open = ref(false)
    mounted = mount(defineComponent({
        setup: () => () => h('div', { style: { width: '14rem', margin: '7rem auto' } }, [
            h(Select, {
                ariaLabel: '城市',
                options: items.value,
                groupField: config.groupField,
                emptyText: config.emptyText,
                position: config.position,
                modelValue: selected.value,
                open: open.value,
                'onUpdate:modelValue': value => { selected.value = value },
                'onUpdate:open': (value: boolean) => { open.value = value },
            }),
            h('button', { type: 'button' }, '其他控件'),
        ]),
    }))
    const trigger = page.getByRole('combobox', { name: '城市', includeHidden: true })
    const other = mounted.element.querySelectorAll<HTMLButtonElement>('button')[1]!
    return { items, selected, open, trigger, other }
}

afterEach(() => {
    mounted?.unmount()
    mounted = undefined
})

describe('Select 异步选项焦点', () => {
    it('加载可用选项时保持打开状态下的浮层锚点', async () => {
        const { items, trigger } = mountSelect()
        const anchor = trigger.element() as HTMLElement
        anchor.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('listbox')).toBeVisible()
        const resizeErrors = recordResizeObserverErrors()
        const before = anchor.getBoundingClientRect()
        items.value = options
        await expect.element(page.getByRole('option', { name: '杭州' })).toHaveFocus()
        const after = anchor.getBoundingClientRect()
        expect(after.left).toBe(before.left)
        expect(after.bottom).toBe(before.bottom)
        await new Promise(requestAnimationFrame)
        expect(resizeErrors).toEqual([])
    })

    it('异步增减选项时按实际滚动范围显示箭头', async () => {
        const { items, trigger } = mountSelect()
        const anchor = trigger.element() as HTMLElement
        anchor.focus()
        await userEvent.keyboard('{Enter}')
        const panel = page.getByRole('listbox')
        await expect.element(panel).toBeVisible()
        const viewport = panel.element().querySelector<HTMLElement>('[data-reka-select-viewport]')!
        const down = () => panel.element().querySelector<HTMLElement>('[data-reka-select-viewport] ~ [aria-hidden="true"]')
        const listLength = 30
        const loaded = Array.from({ length: listLength }, (_, index) => ({
            value: String(index),
            label: `城市 ${index}`,
        }))
        items.value = loaded
        await expect.element(page.getByRole('option', { name: loaded[0]!.label })).toHaveFocus()
        await expect.poll(() => viewport.scrollHeight > viewport.clientHeight).toBe(true)
        await expect.poll(down).not.toBeNull()
        const last = loaded.at(-1)!
        await userEvent.keyboard('{End}')
        await expect.element(page.getByRole('option', { name: last.label, exact: true })).toHaveFocus()
        await expect.poll(down).toBeNull()
        items.value = [...loaded, ...options]
        await expect.poll(down).not.toBeNull()
        await userEvent.keyboard('{Home}')
        await expect.element(page.getByRole('option', { name: loaded[0]!.label })).toHaveFocus()
        items.value = loaded.slice(0, 1)
        await expect.poll(() => viewport.scrollHeight === viewport.clientHeight).toBe(true)
        await expect.poll(down).toBeNull()
    })

    it.each([
        { groupField: undefined, emptyText: undefined, description: '暂无可选项' },
        { groupField: 'region', emptyText: '正在加载城市…', description: '正在加载城市…' },
    ])('空列表用描述传达“$description”，数据到达后撤销描述', async ({ groupField, emptyText, description }) => {
        const { items, selected, trigger } = mountSelect(undefined, { groupField, emptyText })
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const panel = page.getByRole('listbox', { name: '城市' })
        await expect.element(panel).toHaveFocus()
        expect(computeAccessibleDescription(panel.element())).toBe(description)
        expect(panel.element().textContent).toContain(description)
        await expect.element(page.getByRole('option')).not.toBeInTheDocument()
        await userEvent.keyboard('{ArrowDown}{Enter}')
        await expect.element(panel).toHaveFocus()
        expect(selected.value).toBeUndefined()
        items.value = options
        await expect.element(page.getByRole('option', { name: '杭州' })).toHaveFocus()
        expect(panel.element()).not.toHaveAttribute('aria-describedby')
        expect(panel.element().textContent).not.toContain(description)
        items.value = []
        await expect.element(panel).toHaveFocus()
        expect(computeAccessibleDescription(panel.element())).toBe(description)
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
    })

    it.each(['14rem', '55%'])('空列表采用触发器宽度，收起和移焦时定位稳定（%s）', async (width) => {
        const { open, trigger, other } = mountSelect()
        const anchor = trigger.element() as HTMLElement
        const host = mounted!.element as HTMLElement
        host.style.width = width
        const resizeErrors = recordResizeObserverErrors()
        anchor.focus()
        await userEvent.keyboard('{Enter}')
        const panel = page.getByRole('listbox')
        await expect.element(panel).toBeVisible()
        await expect.poll(() => getComputedStyle(panel.element()).width).toBe(getComputedStyle(anchor).width)
        open.value = false
        other.focus()
        await expect.element(panel).not.toBeInTheDocument()
        expect(resizeErrors).toEqual([])
    })

    it.each(['replace', 'disable', 'empty'] as const)('当前焦点选项在异步更新后恢复可用焦点（%s）', async (kind) => {
        const original = options.slice(1)
        const populated = [{ value: 'shanghai', label: '上海' }, { value: 'suzhou', label: '苏州' }]
        const { items, selected, trigger } = mountSelect(undefined, { options: original })
        const anchor = trigger.element() as HTMLElement
        anchor.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: '杭州' })).toHaveFocus()

        if (kind === 'disable') {
            items.value = [{ ...original[0]!, disabled: true }, original[1]!]
            await expect.element(page.getByRole('option', { name: '宁波' })).toHaveFocus()
        } else {
            if (kind === 'empty') {
                items.value = []
                await expect.element(page.getByRole('option')).not.toBeInTheDocument()
            }
            items.value = populated
            await expect.element(page.getByRole('option', { name: '上海' })).toHaveFocus()
        }
        await userEvent.keyboard('{Enter}')
        expect(selected.value).toBe(kind === 'disable' ? 'ningbo' : 'shanghai')
    })

    it('已选项聚焦后清空列表，焦点转移到外部时保持外部焦点', async () => {
        const { items, trigger, other } = mountSelect('ningbo', { options: options.slice(1) })
        const anchor = trigger.element() as HTMLElement
        anchor.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: '宁波' })).toHaveFocus()
        items.value = []
        await expect.element(page.getByRole('option')).not.toBeInTheDocument()
        other.focus()
        items.value = options
        await expect.element(page.getByRole('option', { name: '宁波' })).toBeVisible()
        await expect.element(other).toHaveFocus()
    })

    it('item-aligned 空列表异步加载后定位到触发器附近且可用键盘选择', async () => {
        const { items, selected, trigger } = mountSelect(undefined, { position: 'item-aligned' })
        const anchor = trigger.element() as HTMLElement
        anchor.focus()
        await userEvent.keyboard('{Enter}')
        const listbox = page.getByRole('listbox')
        await expect.element(listbox).toBeVisible()
        items.value = options
        const first = page.getByRole('option', { name: '杭州' })
        await expect.element(first).toHaveFocus()
        await expect.poll(() => {
            const triggerBounds = anchor.getBoundingClientRect()
            const popupBounds = listbox.element().getBoundingClientRect()
            return popupBounds.left < triggerBounds.right && popupBounds.right > triggerBounds.left
                && Math.abs(popupBounds.top - triggerBounds.bottom) <= popupBounds.height + triggerBounds.height
        }).toBe(true)
        await userEvent.keyboard('{ArrowDown}')
        const ningbo = page.getByRole('option', { name: '宁波' })
        await expect.element(ningbo).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(selected.value).toBe('ningbo')

        await expect.element(listbox).not.toBeInTheDocument()
        await expect.element(anchor).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        await expect.element(ningbo).toHaveFocus()
        await expect.poll(() => {
            const triggerBounds = anchor.getBoundingClientRect()
            const optionBounds = ningbo.element().getBoundingClientRect()
            const triggerCenter = triggerBounds.top + triggerBounds.height / 2
            return optionBounds.top <= triggerCenter && triggerCenter <= optionBounds.bottom
        }).toBe(true)
    })

    it.each([
        { initial: undefined, expectedFocus: '杭州' },
        { initial: 'ningbo', expectedFocus: '宁波' },
    ])('加载可用选项后交接焦点至 $expectedFocus', async ({ initial, expectedFocus }) => {
        const { items, selected, trigger } = mountSelect(initial)
        const triggerElement = trigger.element() as HTMLElement
        triggerElement.focus()
        await userEvent.keyboard('{Enter}')
        const panel = page.getByRole('listbox')
        await expect.element(panel).toHaveFocus()

        items.value = options.filter(option => option.disabled)
        await expect.element(page.getByRole('option', { name: '禁用城市' })).toBeVisible()
        await expect.element(panel).toHaveFocus()
        items.value = options
        await expect.element(page.getByRole('option', { name: expectedFocus })).toHaveFocus()
        if (!initial) {
            await userEvent.keyboard('{ArrowDown}')
            await expect.element(page.getByRole('option', { name: '宁波' })).toHaveFocus()
        }
        await userEvent.keyboard('{Enter}')
        expect(selected.value).toBe('ningbo')
        await expect.element(triggerElement).toHaveAttribute('aria-expanded', 'false')
    })

    it.each([true, false])('面板打开状态为 %s，焦点移出后保持在其他控件', async (keepOpen) => {
        const { items, open, trigger, other } = mountSelect()
        const triggerElement = trigger.element() as HTMLElement
        triggerElement.focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('listbox')).toBeVisible()
        if (!keepOpen) {
            open.value = false
            await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
        }
        other.focus()
        await expect.element(other).toHaveFocus()
        items.value = options
        if (keepOpen) await expect.element(page.getByRole('option', { name: '杭州' })).toBeVisible()
        else await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
        await expect.element(other).toHaveFocus()
    })
})
