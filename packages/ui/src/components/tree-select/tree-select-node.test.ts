import { mount } from '@vue/test-utils'
import { TreeSelectNode } from './index'

describe('TreeSelectNode', () => {
    it('禁用父项阻止按下取得焦点，同时保留可用子项的聚焦与选择', async () => {
        const child = { id: 'child', label: '明细' }
        const parent = { id: 'parent', label: '分组', disabled: true, children: [child] }
        const wrapper = mount(TreeSelectNode, {
            props: {
                node: parent, focusedId: child.id,
                selectedIds: new Set<string>(), expandedIds: new Set([parent.id]),
            },
        })
        try {
            const press = (target: Element) => target.dispatchEvent(new MouseEvent('mousedown', { cancelable: true, bubbles: true }))
            expect(wrapper.attributes('aria-disabled')).toBe('true')
            expect(press(wrapper.element)).toBe(false)
            await wrapper.trigger('focus')
            await wrapper.get('[data-tree-label]').trigger('click')
            expect(wrapper.emitted('focus')).toBeUndefined()
            expect(wrapper.emitted('toggle')).toBeUndefined()

            const item = wrapper.get('[role="group"] > [role="treeitem"]')
            expect(press(item.element)).toBe(true)
            await item.trigger('focus')
            await item.get('[data-tree-label]').trigger('click')
            expect(wrapper.emitted('focus')).toEqual([[child.id]])
            expect(wrapper.emitted('select')).toEqual([[child]])
        } finally {
            wrapper.unmount()
        }
    })

    it('expands its own children and forwards leaf selection when mounted independently', async () => {
        const leaf = { id: 'design', label: 'Design' }
        const root = { id: 'projects', label: 'Projects', children: [leaf] }
        const wrapper = mount(TreeSelectNode, {
            props: { node: root, selectedIds: new Set([leaf.id]), expandedIds: new Set<string>() },
        })

        expect(wrapper.attributes('aria-expanded')).toBe('false')
        expect(wrapper.find('[role="group"]').exists()).toBe(false)
        await wrapper.trigger('keydown', { key: 'ArrowRight' })
        expect(wrapper.emitted('toggle')).toEqual([[root.id]])

        await wrapper.setProps({ expandedIds: new Set([root.id]) })
        const child = wrapper.get('[role="group"] > [role="treeitem"]')
        expect(wrapper.attributes('aria-expanded')).toBe('true')
        expect(child.text()).toBe(leaf.label)
        expect(child.attributes('aria-selected')).toBe('true')
        await child.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('select')).toEqual([[leaf]])

        wrapper.unmount()
    })
})
