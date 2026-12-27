import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import SelectTestFixture from '@/test/fixtures/SelectTestFixture.vue'
import Select from './Select.vue'
import SelectContent from './SelectContent.vue'
import SelectItem from './SelectItem.vue'
import SelectTrigger from './SelectTrigger.vue'
import '../../../dist/styles.css'

let mounted: ReturnType<typeof mount> | undefined
const LONG_LIST_LENGTH = 36
const PHONE_LANDSCAPE = { width: 740, height: 360 }
const SHORT_VIEWPORT = { width: 740, height: 320 }
const DEFAULT_VIEWPORT = { width: innerWidth, height: innerHeight }
const originalFontSize = document.documentElement.style.fontSize
const options = Array.from({ length: LONG_LIST_LENGTH }, (_, index) => ({
    label: `选项 ${index + 1}`,
    value: String(index),
}))

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(async () => {
    mounted?.unmount()
    mounted = undefined
    document.documentElement.style.fontSize = originalFontSize
    if (innerWidth !== DEFAULT_VIEWPORT.width || innerHeight !== DEFAULT_VIEWPORT.height) {
        await page.viewport(DEFAULT_VIEWPORT.width, DEFAULT_VIEWPORT.height)
    }
})

function pressKey(key: string) {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
}

describe('Select 连续按键', () => {
    it.each(['popper', 'item-aligned'] as const)('%s 下单独空格确认，连续键入时保留词间空格', async position => {
        const choices = ['Asia', 'Europe', 'North Dakota', 'North Carolina'].map(label => ({ value: label, label }))
        const update = vi.fn()
        mounted = mount(Select, { props: {
            position,
            options: choices,
            modelValue: 'Asia',
            'onUpdate:modelValue': update,
        } })
        const trigger = page.getByRole('combobox')
        await userEvent.click(trigger)
        await expect.element(page.getByRole('option', { name: 'Asia' })).toHaveFocus()
        await userEvent.keyboard('{ArrowDown}')
        const second = page.getByRole('option', { name: 'Europe' })
        await expect.element(second).toHaveFocus()
        pressKey(' ')
        await expect.poll(() => update.mock.calls).toEqual([['Europe']])
        await expect.element(trigger).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: 'Asia' })).toHaveFocus()
        await userEvent.keyboard('North C')
        await expect.element(page.getByRole('option', { name: 'North Carolina' })).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(update.mock.calls).toEqual([['Europe'], ['North Carolina']])
    })

    it('组字、外部取消和快捷键保留当前选项及弹层', async () => {
        const choices = ['Apple', 'Banana', 'Cherry'].map(label => ({ value: label, label }))
        const update = vi.fn()
        mounted = mount(Select, { props: {
            options: choices,
            modelValue: 'Apple',
            'onUpdate:modelValue': update,
        } })
        await userEvent.click(page.getByRole('combobox'))
        await expect.element(page.getByRole('option', { name: 'Apple' })).toHaveFocus()
        await userEvent.keyboard('{ArrowDown}')
        const active = page.getByRole('option', { name: 'Banana' })
        await expect.element(active).toHaveFocus()
        for (const key of ['c', 'ArrowDown', 'Enter', ' ']) {
            for (const init of [{ isComposing: true }, { ctrlKey: true }, { metaKey: true }, { altKey: true }, undefined]) {
                const event = new KeyboardEvent('keydown', { key, ...init, bubbles: true, cancelable: true })
                if (!init) event.preventDefault()
                active.element().dispatchEvent(event)
                await nextTick()
                await expect.element(active).toHaveFocus()
                expect(update).not.toHaveBeenCalled()
                expect(event.defaultPrevented).toBe(!init)
            }
        }
        await userEvent.keyboard('{Enter}')
        expect(update).toHaveBeenCalledExactlyOnceWith('Banana')
    })

    it.each([
        { direction: '上', parked: '挂载后' },
        { direction: '下', parked: '挂载后' },
        { direction: '上', parked: '挂载前' },
    ])('鼠标在$parked停住，向$direction滚动箭头出现时保持选项焦点，移动后才滚动', async ({ direction, parked }) => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        const current = options[Math.floor(options.length / 2)]
        mounted = mount(Select, { props: { options, modelValue: current.value } })
        const trigger = page.getByRole('combobox')
        const point = { clientX: innerWidth / 2, clientY: innerHeight / 2 }
        function move(target: Element, clientX: number) {
            target.dispatchEvent(new PointerEvent('pointermove', {
                bubbles: true, pointerType: 'mouse', clientX, clientY: point.clientY,
            }))
        }
        await expect.element(trigger).toBeVisible()
        if (parked === '挂载后') move(document.body, point.clientX)
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const option = page.getByRole('option', { name: current.label })
        await expect.element(option).toHaveFocus()
        const viewport = option.element().closest('[data-reka-select-viewport]')!
        const arrow = () => direction === '上'
            ? viewport.previousElementSibling
            : viewport.parentElement?.querySelector('[data-reka-select-viewport] ~ [aria-hidden="true"]')
        await expect.poll(() => arrow()?.getAttribute('aria-hidden')).toBe('true')
        const button = arrow()!
        const start = viewport.scrollTop
        move(button, point.clientX)
        expect(option.element()).toHaveFocus()
        await userEvent.hover(button)
        try {
            await expect.poll(() => direction === '上' ? viewport.scrollTop < start : viewport.scrollTop > start).toBe(true)
        } finally {
            await userEvent.unhover(button)
        }
    })

    it.each(['popper', 'item-aligned'] as const)('%s 悬停下箭头时追加选项保持连续滚动', async position => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        const items = ref(options)
        const current = options[Math.floor(options.length / 2)]
        mounted = mount(defineComponent(() => () => h(Select, {
            options: items.value, modelValue: current.value, position,
        })))
        const trigger = page.getByRole('combobox')
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const option = page.getByRole('option', { name: current.label, exact: true })
        await expect.element(option).toHaveFocus()
        const viewport = option.element().closest<HTMLElement>('[data-reka-select-viewport]')!
        const down = () => viewport.parentElement?.querySelector<HTMLElement>('[data-select-scroll="down"]')
        await expect.poll(down).toBeTruthy()
        const arrow = down()!
        const before = viewport.scrollTop
        await userEvent.hover(arrow)
        try {
            await expect.poll(() => viewport.scrollTop).toBeGreaterThan(before)
            items.value = [...options, { label: '宁波', value: 'ningbo' }]
            await expect.element(page.getByRole('option', { name: '宁波' })).toBeInTheDocument()
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const after = viewport.scrollTop
            await expect.poll(() => viewport.scrollTop).toBeGreaterThan(after)
            expect(down()).toBe(arrow)
        } finally {
            await userEvent.unhover(arrow)
        }
    })

    it('Home 后静止鼠标下方换行，按 Enter 提交键盘选中的值', async () => {
        const update = vi.fn()
        const [first, disabled, current] = options
        mounted = mount(Select, {
            props: {
                options: [first, { ...disabled, disabled: true }, current],
                modelValue: current.value,
                'onUpdate:modelValue': update,
            },
        })
        const trigger = page.getByRole('combobox')
        await expect.element(trigger).toBeVisible()
        const move = () => new PointerEvent('pointermove', {
            bubbles: true, cancelable: true, pointerType: 'mouse', clientX: innerWidth / 2, clientY: innerHeight / 2,
        })
        document.body.dispatchEvent(move())
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: current.label })).toHaveFocus()
        await userEvent.keyboard('{Home}')
        const target = page.getByRole('option', { name: first.label })
        await expect.element(target).toHaveFocus()
        page.getByRole('option', { name: disabled.label }).element().dispatchEvent(move())
        await nextTick()
        expect(target.element()).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(update).toHaveBeenCalledExactlyOnceWith(first.value)
        await expect.element(trigger).toHaveFocus()
    })

    it('滚动使当前选项离开静止光标时，按键仍作用于该选项', async () => {
        const update = vi.fn()
        const current = options[Math.floor(options.length / 2)]
        mounted = mount(Select, {
            props: { options, modelValue: current.value, 'onUpdate:modelValue': update },
        })
        const trigger = page.getByRole('combobox')
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const selected = page.getByRole('option', { name: current.label })
        await expect.element(selected).toHaveFocus()
        await userEvent.hover(selected)
        const row = selected.element()
        const viewport = row.closest('[data-reka-select-viewport]')!
        expect(row.matches(':hover')).toBe(true)
        viewport.scrollTop += row.getBoundingClientRect().height
        await expect.poll(() => row.matches(':hover')).toBe(false)
        expect(row).toHaveFocus()
        await userEvent.keyboard('{ArrowDown}{Enter}')
        expect(update).toHaveBeenCalledExactlyOnceWith(options[options.indexOf(current) + 1].value)
    })

    it.each(['popper', 'item-aligned'] as const)('%s 列表定位到末项后从可见行继续，保留当前选中值', async position => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        const update = vi.fn()
        mounted = mount(Select, {
            props: { position, options, modelValue: options[0].value, 'onUpdate:modelValue': update },
        })
        page.getByRole('combobox').element().focus()
        await userEvent.keyboard('{Enter}')
        const first = page.getByRole('option', { name: options[0].label, exact: true })
        const last = page.getByRole('option', { name: options.at(-1)!.label, exact: true })
        await expect.element(first).toHaveFocus()
        const viewport = first.element().closest<HTMLElement>('[data-reka-select-viewport]')!
        await expect.poll(() => viewport.parentElement?.querySelector('[data-select-scroll="down"]')).toBeTruthy()
        last.element().scrollIntoView({ block: 'center' })
        await expect.element(page.getByRole('listbox')).toHaveFocus()
        await expect.poll(() => viewport.getBoundingClientRect().bottom - last.element().getBoundingClientRect().bottom)
            .toBeGreaterThanOrEqual(0)
        await expect.element(first).toHaveAttribute('aria-selected', 'true')
        expect(update).not.toHaveBeenCalled()

        await userEvent.keyboard('{ArrowUp}')
        await expect.element(last).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(update).toHaveBeenCalledExactlyOnceWith(options.at(-1)!.value)
    })

    it('到达滚动边界、取消滚动或缩放页面时保留选项焦点', async () => {
        mounted = mount(Select, { props: { options, modelValue: options[0].value } })
        const trigger = page.getByRole('combobox')
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const first = page.getByRole('option', { name: options[0].label, exact: true })
        await expect.element(first).toHaveFocus()
        const row = first.element()
        const viewport = row.closest('[data-reka-select-viewport]')!
        const distance = viewport.clientHeight
        const canceled = new WheelEvent('wheel', { deltaY: distance, bubbles: true, cancelable: true })
        canceled.preventDefault()
        for (const wheel of [
            new WheelEvent('wheel', { deltaY: -distance, bubbles: true }),
            canceled,
            new WheelEvent('wheel', { deltaY: distance, bubbles: true, ctrlKey: true }),
        ]) {
            row.dispatchEvent(wheel)
            viewport.dispatchEvent(new Event('scroll'))
            expect(row).toHaveFocus()
        }
    })

    it.each(['ArrowDown', 'ArrowUp'])('滚轮浏览长列表后按 %s 从可见行继续选择', async key => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        const update = vi.fn()
        mounted = mount(Select, {
            props: { options, modelValue: options[0].value, 'onUpdate:modelValue': update },
        })
        const trigger = page.getByRole('combobox')
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const first = page.getByRole('option', { name: options[0].label, exact: true })
        await expect.element(first).toHaveFocus()
        const viewport = first.element().closest<HTMLElement>('[data-reka-select-viewport]')!
        const distance = viewport.clientHeight
        const wheel = new WheelEvent('wheel', { deltaY: distance, bubbles: true, cancelable: true })
        expect(first.element().dispatchEvent(wheel)).toBe(true)
        viewport.scrollTop = distance
        await expect.element(page.getByRole('listbox')).toHaveFocus()
        await expect.poll(() => viewport.previousElementSibling?.getAttribute('aria-hidden')).toBe('true')
        expect(viewport.scrollTop).toBe(distance)
        const bounds = viewport.getBoundingClientRect()
        const visible = Array.from(viewport.querySelectorAll<HTMLElement>('[role="option"]')).filter(item => {
            const rect = item.getBoundingClientRect()
            return rect.top >= bounds.top && rect.bottom <= bounds.bottom
        })
        const target = key === 'ArrowDown' ? visible[0] : visible.at(-1)!
        pressKey(key)
        expect(target).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(update).toHaveBeenCalledExactlyOnceWith(options.find(item => item.label === target.textContent?.trim())!.value)
        await expect.element(trigger).toHaveFocus()
    })

    it('异步加载后滚动箭头为首个可用选项留出完整空间', async () => {
        await page.viewport(PHONE_LANDSCAPE.width, PHONE_LANDSCAPE.height)
        document.documentElement.style.fontSize = '24px'
        const loaded = ref(false)
        const items = [{ ...options[0], disabled: true }, ...options.slice(1, 3)]
        mounted = mount(defineComponent(() => () => h('div', {
            style: { position: 'fixed', inset: 0, display: 'grid', placeItems: 'center' },
        }, [h(Select, { options: loaded.value ? items : [] })])))
        const trigger = page.getByRole('combobox')
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('listbox')).toBeVisible()
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        loaded.value = true
        const current = page.getByRole('option', { name: items[1].label, exact: true })
        await expect.element(current).toHaveFocus()
        const row = current.element()
        const viewport = row.closest('[data-reka-select-viewport]')!
        await expect.poll(() => {
            const bounds = viewport.getBoundingClientRect()
            const item = row.getBoundingClientRect()
            return viewport.previousElementSibling?.getAttribute('aria-hidden') === 'true'
                && item.top >= bounds.top && item.bottom <= bounds.bottom
        }).toBe(true)
    })

    it.each(['disabled', 'description'] as const)('只有只读内容时浏览完整列表并保留原值（%s）', async kind => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        const disabled = kind === 'disabled'
        const update = vi.fn()
        mounted = mount(Select, {
            props: {
                options: disabled ? options.map(item => ({ ...item, disabled: true })) : [],
                emptyText: options.map(item => item.label).join('，').repeat(options.length),
                modelValue: disabled ? options[0].value : undefined,
                'onUpdate:modelValue': update,
            },
        })
        const trigger = page.getByRole('combobox', { includeHidden: true })
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const panel = page.getByRole('listbox')
        await expect.element(panel).toHaveFocus()
        const viewport = panel.element().querySelector<HTMLElement>('[data-reka-select-viewport]')!
        await expect.poll(() => viewport.scrollHeight > viewport.clientHeight).toBe(true)
        await userEvent.keyboard('{ArrowDown}')
        await expect.poll(() => viewport.scrollTop).toBeGreaterThan(0)
        const previous = viewport.scrollTop
        await userEvent.keyboard('{PageDown}')
        expect(viewport.scrollTop).toBeGreaterThan(previous)
        await userEvent.keyboard('{End}')
        expect(viewport.scrollTop + viewport.clientHeight).toBeGreaterThanOrEqual(viewport.scrollHeight)
        expect(panel.element().querySelector('[data-select-scroll]')).toBeNull()
        expect(getComputedStyle(viewport).scrollbarWidth).toBe('auto')
        await userEvent.keyboard('{ArrowUp}{PageUp}')
        expect(viewport.scrollTop + viewport.clientHeight).toBeLessThan(viewport.scrollHeight)
        await userEvent.keyboard('{Home}{Enter}')
        expect(viewport.scrollTop).toBe(0)
        expect(panel.element()).toHaveFocus()
        expect(update).not.toHaveBeenCalled()
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
    })

    it('翻页浏览后按回车保留原值，方向键从可见区域继续选择', async () => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        const update = vi.fn()
        mounted = mount(Select, { props: { options, 'onUpdate:modelValue': update } })
        const trigger = page.getByRole('combobox', { includeHidden: true })
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const panel = page.getByRole('listbox')
        await expect.element(page.getByRole('option', { name: options[0].label, exact: true })).toHaveFocus()
        const viewport = panel.element().querySelector<HTMLElement>('[data-reka-select-viewport]')!
        await userEvent.keyboard('{PageDown}{Enter}')
        await expect.element(panel).toHaveFocus()
        expect(update).not.toHaveBeenCalled()
        expect(viewport.scrollTop).toBeGreaterThan(0)
        await expect.poll(() => viewport.previousElementSibling?.getAttribute('aria-hidden')).toBe('true')
        const bounds = viewport.getBoundingClientRect()
        const next = Array.from(viewport.querySelectorAll<HTMLElement>('[role="option"]')).find(el => {
            const box = el.getBoundingClientRect()
            return box.top >= bounds.top && box.bottom <= bounds.bottom
        })!
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(next).toHaveFocus()
        await userEvent.keyboard('{Enter}')
        expect(update).toHaveBeenCalledExactlyOnceWith(options.find(item => item.label === next.textContent?.trim())!.value)
        await expect.element(trigger).toHaveFocus()
    })

    it('横屏放大字号时在两个滚动箭头之间仍能读完当前选项', async () => {
        await page.viewport(SHORT_VIEWPORT.width, SHORT_VIEWPORT.height)
        document.documentElement.style.fontSize = '24px'
        const current = options[Math.floor(options.length / 2)]
        mounted = mount(defineComponent(() => () => h('div', {
            style: { position: 'fixed', inset: 0, display: 'grid', placeItems: 'center' },
        }, [h(Select, { options, modelValue: current.value })])))
        const trigger = page.getByRole('combobox')
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const selected = page.getByRole('option', { name: current.label })
        await expect.element(selected).toHaveFocus()
        const row = selected.element()
        const viewport = row.closest('[data-reka-select-viewport]')!
        await expect.poll(() => {
            const bounds = viewport.getBoundingClientRect()
            const item = row.getBoundingClientRect()
            return item.top >= bounds.top && item.bottom <= bounds.bottom
        }).toBe(true)
    })

    it.each(['popper', 'item-aligned'] as const)('%s 跳到长列表末项后滚动箭头仍为焦点行留出完整空间', async position => {
        mounted = mount(Select, { props: { position, options, modelValue: options[0].value } })
        const trigger = page.getByRole('combobox', { includeHidden: true })
        trigger.element().focus()
        await userEvent.keyboard('{Enter}')
        const first = page.getByRole('option', { name: options[0].label, exact: true })
        const last = page.getByRole('option', { name: options.at(-1)!.label })
        await expect.element(first).toHaveFocus()
        const viewport = first.element().closest('[data-reka-select-viewport]')!
        await expect.poll(() => viewport.scrollHeight > viewport.clientHeight).toBe(true)
        for (const key of ['End', 'Home', 'End']) {
            const target = key === 'End' ? last : first
            await userEvent.keyboard(`{${key}}`)
            await expect.element(target).toHaveFocus()
            await expect.poll(() => {
                const row = target.element()
                const bounds = viewport.getBoundingClientRect()
                const { top, bottom, left, width, height } = row.getBoundingClientRect()
                return {
                    top: Math.max(bounds.top - top, 0),
                    bottom: Math.max(bottom - bounds.bottom, 0),
                    hit: row.contains(document.elementFromPoint(left + width / 2, top + height / 2)),
                }
            }).toEqual({ top: 0, bottom: 0, hit: true })
        }
        await userEvent.keyboard('{Enter}')
        await expect.element(trigger).toHaveTextContent(options.at(-1)!.label)
        await expect.element(trigger).toHaveFocus()
    })

    it('方向键跨过禁用项后立即确认当前焦点项', async () => {
        mounted = mount(SelectTestFixture)
        const trigger = page.getByRole('combobox', { includeHidden: true })
        ;(trigger.element() as HTMLElement).focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(page.getByRole('option', { name: 'Apple' })).toHaveFocus()
        pressKey('ArrowDown')
        pressKey('Enter')
        await expect.element(trigger).toHaveFocus()
        await expect.element(trigger).toHaveTextContent('Cherry')
    })

    it('首尾和连续方向键按顺序生效，保留内容区对按键的处理', async () => {
        const onKeydown = vi.fn((event: KeyboardEvent) => {
            if (event.key === 'Home') event.preventDefault()
        })
        const cities = ['杭州', '上海', '宁波']
        mounted = mount(defineComponent(() => () => h(Select, {}, () => [
            h(SelectTrigger, {}, () => '城市'),
            h(SelectContent, { onKeydown }, () => cities.map(city =>
                h(SelectItem, { value: city }, () => city))),
        ])))
        const trigger = page.getByRole('combobox', { includeHidden: true })
        ;(trigger.element() as HTMLElement).focus()
        await userEvent.keyboard('{Enter}')
        const option = (name: string) => page.getByRole('option', { name })
        await expect.element(option('杭州')).toHaveFocus()
        pressKey('End')
        pressKey('ArrowDown')
        pressKey('ArrowUp')
        pressKey('Home')
        expect(document.activeElement).toBe(option('上海').element())
        expect(onKeydown).toHaveBeenCalledTimes(4)
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
    })
})
