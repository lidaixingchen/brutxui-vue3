import { expect, it, onTestFinished, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, ref } from 'vue'
import { computeAccessibleDescription } from 'dom-accessibility-api'
import { mount } from './browser-mount'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import Cascader from '@/components/cascader/Cascader.vue'
import TreeSelect from '@/components/tree-select/TreeSelect.vue'
import '../../dist/styles.css'

const options = [
    { id: 'a', value: 'a', label: 'Alpha' },
    { id: 'b', value: 'b', label: 'Beta' },
]
const LANDSCAPE = { width: 480, height: 320 }
const longMessage = 'Choose another project to see the entries for the current month. '.repeat(16).trim()

it.each(['TreeSelect', 'Cascader'])('%s 空结果与控件关联，翻页浏览保留焦点，恢复数据后清理提示', async kind => {
    const original = { width: innerWidth, height: innerHeight }
    await page.viewport(LANDSCAPE.width, LANDSCAPE.height)
    onTestFinished(() => page.viewport(original.width, original.height))
    const loaded = ref(false)
    const wrapper = mount(defineComponent(() => {
        provideLocale({ ...en, cascader: { ...en.cascader, emptyText: longMessage } })
        return () => h('div', { style: { width: '14rem' } }, [
            kind === 'TreeSelect'
                ? h(TreeSelect, { nodes: loaded.value ? options : [], emptyText: longMessage, maxHeight: '6rem' })
                : h(Cascader, { options: loaded.value ? options : [] }),
        ])
    }))
    onTestFinished(() => wrapper.unmount())
    const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const status = page.getByRole('status')
    await expect.element(status).toHaveTextContent(longMessage)
    const note = status.element() as HTMLElement
    expect(note.closest('[role="tree"]')).toBeNull()
    const panel = note.closest('[role="dialog"]')!
    await expect.poll(() => panel.getBoundingClientRect().width).toBeCloseTo(trigger.getBoundingClientRect().width)
    const target = kind === 'TreeSelect' ? page.getByRole('textbox').element() : trigger
    expect(document.activeElement).toBe(target)
    expect(computeAccessibleDescription(target)).toBe(longMessage)
    expect(note.scrollHeight).toBeGreaterThan(note.clientHeight)
    expect(note.scrollWidth).toBeLessThanOrEqual(note.clientWidth)
    await userEvent.keyboard('{PageDown}')
    expect(note.scrollTop).toBeGreaterThan(0)
    await userEvent.keyboard('{PageUp}')
    expect(note.scrollTop).toBe(0)
    expect(document.activeElement).toBe(target)
    loaded.value = true
    await expect.element(status).not.toBeInTheDocument()
    expect(target.hasAttribute('aria-describedby')).toBe(false)
    expect(trigger.hasAttribute('aria-describedby')).toBe(false)
    await userEvent.keyboard('{Escape}')
    await expect.element(trigger).toHaveFocus()
})

it.each([
    { key: 'ArrowDown', item: 'a', pending: '空列表' },
    { key: 'ArrowUp', item: 'b', pending: '空列表' },
    { key: 'ArrowDown', item: 'a', pending: '禁用项' },
    { key: 'ArrowUp', item: 'b', pending: '禁用项' },
])('树选择器关闭搜索时从$pending恢复，按 $key 进入对应节点', async ({ key, item, pending }) => {
    const initial = pending === '空列表' ? [] : options.map(option => ({ ...option, disabled: true }))
    const loaded = ref(false)
    const update = vi.fn()
    const wrapper = mount(defineComponent(() => () => h(TreeSelect, {
        nodes: loaded.value ? options : initial,
        searchable: false,
        'onUpdate:modelValue': update,
    })))
    onTestFinished(() => wrapper.unmount())
    const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const pendingContent = pending === '空列表' ? page.getByRole('status') : page.getByRole('treeitem').first()
    await expect.element(pendingContent).toBeVisible()
    await new Promise(requestAnimationFrame)
    expect(document.activeElement).toBe(trigger)
    loaded.value = true
    await expect.element(page.getByRole('treeitem').first()).toBeEnabled()
    await userEvent.keyboard(`{Shift>}{${key}}{/Shift}`)
    expect(document.activeElement).toBe(trigger)
    await userEvent.keyboard(`{${key}}`)
    expect(document.activeElement?.getAttribute('data-tree-node-id')).toBe(item)
    await userEvent.keyboard('{Enter}')
    expect(update).toHaveBeenCalledExactlyOnceWith(item)
    await expect.element(trigger).toHaveFocus()
})

it('树选择器自定义列表宽度受面板约束，提示和选项交替使用列表样式', async () => {
    const loaded = ref(false)
    const wrapper = mount(defineComponent(() => () => h('div', { style: { width: '12rem' } }, [
        h(TreeSelect, { nodes: loaded.value ? options : [], dropdownClass: 'w-72' }),
    ])))
    onTestFinished(() => wrapper.unmount())
    const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const panel = page.getByRole('dialog')
    await expect.element(panel).toBeVisible()
    const expectFit = (role: 'tree' | 'status') => {
        const region = panel.element().querySelector<HTMLElement>(`[role="${role}"]`)!
        expect(panel.element().querySelectorAll('.w-72')).toHaveLength(1)
        expect(region.classList.contains('w-72')).toBe(true)
        expect(region.offsetWidth).toBeLessThanOrEqual(panel.element().clientWidth)
        expect(panel.element().scrollWidth).toBeLessThanOrEqual(panel.element().clientWidth)
    }
    expectFit('status')
    loaded.value = true
    await expect.element(page.getByRole('treeitem').first()).toBeVisible()
    expectFit('tree')
    await userEvent.keyboard('{Escape}')
})
