import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import SelectTestFixture from '@/test/fixtures/SelectTestFixture.vue'
import { mount } from '@/test/browser-mount'
import Select from './Select.vue'
import type { SelectOption } from './types'
import '../../../dist/styles.css'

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
                h(Select, { options: [{ value: 'apple', label: 'Apple' }] }),
            ]),
        }), { attachTo: host! })
        try {
            const trigger = wrapper.element.querySelector<HTMLButtonElement>('[role="combobox"]')!
            const initial = trigger.getBoundingClientRect()
            const edge = { x: initial.right - 1, y: initial.top + initial.height / 2 }

            await userEvent.hover(trigger)
            await Promise.all(trigger.getAnimations({ subtree: true }).map(animation => animation.finished))
            expect(trigger.getBoundingClientRect().right).toBeLessThan(initial.right)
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
})

describe('Select 动态选项分组', () => {
    let mounted: ReturnType<typeof mount> | undefined

    afterEach(() => {
        mounted?.unmount()
        mounted = undefined
    })

    it('替换选项后按原有顺序显示各组，并可选择与对象原型属性同名的分组选项', async () => {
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
            .toEqual(['二号部门', '十号部门', '构造部门', '原型部门', '工具部门'])
        await expect.element(page.getByRole('group', { name: '构造' })).toBeVisible()
        await expect.element(page.getByRole('option', { name: '构造部门' })).toHaveAttribute('aria-selected', 'true')
        expect(update).not.toHaveBeenCalled()

        await userEvent.click(page.getByRole('option', { name: '原型部门' }))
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
