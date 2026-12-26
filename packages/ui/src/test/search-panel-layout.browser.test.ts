import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref, type VNode } from 'vue'
import Command from '@/components/command/Command.vue'
import CommandDialog from '@/components/command/CommandDialog.vue'
import CommandInput from '@/components/command/CommandInput.vue'
import CommandItem from '@/components/command/CommandItem.vue'
import CommandList from '@/components/command/CommandList.vue'
import Combobox from '@/components/combobox/Combobox.vue'
import TreeSelect from '@/components/tree-select/TreeSelect.vue'
import { mount } from './browser-mount'
import '../../dist/styles.css'

const LANDSCAPE = { width: 740, height: 320 }
const SHORT_LANDSCAPE = { width: 640, height: 280 }
const INITIAL_VIEWPORT = { width: innerWidth, height: innerHeight }
const INITIAL_FONT = document.documentElement.style.fontSize
const STATION_COUNT = 20
const stations = Array.from({ length: STATION_COUNT }, (_, index) => ({
    label: `站点 ${index + 1}`, value: String(index), id: String(index),
}))
let mounted: ReturnType<typeof mount> | undefined

beforeAll(() => {
    vi.mocked(Element.prototype.scrollIntoView).mockRestore()
})

afterEach(async () => {
    mounted?.unmount()
    mounted = undefined
    document.documentElement.style.fontSize = INITIAL_FONT
    await page.viewport(INITIAL_VIEWPORT.width, INITIAL_VIEWPORT.height)
})

function visibleInside(panel: Element, element: Element) {
    const box = panel.getBoundingClientRect()
    const row = element.getBoundingClientRect()
    return Math.round(row.top - box.top) >= 0 && Math.round(row.bottom - box.bottom) <= 0
        && element.contains(document.elementFromPoint(row.x + row.width / 2, row.y + row.height / 2))
}

async function openPanel(render: () => VNode, triggered = true, viewport = LANDSCAPE) {
    await page.viewport(viewport.width, viewport.height)
    document.documentElement.style.fontSize = '24px'
    mounted = mount(defineComponent(() => () => h('div', {
        style: { position: 'fixed', inset: 0, display: 'grid', placeItems: 'center' },
    }, [h('div', { class: 'w-60' }, [render()])])))
    if (triggered) {
        page.getByRole('combobox').element().focus()
        await userEvent.keyboard('{Enter}')
    }
    const panel = page.getByRole('dialog')
    await expect.element(panel).toBeVisible()
    const box = panel.element()
    await Promise.all(box.getAnimations().map(animation => animation.finished))
    return box
}

describe('可搜索面板的横屏布局', () => {
    it('命令输入框的焦点环位于裁切容器内，焦点离开时收起', async () => {
        mounted = mount(defineComponent(() => () => h(Command, {}, () => h(CommandInput))))
        const input = page.getByRole('searchbox').element()
        const field = input.closest('[data-slot="command-input"]')!
        const ring = () => getComputedStyle(field).boxShadow
        const resting = ring()
        input.focus()
        expect(ring()).toContain('inset')
        input.blur()
        expect(ring()).toBe(resting)
    })

    it.each(['ArrowDown', 'ArrowUp'])('组合框滚动后用 %s 从屏内可用项继续选择', async (key) => {
        const select = vi.fn()
        const options = stations.map((station, index) => ({ ...station, disabled: index === Math.floor(stations.length / 2) }))
        const box = await openPanel(() => h(Combobox, { options, 'onUpdate:modelValue': select }), true, INITIAL_VIEWPORT)
        const input = box.querySelector<HTMLInputElement>('[role="searchbox"]')!
        const list = page.getByRole('listbox').element()
        await expect.poll(() => document.activeElement === input).toBe(true)
        await userEvent.keyboard('{Home}')
        const first = page.getByRole('option', { name: stations[0]!.label, exact: true }).element()
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBe(first.id)
        list.scrollTop = list.scrollHeight / 2
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBeFalsy()
        await userEvent.keyboard('{Enter}')
        expect(select).not.toHaveBeenCalled()

        const visible = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]:not([data-disabled])'))
            .filter(item => visibleInside(list, item))
        const next = key === 'ArrowDown' ? visible[0]! : visible.at(-1)!
        await userEvent.keyboard(`{${key}}`)
        await expect.poll(() => input.getAttribute('aria-activedescendant')).toBe(next.id)
        expect(document.activeElement).toBe(input)
        expect(next.hasAttribute('data-focus-visible')).toBe(true)
        await userEvent.keyboard('{Enter}')
        expect(select).toHaveBeenCalledWith(options.find(option => option.label === next.innerText.trim())!.value)
    })

    it('命令面板翻页保留搜索焦点，组合输入期间允许输入法使用导航键', async () => {
        const select = vi.fn()
        const panel = await openPanel(() => h(CommandDialog, { open: true }, () => [
            h(CommandInput),
            h(CommandList, {}, () => stations.map(({ label, value }) => h(
                CommandItem, { value, onSelect: () => select(value) }, () => label,
            ))),
        ]), false)
        const input = panel.querySelector<HTMLInputElement>('[role="searchbox"]')!
        const list = page.getByRole('listbox').element()
        await expect.poll(() => document.activeElement === input).toBe(true)
        await userEvent.keyboard('{Home}{PageDown}')
        await expect.poll(() => list.scrollTop).toBeGreaterThan(0)
        expect(input.getAttribute('aria-activedescendant')).toBeFalsy()
        const current = list.scrollTop
        const composing = new KeyboardEvent('keydown', { key: 'PageDown', isComposing: true, bubbles: true, cancelable: true })
        expect(input.dispatchEvent(composing)).toBe(true)
        expect(list.scrollTop).toBe(current)
        await userEvent.keyboard('{Enter}')
        expect(select).not.toHaveBeenCalled()
        await userEvent.keyboard('{PageUp}')
        await expect.poll(() => list.scrollTop).toBe(0)
        expect(document.activeElement).toBe(input)
        await userEvent.keyboard('{ArrowDown}{Enter}')
        expect(select).toHaveBeenCalledWith(stations[0]!.value)
    })

    it('浏览后按 End 选中最后一个可用结果', async () => {
        const select = vi.fn()
        const options = stations.map(station => ({ ...station, disabled: station === stations.at(-1) }))
        const panel = await openPanel(() => h(Combobox, { options, 'onUpdate:modelValue': select }))
        const input = panel.querySelector('[role="searchbox"]')!
        await expect.poll(() => document.activeElement === input).toBe(true)
        await userEvent.keyboard('{Home}{PageDown}{End}{Enter}')
        expect(select).toHaveBeenCalledWith(stations.at(-2)!.value)
    })

    it('组合框异步刷新时保留结果区，加载结束后显示空状态', async () => {
        const loading = ref(true)
        const options = ref(stations)
        const box = await openPanel(() => h(Combobox, { options: options.value, loading: loading.value }))
        const input = page.getByRole('searchbox').element()
        const list = page.getByRole('listbox').element()
        const first = page.getByRole('option', { name: stations[0]!.label, exact: true }).element()
        expect(visibleInside(list, first)).toBe(true)
        expect(visibleInside(box, page.getByRole('status').element())).toBe(true)
        expect(list.getAttribute('aria-busy')).toBe('true')
        options.value = []
        await expect.poll(() => list.querySelector('[role="option"]')).toBeNull()
        expect(box.querySelector('[data-slot="command-empty"]')).toBeNull()
        loading.value = false
        await expect.poll(() => {
            const empty = box.querySelector('[data-slot="command-empty"]')
            return empty && visibleInside(box, empty) && empty.scrollHeight <= empty.clientHeight
        }).toBe(true)
        expect(list.hasAttribute('aria-busy')).toBe(false)
        expect(document.activeElement).toBe(input)
    })

    it.each([
        { name: 'CommandDialog', viewport: LANDSCAPE },
        ...[LANDSCAPE, SHORT_LANDSCAPE].flatMap(viewport =>
            ['Combobox', 'TreeSelect'].map(name => ({ name, viewport }))
        ),
    ])('$name 在 $viewport.height 像素高的视口滚动时搜索框与当前行保持可见', async ({ name, viewport }) => {
        const select = vi.fn()
        const tree = name === 'TreeSelect'
        const renderPanel = () => {
            if (name === 'CommandDialog') {
                return h(CommandDialog, { open: true }, () => [
                    h(CommandInput),
                    h(CommandList, {}, () => stations.map(({ label, value }) => h(
                        CommandItem, { value, onSelect: () => select(value) }, () => label,
                    ))),
                ])
            }
            if (tree) return h(TreeSelect, { nodes: stations, 'onUpdate:modelValue': select })
            return h(Combobox, { options: stations, 'onUpdate:modelValue': select })
        }
        const box = await openPanel(renderPanel, name !== 'CommandDialog', viewport)
        const input = box.querySelector('input:not([type=hidden])')!
        const list = page.getByRole(tree ? 'tree' : 'listbox').element()
        await expect.poll(() => document.activeElement).toBe(input)
        if (tree) await userEvent.tab()
        for (const [key, station] of [['End', stations.at(-1)!], ['Home', stations[0]!]] as const) {
            await userEvent.keyboard(`{${key}}`)
            const item = page.getByRole(tree ? 'treeitem' : 'option', { name: station.label, exact: true }).element()
            await expect.poll(() => tree ? document.activeElement === item : input.getAttribute('aria-activedescendant') === item.id).toBe(true)
            await expect.poll(() => visibleInside(box, input) && visibleInside(list, item)).toBe(true)
            expect(box.scrollTop).toBe(0)
            expect(box.scrollHeight).toBeLessThanOrEqual(box.clientHeight)
        }
        await userEvent.keyboard('{Enter}')
        expect(select).toHaveBeenCalledWith(stations[0]!.value)
    })
})
