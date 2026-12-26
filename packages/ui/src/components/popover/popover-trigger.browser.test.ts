import { renderToString } from '@vue/server-renderer'
import { describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { createSSRApp, defineComponent, h, ref, type Component } from 'vue'
import { PopoverRoot as RekaPopover, PopoverTrigger as RekaTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import { ColorPicker } from '../color-picker'
import { DatePicker, DatePickerRange, DateTimePicker, MonthPicker, WeekPicker, YearPicker } from '../date-picker'
import { Popconfirm } from '../popconfirm'
import { Popover, PopoverContent, PopoverTrigger } from '.'

const OUTER_DIALOG = '[role="dialog"][data-state="open"]'
const PICKERS: ReadonlyArray<readonly [string, Component]> = [
    ['ColorPicker', ColorPicker], ['DatePicker', DatePicker], ['DateTimePicker', DateTimePicker],
    ['DatePickerRange', DatePickerRange], ['MonthPicker', MonthPicker], ['WeekPicker', WeekPicker],
    ['YearPicker', YearPicker],
]

async function expectNamedDialog(trigger: HTMLElement, name: string) {
    const dialogSelector = `${OUTER_DIALOG}[aria-labelledby="${CSS.escape(trigger.id)}"]`
    await expect.poll(() => document.querySelector(dialogSelector)).not.toBeNull()
    const dialog = document.querySelector<HTMLElement>(dialogSelector)!
    await expect.element(dialog).toHaveAccessibleName(name)
    const id = dialog.getAttribute('aria-labelledby')
    expect(id).toBe(trigger.id)
    expect(document.getElementById(id!)).toBe(trigger)
}

describe.each(PICKERS)('%s 弹层名称', (_name, component) => {
    it('保留字段名称并在触发器 id 更新后持续指向同一面板', async () => {
        const id = ref<string>()
        const name = ref('发货设置')
        const date = new Date('2025-04-02T12:00:00')
        const modelValue = component === ColorPicker ? '#ee1111' : component === DatePickerRange ? [date, date] : date
        const wrapper = mount(defineComponent({
            setup: () => () => h(component, { id: id.value, 'aria-label': name.value, modelValue }),
        }))
        try {
            const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
            const generatedId = trigger.id
            expect(generatedId).not.toBe('')
            await userEvent.click(trigger)
            const dialog = page.getByRole('dialog')
            await expect.element(dialog).toBeVisible()
            const panel = dialog.element()
            async function checkAssociation() {
                await expect.element(trigger).toHaveAccessibleName(name.value)
                await expect.element(dialog).toHaveAccessibleName(name.value)
                await expect.element(dialog).toHaveAttribute('aria-label', name.value)
                expect(panel.getAttribute('aria-labelledby')).toBeNull()
                expect(document.getElementById(trigger.id)).toBe(trigger)
                expect(document.getElementById(trigger.getAttribute('aria-controls')!)).toBe(panel)
            }
            await checkAssociation()

            id.value = 'custom-picker'
            name.value = '出库设置'
            await expect.poll(() => trigger.id).toBe('custom-picker')
            await checkAssociation()

            id.value = undefined
            await expect.poll(() => trigger.id).toBe(generatedId)
            await checkAssociation()
        } finally {
            wrapper.unmount()
        }
    })
})

it('保留 asChild 按钮的 ID 并处理弹层打开时的 ID 变化和触发器替换', async () => {
    const id = ref<string | undefined>('slot-first')
    const fallbackId = ref('fallback-trigger')
    const slotKey = ref('original-slot')
    const replacement = ref(false)
    const wrapper = mount(defineComponent({
        setup: () => () => h(Popover, {}, () => [
            replacement.value
                ? h(PopoverTrigger, { key: 'replacement', id: 'replacement-trigger' }, () => '替换后的触发器')
                : h(PopoverTrigger, { key: 'original', asChild: true, id: fallbackId.value }, () =>
                    h('button', { id: id.value, key: slotKey.value }, '原触发器')),
            h(PopoverContent, {}, () => '弹层内容'),
        ]),
    }))
    try {
        const first = wrapper.element.querySelector('button')!
        expect(first.id).toBe('slot-first')
        await userEvent.click(first)
        await expectNamedDialog(first, '原触发器')

        id.value = 'slot-updated'
        await expect.poll(() => first.id).toBe('slot-updated')
        await expectNamedDialog(first, '原触发器')

        id.value = undefined
        await expect.poll(() => first.id).toBe('fallback-trigger')
        await expectNamedDialog(first, '原触发器')

        fallbackId.value = 'updated-fallback-trigger'
        await expect.poll(() => first.id).toBe('updated-fallback-trigger')
        await expectNamedDialog(first, '原触发器')

        slotKey.value = 'new-slot'
        id.value = 'new-slot-trigger'
        const slotLocator = page.getByRole('button', { name: '原触发器' })
        await expect.element(slotLocator).toHaveAttribute('id', 'new-slot-trigger')
        const newSlot = slotLocator.element() as HTMLButtonElement
        expect(first.isConnected).toBe(false)
        await expectNamedDialog(newSlot, '原触发器')

        replacement.value = true
        const secondLocator = page.getByRole('button', { name: '替换后的触发器' })
        await expect.element(secondLocator).toHaveAttribute('id', 'replacement-trigger')
        const second = secondLocator.element() as HTMLButtonElement
        expect(newSlot.isConnected).toBe(false)
        await expectNamedDialog(second, '替换后的触发器')

        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.querySelector(OUTER_DIALOG)).toBeNull()
        await expect.element(secondLocator).toHaveFocus()
        await userEvent.click(second)
        await expectNamedDialog(second, '替换后的触发器')
    } finally {
        wrapper.unmount()
    }
})

it('将触发按钮直接关联至命名的确认框，关闭后恢复焦点', async () => {
    const wrapper = mount(defineComponent({
        setup: () => () => h(Popconfirm, { title: '确认移除？' }, () =>
            h('button', { id: 'confirm-slot-trigger' }, '移除')),
    }))
    try {
        const trigger = wrapper.element.querySelector('button')!
        await userEvent.click(trigger)
        const panel = page.getByRole('alertdialog', { name: '确认移除？' })
        await expect.element(panel).toBeInTheDocument()
        expect(trigger.getAttribute('aria-controls')).toBe(panel.element().id)
        expect(panel.element().parentElement!.closest(OUTER_DIALOG)).toBeNull()
        await expect.element(panel.getByRole('button').first()).toHaveFocus()
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})

it('在 SSR 和水合之间保留自动 ID 并隔离两个弹层', async () => {
    const names = ['第一个触发器', '第二个触发器']
    const Root = defineComponent({
        setup: () => () => h('div', names.map(name => h(Popover, { key: name, defaultOpen: true }, () => [
            h(PopoverTrigger, { asChild: true }, () => h('button', name)),
            h(PopoverContent, {}, () => '弹层内容'),
        ]))),
    })
    const host = document.body.appendChild(document.createElement('div'))
    const app = createSSRApp(Root)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
        host.innerHTML = await renderToString(createSSRApp(Root))
        const ssrIds = Array.from(host.querySelectorAll('button'), button => button.id)
        const contentIds = Array.from(host.querySelectorAll('button'), button => button.getAttribute('aria-controls'))
        expect(ssrIds).toHaveLength(names.length)
        expect(ssrIds.every(Boolean)).toBe(true)
        expect(new Set(ssrIds).size).toBe(names.length)
        expect(contentIds.every(Boolean)).toBe(true)
        expect(new Set(contentIds).size).toBe(names.length)

        app.mount(host)
        const triggers = Array.from(host.querySelectorAll('button'))
        expect(triggers.map(button => button.id)).toEqual(ssrIds)
        for (const [index, trigger] of triggers.entries()) {
            await expectNamedDialog(trigger, names[index]!)
            expect(trigger.getAttribute('aria-controls')).toBe(contentIds[index])
            expect(document.getElementById(contentIds[index]!)?.getAttribute('aria-labelledby')).toBe(trigger.id)
        }
        expect(error).not.toHaveBeenCalled()
        expect(warn).not.toHaveBeenCalled()
    } finally {
        app.unmount()
        host.remove()
        error.mockRestore()
        warn.mockRestore()
    }
})

it('关联晚于触发器挂载的弹层并跟随按钮 ID 变化', async () => {
    const showContent = ref(false)
    const id = ref('mounted-trigger')
    const wrapper = mount(defineComponent({
        setup: () => () => h(Popover, { open: true }, () => [
            h(PopoverTrigger, { id: id.value }, () => '先挂载的触发器'),
            showContent.value ? h(PopoverContent, {}, () => '后挂载的弹层') : null,
        ]),
    }))
    try {
        const trigger = wrapper.element.querySelector('button')!
        showContent.value = true
        await expectNamedDialog(trigger, '先挂载的触发器')
        expect(document.getElementById(trigger.getAttribute('aria-controls')!)?.getAttribute('aria-labelledby')).toBe(trigger.id)
        id.value = 'renamed-mounted-trigger'
        await expect.poll(() => trigger.id).toBe('renamed-mounted-trigger')
        await expectNamedDialog(trigger, '先挂载的触发器')
        showContent.value = false
        await expect.poll(() => trigger.getAttribute('aria-controls')).toBeNull()
        showContent.value = true
        await expectNamedDialog(trigger, '先挂载的触发器')
    } finally {
        wrapper.unmount()
    }
})

it.each(['content', 'slot', 'reka'] as const)('按 %s 实际内容节点同步触发器的控制目标', async (target) => {
    const id = ref('first-panel')
    const explicit = ref(false)
    const mounted = ref(true)
    const wrapper = mount(defineComponent({
        setup: () => () => h(RekaPopover, { open: true }, () => [
            h(target === 'reka' ? RekaTrigger : PopoverTrigger, { asChild: true }, () =>
                h('button', explicit.value ? { 'aria-controls': 'inner-list' } : {}, '打开列表')),
            mounted.value && h(PopoverContent, target === 'content' ? { id: id.value } : { asChild: true }, () =>
                h('section', target === 'content' ? {} : { id: id.value }, [
                    h('ul', { id: 'inner-list' }, [h('li', '第一项')]),
                ])),
        ]),
    }))
    try {
        const trigger = page.getByRole('button', { name: '打开列表' })
        const panel = page.getByRole('dialog', { name: '打开列表' })
        await expect.element(panel).toHaveAttribute('id', id.value)
        await expect.element(trigger).toHaveAttribute('aria-controls', id.value)
        id.value = 'renamed-panel'
        await expect.element(trigger).toHaveAttribute('aria-controls', id.value)
        explicit.value = true
        await expect.element(trigger).toHaveAttribute('aria-controls', 'inner-list')
        id.value = 'another-panel'
        await expect.element(panel).toHaveAttribute('id', id.value)
        expect(trigger.element().getAttribute('aria-controls')).toBe('inner-list')
        explicit.value = false
        await expect.element(trigger).toHaveAttribute('aria-controls', id.value)
        mounted.value = false
        await expect.element(panel).not.toBeInTheDocument()
        expect(trigger.element().getAttribute('aria-controls')).not.toBe(id.value)
        id.value = 'remounted-panel'
        mounted.value = true
        await expect.element(trigger).toHaveAttribute('aria-controls', id.value)
    } finally {
        wrapper.unmount()
    }
})

it('触发器指定的控制目标优先指向弹层中的列表', async () => {
    const wrapper = mount(defineComponent({
        setup: () => () => h(Popover, { open: true }, () => [
            h(PopoverTrigger, { 'aria-controls': 'explicit-list' }, () => '查看选项'),
            h(PopoverContent, {}, () => h('ul', { id: 'explicit-list' })),
        ]),
    }))
    try {
        await expect.element(page.getByRole('dialog', { name: '查看选项' })).toBeInTheDocument()
        expect(wrapper.element.querySelector('button')?.getAttribute('aria-controls')).toBe('explicit-list')
    } finally {
        wrapper.unmount()
    }
})

it('Reka 触发器替换同一标识的插槽按钮后仍可返回焦点', async () => {
    const key = ref('initial')
    const wrapper = mount(defineComponent({
        setup: () => () => h(RekaPopover, { defaultOpen: true }, () => [
            h(RekaTrigger, { asChild: true }, () => h('button', { key: key.value }, '编辑')),
            h(PopoverContent, {}, () => h('button', '保存')),
        ]),
    }))
    try {
        const trigger = page.getByRole('button', { name: '编辑' })
        const panel = page.getByRole('dialog', { name: '编辑' })
        await expect.element(panel).toBeInTheDocument()
        const first = trigger.element()
        key.value = 'replacement'
        await expect.poll(() => first.isConnected).toBe(false)
        expect(trigger.element().id).toBe(first.id)
        await expect.element(trigger).toHaveAttribute('aria-controls', panel.element().id)
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})

it.each(['content', 'slot'] as const)('保留 %s 的显式名称并响应动态修改', async (target) => {
    const dialogLabel = ref<string | undefined>('显式名称')
    const labelledby = ref<string>()
    const wrapper = mount(defineComponent({
        setup: () => () => h('div', [
            h('span', { id: 'custom-dialog-heading' }, '显式标题'),
            h(Popover, { open: true }, () => {
                const names = { 'aria-label': dialogLabel.value, 'aria-labelledby': labelledby.value }
                return [
                    h(PopoverTrigger, {}, () => '触发器名称'),
                    target === 'content'
                        ? h(PopoverContent, names, () => '弹层内容')
                        : h(PopoverContent, { asChild: true }, () => h('section', names, '弹层内容')),
                ]
            }),
        ]),
    }))
    try {
        await expect.element(page.getByRole('dialog', { name: '显式名称' })).toBeInTheDocument()
        labelledby.value = 'custom-dialog-heading'
        await expect.element(page.getByRole('dialog', { name: '显式标题' })).toBeInTheDocument()
        labelledby.value = undefined
        dialogLabel.value = '新的显式名称'
        await expect.element(page.getByRole('dialog', { name: '新的显式名称' })).toBeInTheDocument()
        dialogLabel.value = undefined
        const trigger = wrapper.element.querySelector('button')!
        await expectNamedDialog(trigger, '触发器名称')
    } finally {
        wrapper.unmount()
    }
})

it('渲染空插槽和带片段的触发器时仅注册实际按钮', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrapper = mount(defineComponent({
        setup: () => () => h('div', [
            h(Popconfirm, { title: '没有触发按钮', open: true }),
            h('button', { 'data-unrelated-button': true }, '无关按钮'),
            h(Popover, { open: true }, () => [
                h(PopoverTrigger, { asChild: true }, () => [
                    h('button', { id: 'fragment-trigger' }, '片段内的按钮'),
                    h('span', '附加文本'),
                ]),
                h(PopoverContent, {}, () => '片段按钮的弹层'),
            ]),
        ]),
    }))
    try {
        const trigger = wrapper.element.querySelector<HTMLButtonElement>('#fragment-trigger')!
        await expectNamedDialog(trigger, '片段内的按钮')
        expect(wrapper.element.querySelector('[data-unrelated-button]')?.id).toBe('')
        expect(warn).not.toHaveBeenCalled()
    } finally {
        wrapper.unmount()
        warn.mockRestore()
    }
})
