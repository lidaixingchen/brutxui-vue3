import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { ConfigProvider, SelectRoot } from 'reka-ui'
import SelectTrigger from './SelectTrigger.vue'
import SelectTestFixture from '@/test/fixtures/SelectTestFixture.vue'
import { mount } from '@/test/browser-mount'
import Select from './Select.vue'
import type { SelectOption } from './types'
import '../../../dist/styles.css'

const PHONE_WIDTHS = [320, 390]
const PHONE_PAGE_PADDING = 16
const OUTSIDE_TRIGGER_GAP = 12
const INSIDE_TRIGGER_INSET = 1

declare module 'vitest/browser' {
    interface BrowserCommands {
        pressPrimaryPointer: () => Promise<void>
        releasePrimaryPointer: () => Promise<void>
    }
}

describe('Select Browser Integration (Chromium)', () => {
    let host: HTMLDivElement | null = null

    beforeEach(() => {
        host = document.createElement('div')
        document.body.appendChild(host)
    })

    afterEach(() => {
        if (host && host.parentNode) {
            host.parentNode.removeChild(host)
            host = null
        }
    })

    it('expands with keyboard, verifies ARIA state and disabled item, and closes via Escape with focus restoration', async () => {
        const wrapper = mount(SelectTestFixture, { attachTo: host! })

        const trigger = host!.querySelector('button') as HTMLButtonElement
        expect(trigger).not.toBeNull()
        expect(trigger.getAttribute('aria-haspopup')).toBe('listbox')
        expect(trigger.getAttribute('aria-expanded')).toBe('false')

        // 1. 键盘聚焦并按下 ArrowDown 展开下拉菜单
        trigger.focus()
        expect(document.activeElement).toBe(trigger)

        const arrowDownEvent = new KeyboardEvent('keydown', { key: 'ArrowDown', code: 'ArrowDown', bubbles: true, cancelable: true })
        trigger.dispatchEvent(arrowDownEvent)
        await nextTick()
        await new Promise(r => setTimeout(r, 150))

        // 2. 验证展开后 ARIA 状态与 Teleport 下的 Listbox 存在
        expect(trigger.getAttribute('aria-expanded')).toBe('true')
        const listbox = document.querySelector('[role="listbox"]')
        expect(listbox).not.toBeNull()

        // 3. 验证选项存在且包含禁用状态
        const items = document.querySelectorAll('[role="option"]')
        expect(items.length).toBe(3)
        expect(items[1].getAttribute('aria-disabled') || items[1].getAttribute('data-disabled')).not.toBeNull()

        // 4. 按下 Escape 关闭下拉菜单
        const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })
        document.activeElement?.dispatchEvent(escapeEvent)

        // 验证已收起并保持触发器获得焦点
        await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
        await expect.element(trigger).toHaveFocus()

        wrapper.unmount()
    })

    it('keeps the original right edge clickable while the trigger lifts on hover', async () => {
        const wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { margin: '3rem', width: '20rem' } }, [
                h('div', { 'data-pointer-rest': '', style: { position: 'fixed', inset: '0 auto auto 0', width: '1rem', height: '1rem' } }),
                h(Select, { options: [{ value: 'apple', label: 'Apple' }] }),
            ]),
        }), { attachTo: host! })
        try {
            const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
            await userEvent.hover(wrapper.element.querySelector<HTMLElement>('[data-pointer-rest]')!)
            await Promise.allSettled(trigger.getAnimations({ subtree: true }).map(animation => animation.finished))
            const initial = trigger.getBoundingClientRect()
            const edge = { x: initial.right - INSIDE_TRIGGER_INSET, y: initial.top + initial.height / 2 }

            await userEvent.hover(trigger)
            await Promise.all(trigger.getAnimations({ subtree: true }).map(animation => animation.finished))
            expect(trigger.getBoundingClientRect().right).toBe(initial.right)
            expect(trigger.getBoundingClientRect().top).toBeLessThan(initial.top)
            expect(trigger.contains(document.elementFromPoint(edge.x, edge.y))).toBe(true)

            const hostBounds = wrapper.element.getBoundingClientRect()
            await userEvent.click(wrapper.element, {
                position: { x: edge.x - hostBounds.left, y: edge.y - hostBounds.top },
                force: true,
            })
            await expect.element(page.getByRole('listbox')).toBeVisible()
        } finally {
            wrapper.unmount()
        }
    })

    it.each(PHONE_WIDTHS)('confines hit testing to the trigger and keeps the popup within a %d pixel viewport', async width => {
        const initialViewport = { width: window.innerWidth, height: window.innerHeight }
        await page.viewport(width, initialViewport.height)
        const wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { padding: `${PHONE_PAGE_PADDING}px` } }, [
                h(Select, { options: [{ value: 'apple', label: 'Apple' }] }),
            ]),
        }), { attachTo: host! })
        try {
            const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
            const initial = trigger.getBoundingClientRect()
            const hostBounds = wrapper.element.getBoundingClientRect()
            const x = initial.right - OUTSIDE_TRIGGER_GAP
            async function clickAt(y: number) {
                await userEvent.click(wrapper.element, {
                    force: true,
                    position: { x: x - hostBounds.left, y: y - hostBounds.top },
                })
            }

            await clickAt(initial.bottom + OUTSIDE_TRIGGER_GAP)
            await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
            await clickAt(initial.top - OUTSIDE_TRIGGER_GAP)
            await expect.element(trigger).toHaveAttribute('aria-expanded', 'false')
            expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)

            await clickAt(initial.bottom - INSIDE_TRIGGER_INSET)
            const listbox = page.getByRole('listbox')
            await expect.element(listbox).toBeVisible()
            const popup = listbox.element().getBoundingClientRect()
            expect(popup.left).toBeGreaterThanOrEqual(0)
            expect(popup.right).toBeLessThanOrEqual(width)
            expect(trigger.getBoundingClientRect().width).toBe(initial.width)
        } finally {
            wrapper.unmount()
            await page.viewport(initialViewport.width, initialViewport.height)
        }
    })

    it('父容器切换方向时同步触发器、清除按钮和浮层', async () => {
        const dir = ref<'ltr' | 'rtl'>('rtl')
        const wrapper = mount(defineComponent(() => () => h('div', { dir: dir.value }, [
            h(Select, {
                options: [{ value: 'apple', label: 'Apple' }],
                modelValue: 'apple',
                clearable: true,
            }),
        ])), { attachTo: host! })
        try {
            const trigger = page.getByRole('combobox', { includeHidden: true })
            await expect.element(trigger).toHaveAttribute('dir', 'rtl')
            await userEvent.click(trigger)
            const popup = page.getByRole('listbox')
            await expect.element(popup).toHaveAttribute('dir', 'rtl')
            dir.value = 'ltr'
            await expect.element(trigger).toHaveAttribute('dir', 'ltr')
            await expect.element(popup).toHaveAttribute('dir', 'ltr')
            await userEvent.keyboard('{Escape}')
            await expect.element(trigger).toHaveFocus()
            const clear = page.getByRole('button', { name: '清除' }).element()
            expect(clear.getBoundingClientRect().left).toBeGreaterThan(trigger.element().getBoundingClientRect().left)
        } finally {
            wrapper.unmount()
        }
    })

    it('方向优先使用组件配置，其次使用 ConfigProvider', async () => {
        const dir = ref<'ltr' | undefined>()
        const wrapper = mount(defineComponent(() => () => h(ConfigProvider, { dir: 'rtl' }, () =>
            h(Select, { dir: dir.value })
        )), { attachTo: host! })
        try {
            const trigger = page.getByRole('combobox')
            await expect.element(trigger).toHaveAttribute('dir', 'rtl')
            dir.value = 'ltr'
            await expect.element(trigger).toHaveAttribute('dir', 'ltr')
        } finally {
            wrapper.unmount()
        }
    })

    it.each(['disabled', 'required'] as const)('原子触发器遵守 SelectRoot 的 %s 约束', async (state) => {
        const clear = vi.fn()
        const wrapper = mount(defineComponent(() => () => h(SelectRoot, { [state]: true, modelValue: 'apple' }, () =>
            h(SelectTrigger, { modelValue: 'apple', clearable: true, onClear: clear }, () => 'Apple')
        )), { attachTo: host! })
        try {
            expect(wrapper.element.querySelector('button[aria-label="清除"]')).toBeNull()
            const trigger = page.getByRole('combobox').element() as HTMLButtonElement
            trigger.focus()
            await userEvent.keyboard('{Delete}')
            expect(clear).not.toHaveBeenCalled()
        } finally {
            wrapper.unmount()
        }
    })

    it('preserves the original leading edge during press and clears without expanding', async () => {
        const selected = ref<string | undefined>('apple')
        const update = vi.fn((value: string | undefined) => { selected.value = value })
        const expand = vi.fn()
        const wrapper = mount(defineComponent({
            setup: () => () => h('div', { style: { margin: '3rem', width: '20rem' } }, [
                h(Select, {
                    modelValue: selected.value,
                    'onUpdate:modelValue': update,
                    options: [{ value: 'apple', label: 'Apple' }],
                    clearable: true,
                    open: false,
                    'onUpdate:open': expand,
                }),
            ]),
        }), { attachTo: host! })
        try {
            const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
            const initial = trigger.getBoundingClientRect()
            await userEvent.hover(trigger)
            await commands.pressPrimaryPointer()
            try {
                await Promise.allSettled(trigger.getAnimations({ subtree: true }).map(animation => animation.finished))
                expect(trigger.getBoundingClientRect().left).toBe(initial.left)
                expect(trigger.getBoundingClientRect().top).toBeGreaterThan(initial.top)
                expect(trigger.contains(document.elementFromPoint(
                    initial.left + INSIDE_TRIGGER_INSET,
                    initial.top + initial.height / 2,
                ))).toBe(true)
                expect(expand).toHaveBeenCalledExactlyOnceWith(true)
            } finally {
                await commands.releasePrimaryPointer()
            }

            expand.mockClear()
            const clear = wrapper.element.querySelector<HTMLButtonElement>('button[aria-label="清除"]')!
            expect(trigger.contains(clear)).toBe(false)
            await userEvent.click(clear)
            expect(update).toHaveBeenCalledExactlyOnceWith(undefined)
            expect(expand).not.toHaveBeenCalled()
            expect(document.activeElement).toBe(trigger)
        } finally {
            wrapper.unmount()
        }
    })
})

describe('Select 动态选项分组', () => {
    let mounted: ReturnType<typeof mount> | undefined

    afterEach(() => {
        mounted?.unmount()
        mounted = undefined
    })

    it('替换选项后按首次出现顺序显示各组，并可选择与对象原型属性同名的分组选项', async () => {
        const options = ref<SelectOption[]>([{ label: '初始选项', value: 'initial', category: 'Initial' }])
        const selected = ref<string | undefined>('initial')
        const update = vi.fn((value: string | undefined) => {
            selected.value = value
        })
        mounted = mount(defineComponent(() => () => h(Select, {
            ariaLabel: '部门',
            groupField: 'category',
            groupLabel: 'categoryLabel',
            modelValue: selected.value,
            'onUpdate:modelValue': update,
            options: options.value,
        })))
        const trigger = page.getByRole('combobox', { name: '部门', includeHidden: true })
        await expect.element(trigger).toHaveTextContent('初始选项')

        options.value = [
            { label: '构造部门', value: 'initial', category: 'constructor', categoryLabel: '构造' },
            { label: '十号部门', value: 'ten', category: '10' },
            { label: '原型部门', value: 'prototype', category: '__proto__' },
            { label: '二号部门', value: 'two', category: '2' },
            { label: '工具部门', value: 'utility', category: 'toString' },
        ]
        await expect.element(trigger).toHaveTextContent('构造部门')
        await userEvent.click(trigger)
        const listbox = page.getByRole('listbox')
        await expect.element(listbox).toBeVisible()
        expect(Array.from(listbox.element().querySelectorAll('[role="option"]'), item => item.textContent?.trim()))
            .toEqual(['构造部门', '十号部门', '原型部门', '二号部门', '工具部门'])
        await expect.element(page.getByRole('group', { name: '构造' })).toBeVisible()
        await expect.element(page.getByRole('option', { name: '构造部门' })).toHaveAttribute('aria-selected', 'true')
        expect(update).not.toHaveBeenCalled()

        await expect.element(page.getByRole('option', { name: '构造部门' })).toHaveFocus()
        await userEvent.keyboard('[ArrowDown]')
        await expect.element(page.getByRole('option', { name: '十号部门' })).toHaveFocus()
        await userEvent.keyboard('[ArrowDown]')
        await expect.element(page.getByRole('option', { name: '原型部门' })).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        expect(update).toHaveBeenCalledExactlyOnceWith('prototype')
        await expect.element(trigger).toHaveTextContent('原型部门')
    })

    it('同名业务分组与未分组选项并存时，移除未分组选项仍保留业务分组实例', async () => {
        const named = { label: '业务选项', value: 'named', category: '__ungrouped__', categoryLabel: '业务分组' }
        const ungrouped = { label: '独立选项', value: 'ungrouped' }
        const options = ref<SelectOption[]>([
            { label: '初始选项', value: 'initial', category: 'Initial' },
            named,
            ungrouped,
        ])
        mounted = mount(defineComponent(() => () => h(Select, {
            ariaLabel: '部门',
            groupField: 'category',
            groupLabel: 'categoryLabel',
            options: options.value,
        })))
        await userEvent.click(page.getByRole('combobox', { name: '部门' }))
        const namedGroup = page.getByRole('group', { name: '业务分组' })
        const namedOption = page.getByRole('option', { name: '业务选项' })
        const ungroupedOption = page.getByRole('option', { name: '独立选项' })
        await expect.element(namedGroup).toBeVisible()
        const namedGroupElement = namedGroup.element()
        expect(namedGroupElement.contains(namedOption.element())).toBe(true)
        expect(namedGroupElement.contains(ungroupedOption.element())).toBe(false)

        options.value = [{ label: '更新选项', value: 'updated', category: 'Updated' }, named]
        await expect.element(ungroupedOption).not.toBeInTheDocument()
        await expect.element(namedGroup).toBeVisible()
        expect(namedGroup.element()).toBe(namedGroupElement)
    })
})

it('分组关联可见标题，独立选项直接参与键盘导航', async () => {
    const options = [
        { value: 'print', label: '版画', section: 10, category: '印刷' },
        { value: 'asset', label: '素材' },
        { value: 'photo', label: '照片', section: 2, category: null },
    ]
    const update = vi.fn()
    const wrapper = mount(Select, {
        props: {
            options, ariaLabel: '类型', groupField: 'section', groupLabel: 'category',
            'onUpdate:modelValue': update,
        },
    })
    try {
        await page.getByRole('combobox', { name: '类型' }).click()
        const list = page.getByRole('listbox')
        await expect.element(list.getByRole('group', { name: '印刷' })).toBeVisible()
        await expect.element(list.getByRole('group', { name: '2' })).toBeVisible()
        expect(list.element().querySelectorAll('[role="group"]')).toHaveLength(2)
        const independent = list.getByRole('option', { name: '素材' })
        expect(independent.element().closest('[role="group"]')).toBeNull()
        await userEvent.keyboard('[End]')
        await expect.element(independent).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        expect(update).toHaveBeenCalledExactlyOnceWith('asset')
    } finally {
        wrapper.unmount()
    }
})
