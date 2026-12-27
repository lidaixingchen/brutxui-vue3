import { afterEach, describe, expect, it, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { floatingContentSideOffsets } from '@/lib/floating-content-variants'
import '../../../dist/styles.css'
import ColorPicker from './ColorPicker.vue'

const SIZES = ['sm', 'default', 'lg'] as const
const SELECTED_COLOR = '#EF476F'
const HOST_STYLE = { margin: '3rem', width: '20rem' }
const POINTER_REST_STYLE = { position: 'fixed', left: '0', top: '0', width: '1rem', height: '1rem' }
const MINIMUM_TARGET_SIZE = 24
const EDGE_INSET = 2
let wrapper: ReturnType<typeof mount> | null = null

async function settleMovement(element: Element) {
    await Promise.allSettled(element.getAnimations({ subtree: true })
        .map(animation => animation.finished))
}

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

describe('ColorPicker trigger movement', () => {
    it('按钮悬停和离开时按固定布局位置展开面板', async () => {
        wrapper = mount({
            render: () => h('div', { style: HOST_STYLE }, [
                h('span', { style: POINTER_REST_STYLE }, '移出'),
                h(ColorPicker, { modelValue: SELECTED_COLOR, showPresets: false, showHistory: false }),
            ]),
        })
        const trigger = page.getByRole('combobox')
        const rest = page.getByText('移出')
        await rest.hover()
        await settleMovement(wrapper.element)
        const original = trigger.element().getBoundingClientRect()
        await trigger.hover()
        await settleMovement(wrapper.element)
        expect(trigger.element().getBoundingClientRect().top).toBeLessThan(original.top)
        await trigger.click()
        const dialog = page.getByRole('dialog')
        await expect.element(dialog).toBeVisible()
        await settleMovement(dialog.element())
        const gap = () => Math.round(dialog.element().getBoundingClientRect().top - original.bottom)
        expect(gap()).toBe(floatingContentSideOffsets.popover)
        await rest.hover()
        await settleMovement(wrapper.element)
        expect(gap()).toBe(floatingContentSideOffsets.popover)
    })

    it.each(SIZES)('%s 在书写方向切换时始终将清除入口放在色值与箭头之间', async size => {
        const direction = ref('rtl')
        const update = vi.fn()
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: HOST_STYLE, dir: direction.value }, [
                h(ColorPicker, {
                    modelValue: SELECTED_COLOR, clearable: true, size,
                    'onUpdate:modelValue': update,
                }),
            ]),
        }))
        const trigger = page.getByRole('combobox')
        const clear = page.getByRole('button', { name: '清除' })
        await expect.element(clear).toBeVisible()
        for (const dir of ['rtl', 'ltr', 'rtl']) {
            direction.value = dir
            await nextTick()
            await settleMovement(wrapper.element)
            const bounds = clear.element().getBoundingClientRect()
            const label = trigger.element().querySelector('.font-mono')!.getBoundingClientRect()
            const chevron = trigger.element().querySelector('.lucide-chevron-down')!.getBoundingClientRect()
            const [left, right] = dir === 'rtl' ? [chevron, label] : [label, chevron]
            expect(bounds.left).toBeGreaterThanOrEqual(left.right)
            expect(bounds.right).toBeLessThanOrEqual(right.left)
        }
        await userEvent.click(clear)
        expect(update).toHaveBeenCalledExactlyOnceWith(null)
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    it.each(SIZES)('uses the %s trigger layout for clear with custom width and reactive padding', async size => {
        const customClass = ref('w-48')
        const direction = ref('ltr')
        const update = vi.fn()
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: HOST_STYLE, dir: direction.value }, [
                h(ColorPicker, {
                    modelValue: SELECTED_COLOR, clearable: true, size, class: customClass.value,
                    'onUpdate:modelValue': update,
                }),
            ]),
        }))
        const trigger = page.getByRole('combobox')
        const originalWidth = trigger.element().getBoundingClientRect().width
        customClass.value = 'relative z-10 w-48 pr-0'
        await nextTick()
        await settleMovement(trigger.element())
        const clear = page.getByRole('button', { name: '清除' })
        const label = trigger.element().querySelector('.font-mono')!
        const chevron = trigger.element().querySelector('.lucide-chevron-down')!
        await expect.element(clear).toBeVisible()
        await expect.poll(() => clear.element().getBoundingClientRect().left)
            .toBeGreaterThanOrEqual(label.getBoundingClientRect().right)
        expect(clear.element().getBoundingClientRect().right).toBeLessThanOrEqual(chevron.getBoundingClientRect().left)
        expect(trigger.element().getBoundingClientRect().width).toBe(originalWidth)
        const clearButton = clear.element()
        const { left, top, width, height } = clearButton.getBoundingClientRect()
        expect(clearButton.contains(document.elementFromPoint(left + width / 2, top + height / 2))).toBe(true)
        await userEvent.click(chevron)
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
        expect(update).not.toHaveBeenCalled()
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        direction.value = 'rtl'
        await nextTick()
        await settleMovement(wrapper.element)
        await expect.poll(() => clearButton.getBoundingClientRect().left)
            .toBeGreaterThanOrEqual(chevron.getBoundingClientRect().right)
        expect(clearButton.getBoundingClientRect().right).toBeLessThanOrEqual(label.getBoundingClientRect().left)
        await userEvent.click(clearButton)
        expect(update).toHaveBeenCalledExactlyOnceWith(null)
    })

    it.each([
        { key: '{Enter}', accept: 'immediately' },
        { key: ' ', accept: 'immediately' },
        { key: ' ', accept: 'later' },
        { key: '{Enter}', accept: 'never' },
    ])('keeps the keyboard tab sequence after clear ($key, accepts $accept)', async ({ key, accept }) => {
        const selected = ref<string | null>(SELECTED_COLOR)
        const changed = vi.fn()
        const update = vi.fn((next: string | null) => {
            if (accept === 'immediately') selected.value = next
        })
        wrapper = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { type: 'button' }, '上一项'),
                h(ColorPicker, {
                    modelValue: selected.value, clearable: true,
                    'onUpdate:modelValue': update,
                    onChange: changed,
                }),
                h('button', { type: 'button' }, '下一项'),
            ]),
        }))
        const trigger = page.getByRole('combobox')
        const clear = page.getByRole('button', { name: '清除' })
        await userEvent.click(page.getByRole('button', { name: '上一项' }))
        await userEvent.tab()
        await expect.element(trigger).toHaveFocus()
        await userEvent.tab()
        await expect.element(clear).toHaveFocus()
        await userEvent.keyboard(key)
        expect(update).toHaveBeenCalledExactlyOnceWith(null)
        expect(changed).toHaveBeenCalledExactlyOnceWith(null)
        if (accept !== 'immediately') {
            await expect.element(clear).toHaveFocus()
            await expect.element(trigger).toHaveTextContent(SELECTED_COLOR.toLowerCase())
        }
        if (accept === 'later') selected.value = null
        if (accept !== 'never') {
            await expect.element(clear).not.toBeInTheDocument()
            await expect.element(trigger).toHaveFocus()
        }
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        await userEvent.tab()
        await expect.element(page.getByRole('button', { name: '下一项' })).toHaveFocus()
    })

    it.each(SIZES)('isolates the %s clear hit target from the label and chevron', async size => {
        const selected = ref<string | null>(SELECTED_COLOR)
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { width: '180px' } }, [
                h(ColorPicker, {
                    modelValue: selected.value, clearable: true, size,
                    'onUpdate:modelValue': (value: string | null) => { selected.value = value },
                }),
            ]),
        }))
        const trigger = page.getByRole('combobox')
        const clear = page.getByRole('button', { name: '清除' })
        await expect.element(clear).toBeVisible()
        await userEvent.hover(clear)
        await settleMovement(wrapper.element)
        const bounds = clear.element().getBoundingClientRect()
        const label = trigger.element().querySelector('.font-mono')!.getBoundingClientRect()
        const chevron = trigger.element().querySelector('.lucide-chevron-down')!.getBoundingClientRect()
        expect(bounds.width).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
        expect(bounds.height).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
        expect(bounds.left).toBeGreaterThanOrEqual(label.right)
        expect(bounds.right).toBeLessThanOrEqual(chevron.left)
        const position = { x: bounds.width - EDGE_INSET, y: EDGE_INSET }
        await userEvent.hover(clear, { position })
        await commands.pressPrimaryPointer()
        try {
            await settleMovement(wrapper.element)
            const hit = document.elementFromPoint(bounds.left + position.x, bounds.top + position.y)
            expect(clear.element().contains(hit)).toBe(true)
        } finally {
            await commands.releasePrimaryPointer()
        }
        expect(selected.value).toBeNull()
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        await userEvent.click(trigger)
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
    })

    it.each(SIZES)('%s 极窄列将完整色值排在操作区下方', async size => {
        const update = vi.fn()
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { width: '7rem' } }, [
                h(ColorPicker, {
                    modelValue: '#9250be88', showAlpha: true, clearable: true, size,
                    'onUpdate:modelValue': update,
                }),
            ]),
        }))
        await document.fonts.ready
        const trigger = page.getByRole('combobox')
        const clear = page.getByRole('button', { name: '清除' })
        await expect.element(clear).toBeVisible()
        const label = trigger.element().querySelector('.font-mono')!
        const value = document.createRange()
        value.selectNodeContents(label)
        expect(value.getClientRects()).toHaveLength(1)
        expect(label.getBoundingClientRect().top).toBeGreaterThan(clear.element().getBoundingClientRect().bottom)
        const bounds = trigger.element().getBoundingClientRect()
        expect(value.getBoundingClientRect().left).toBeGreaterThanOrEqual(bounds.left)
        expect(value.getBoundingClientRect().right).toBeLessThanOrEqual(bounds.right)
        await userEvent.click(clear)
        expect(update).toHaveBeenCalledExactlyOnceWith(null)
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
    })

    it('大号色块随列宽收缩且保留清除按钮的点击面积', async () => {
        const width = ref('11.25rem')
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { ...HOST_STYLE, width: width.value } }, [
                h(ColorPicker, {
                    modelValue: '#9250be88', showAlpha: true, clearable: true, size: 'lg',
                }),
            ]),
        }))
        const trigger = page.getByRole('combobox').element()
        const clear = page.getByRole('button', { name: '清除' })
        await expect.element(clear).toBeVisible()
        const value = document.createRange()
        value.selectNodeContents(trigger.querySelector('.font-mono')!)
        expect(value.getClientRects()).toHaveLength(1)
        width.value = '5rem'
        await nextTick()
        await settleMovement(wrapper.element)
        const swatch = trigger.firstElementChild!
        const chevron = trigger.querySelector('.lucide-chevron-down')!
        await expect.poll(() => clear.element().getBoundingClientRect().right)
            .toBeLessThanOrEqual(chevron.getBoundingClientRect().left)
        expect(clear.element().getBoundingClientRect().left).toBeGreaterThan(swatch.getBoundingClientRect().right)
        expect(swatch.getBoundingClientRect().width).toBeGreaterThan(0)
        expect(swatch.getBoundingClientRect().width).toBe(swatch.getBoundingClientRect().height)
        expect(clear.element().getBoundingClientRect().width).toBeGreaterThanOrEqual(MINIMUM_TARGET_SIZE)
    })

    it('keeps RGBA channels readable beside the clear action in a narrow trigger', async () => {
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { width: '180px' } }, [
                h(ColorPicker, {
                    modelValue: 'rgba(146, 69, 214, 0.55)',
                    format: 'rgb',
                    showAlpha: true,
                    clearable: true,
                }),
            ]),
        }))
        await document.fonts.ready
        const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
        const label = trigger.querySelector('.font-mono')!
        const text = label.firstChild!
        const value = text.textContent!.trim()
        const firstChannel = document.createRange()
        firstChannel.setStart(text, text.textContent!.indexOf('rgba'))
        firstChannel.setEnd(text, text.textContent!.indexOf(',') + 1)
        expect(firstChannel.getClientRects()).toHaveLength(1)
        expect(value).toMatch(/^rgba\(.+, 0\.55\)$/)
        expect(label.scrollWidth).toBe(label.clientWidth)
        const clear = wrapper.element.querySelector<HTMLButtonElement>('button[aria-label="清除"]')!
        expect(clear.getBoundingClientRect().left).toBeGreaterThanOrEqual(label.getBoundingClientRect().right)
    })

    it('在单行和双行布局切换时保持清除按钮与预留位置同步', async () => {
        const narrowWidth = '10rem'
        const width = ref(HOST_STYLE.width)
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { ...HOST_STYLE, width: width.value } }, [
                h(ColorPicker, { modelValue: SELECTED_COLOR, clearable: true }),
            ]),
        }))
        const action = page.getByRole('button', { name: '清除' })
        await expect.element(action).toBeVisible()
        const clear = action.element()
        await document.fonts.ready
        await settleMovement(wrapper.element)

        for (const nextWidth of [narrowWidth, HOST_STYLE.width]) {
            width.value = nextWidth
            await nextTick()
            // ResizeObserver 在绘制前同步位置，下一帧检查用户实际能点到的控件。
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
            const first = clear.getBoundingClientRect()
            const center = document.elementFromPoint(first.left + first.width / 2, first.top + first.height / 2)
            expect(clear.contains(center)).toBe(true)
            await settleMovement(wrapper.element)
            const settled = clear.getBoundingClientRect()
            expect(first.left).toBeCloseTo(settled.left, 0)
            expect(first.top).toBeCloseTo(settled.top, 0)
        }
    })

    it.each(SIZES)('keeps the clear action aligned while hovering the %s trigger', async size => {
        wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: HOST_STYLE }, [
                h('div', { 'data-pointer-rest': '', style: POINTER_REST_STYLE }),
                h(ColorPicker, { modelValue: SELECTED_COLOR, clearable: true, size }),
            ]),
        }))
        const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
        const clear = wrapper.element.querySelector<HTMLButtonElement>('button[aria-label="清除"]')!
        const pointerRest = wrapper.element.querySelector<HTMLElement>('[data-pointer-rest]')!
        await document.fonts.ready
        await userEvent.hover(pointerRest)
        await settleMovement(wrapper.element)
        const initialTrigger = trigger.getBoundingClientRect()
        const initialClear = clear.getBoundingClientRect()

        await userEvent.hover(trigger)
        await settleMovement(wrapper.element)
        const hoveredTrigger = trigger.getBoundingClientRect()
        const hoveredClear = clear.getBoundingClientRect()

        expect(hoveredTrigger.x).toBeCloseTo(initialTrigger.x)
        expect(hoveredTrigger.y).toBeLessThan(initialTrigger.y)
        expect(hoveredClear.x - hoveredTrigger.x).toBeCloseTo(initialClear.x - initialTrigger.x)
        expect(hoveredClear.y - hoveredTrigger.y).toBeCloseTo(initialClear.y - initialTrigger.y)
    })
})
