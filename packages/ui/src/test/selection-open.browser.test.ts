import { expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref, type Component } from 'vue'
import { mount } from './browser-mount'
import Cascader from '@/components/cascader/Cascader.vue'
import Combobox from '@/components/combobox/Combobox.vue'
import Select from '@/components/select/Select.vue'
import TreeSelect from '@/components/tree-select/TreeSelect.vue'
import TreeView from '@/components/tree-view/TreeView.vue'
import '../../dist/styles.css'

const items = [{ value: 'draft', id: 'draft', label: '草稿' }]
const selectors = [
    { name: 'Select', component: Select, options: { options: items } },
    { name: 'Combobox', component: Combobox, options: { options: items } },
    { name: 'TreeSelect', component: TreeSelect, options: { nodes: items } },
    { name: 'Cascader', component: Cascader, options: { options: items } },
]

function mountSelector(component: Component, options: Record<string, unknown>, initialOpen?: boolean) {
    const disabled = ref(false)
    const controlled = ref(initialOpen)
    const updateOpen = vi.fn()
    const updateValue = vi.fn()
    const wrapper = mount(defineComponent(() => () => h(component, {
        ...options,
        disabled: disabled.value,
        ...(controlled.value === undefined ? {} : { open: controlled.value }),
        'onUpdate:open': updateOpen,
        'onUpdate:modelValue': updateValue,
    })))
    onTestFinished(() => wrapper.unmount())
    const trigger = wrapper.element.matches('[role="combobox"]') ? wrapper.element : wrapper.element.querySelector('[role="combobox"]')
    return { trigger: trigger as HTMLButtonElement, disabled, controlled, updateOpen, updateValue }
}

it.each(selectors)('$name 取消后立即释放旧选项，回车重新打开并保留原值', async ({ component, options }) => {
    const { trigger, updateValue } = mountSelector(component, options)
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const currentItem = () => document.querySelector<HTMLElement>('[role="treeitem"], [role="option"]')
    await expect.poll(currentItem).not.toBeNull()
    const item = currentItem()!
    const panel = item.closest<HTMLElement>('[data-dismissable-layer]')!
    await Promise.all(panel.getAnimations().map(animation => animation.finished))
    const bounds = item.getBoundingClientRect()
    await userEvent.keyboard('{Escape}')
    await new Promise(requestAnimationFrame)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
    expect(item.contains(hit)).toBe(false)
    expect(panel.contains(document.activeElement)).toBe(false)
    await expect.element(trigger).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect.element(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(updateValue).not.toHaveBeenCalled()
})

it.each(selectors)('$name 展开后禁用会关闭一次，恢复可用后由用户重新打开', async ({ component, options }) => {
    const { trigger, disabled, updateOpen, updateValue } = mountSelector(component, options)
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
    disabled.value = true
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
    await expect.poll(() => updateOpen.mock.calls).toEqual([[true], [false]])
    disabled.value = false
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(updateValue).not.toHaveBeenCalled()
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
    expect(updateOpen.mock.calls).toEqual([[true], [false], [true]])
})

it.each(selectors)('$name 受控面板等待父级确认关闭，期间保留原值', async ({ component, options }) => {
    const { trigger, disabled, controlled, updateOpen, updateValue } = mountSelector(component, options, true)
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
    disabled.value = true
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
    disabled.value = false
    await nextTick()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    expect(updateOpen.mock.calls).toEqual([[false]])
    controlled.value = false
    await nextTick()
    controlled.value = true
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
    expect(updateValue).not.toHaveBeenCalled()
    expect(updateOpen.mock.calls).toEqual([[false]])
})

const searchableSelectors = selectors.filter(({ component }) => component === Combobox || component === TreeSelect)

it.each(searchableSelectors)('$name 方向键打开时保留当前值，关闭后焦点回到触发器', async ({ component, options }) => {
    const { trigger, updateOpen, updateValue } = mountSelector(component, options)
    trigger.focus()
    for (const key of ['ArrowDown', 'ArrowUp']) {
        await userEvent.keyboard(`{${key}}`)
        await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
        await expect.poll(() => document.activeElement).not.toBe(trigger)
        await userEvent.keyboard('{Escape}')
        await expect.poll(() => document.activeElement).toBe(trigger)
    }
    expect(updateValue).not.toHaveBeenCalled()
    expect(updateOpen.mock.calls).toEqual([[true], [false], [true], [false]])
})

it.each(selectors)(
    '$name 受控触发器只处理可用的展开按键',
    async ({ component, options }) => {
        const { trigger, updateOpen, disabled } = mountSelector(component, options, false)
        const press = (init: KeyboardEventInit) => trigger.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'ArrowDown', bubbles: true, cancelable: true, ...init,
        }))
        for (const init of [{ isComposing: true }, { ctrlKey: true }, { shiftKey: true }, { metaKey: true }, { altKey: true, key: 'ArrowUp' }]) {
            expect(press(init)).toBe(true)
        }
        expect(updateOpen).not.toHaveBeenCalled()
        expect(press({ altKey: true })).toBe(false)
        await nextTick()
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
        disabled.value = true
        await nextTick()
        expect(press({})).toBe(true)
        expect(updateOpen.mock.calls).toEqual([[true]])
    },
)

it.each(['Delete', 'Backspace'])('Select 只在触发器收到独立的 %s 时清除', async key => {
    const updateValue = vi.fn()
    const wrapper = mount(Select, { props: {
        modelValue: 'draft',
        clearable: true,
        options: items,
        'onUpdate:modelValue': updateValue,
    } })
    onTestFinished(() => wrapper.unmount())
    const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
    expect(trigger.type).toBe('button')
    trigger.focus()
    const onKey = vi.fn()
    wrapper.element.addEventListener('keydown', onKey)
    for (const init of [{ isComposing: true }, { ctrlKey: true }, { shiftKey: true }, { metaKey: true }, { altKey: true }, undefined]) {
        const event = new KeyboardEvent('keydown', { key, ...init, bubbles: true, cancelable: true })
        if (!init) event.preventDefault()
        trigger.dispatchEvent(event)
        expect(onKey).toHaveBeenLastCalledWith(event)
        expect(event.defaultPrevented).toBe(!init)
        expect(updateValue).not.toHaveBeenCalled()
    }
    await userEvent.keyboard(`{${key}}`)
    expect(updateValue).toHaveBeenCalledExactlyOnceWith(undefined)
    expect(document.activeElement).toBe(trigger)
})

const treeControls = [
    { name: 'TreeSelect', component: TreeSelect },
    { name: 'TreeView', component: TreeView },
    { name: 'Cascader', component: Cascader },
]

it.each(treeControls)('$name 为输入法和外部快捷键保留焦点与选中值', async ({ component }) => {
    const choices = [...items, { id: 'ready', value: 'ready', label: '就绪' }]
    const cascader = component === Cascader
    const update = vi.fn()
    const wrapper = mount(component, { props: {
        ...(cascader ? { options: choices } : { nodes: choices }),
        modelValue: cascader ? ['draft'] : 'draft',
        'onUpdate:modelValue': update,
    } })
    onTestFinished(() => wrapper.unmount())
    const button = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')
    function checkReservedKeys(element: HTMLElement) {
        for (const key of ['Enter', ' ', 'ArrowDown', 'ArrowRight']) {
            for (const init of [{ isComposing: true }, { shiftKey: true }, { ctrlKey: true }, { metaKey: true }, undefined]) {
                const event = new KeyboardEvent('keydown', { key, ...init, bubbles: true, cancelable: true })
                const claimed = init === undefined
                if (claimed) event.preventDefault()
                element.dispatchEvent(event)
                expect(event.defaultPrevented).toBe(claimed)
                expect(document.activeElement).toBe(element)
                expect(update).not.toHaveBeenCalled()
            }
        }
    }
    if (component !== TreeView) {
        button!.focus()
        checkReservedKeys(button!)
        await nextTick()
        expect(button!.getAttribute('aria-expanded')).toBe('false')
        await userEvent.keyboard('{Enter}')
    }
    const first = cascader ? button! : document.querySelector<HTMLElement>('[role="treeitem"]')!
    first.focus()
    const current = first.getAttribute('aria-activedescendant')
    checkReservedKeys(first)
    await nextTick()
    expect(first.getAttribute('aria-activedescendant')).toBe(current)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(update).toHaveBeenCalledExactlyOnceWith(cascader ? ['ready'] : 'ready')
})

it('Select 使用 defaultOpen 初始化，用户关闭后保持关闭', async () => {
    const { trigger, updateOpen } = mountSelector(Select, { options: items, defaultOpen: true })
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('true')
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
    expect(updateOpen.mock.calls).toEqual([[false]])
})
