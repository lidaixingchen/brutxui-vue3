import { expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { mount } from '@/test/browser-mount'
import TreeSelectNode from '@/components/tree-select/TreeSelectNode.vue'
import TreeViewNode from '@/components/tree-view/TreeViewNode.vue'
import '../../dist/styles.css'

it.each([
    { name: 'TreeViewNode', component: TreeViewNode, props: { isFirstRoot: true } },
    { name: 'TreeSelectNode', component: TreeSelectNode, props: { selectedIds: new Set<string>(), focusedId: 'root' } },
])('$name 独立挂载时子分支的图标和展开键跟随所在区域的方向', async ({ component, props }) => {
    const onToggle = vi.fn()
    const host = document.body.appendChild(document.createElement('div'))
    host.setAttribute('role', 'tree')
    host.style.direction = 'rtl'
    const wrapper = mount(component, { attachTo: host, props: {
        ...props,
        node: { id: 'root', label: '目录', children: [
            { id: 'branch', label: '资料', children: [{ id: 'leaf', label: '合同' }] },
        ] },
        expandedIds: new Set(['root']),
        onToggle,
    } })
    try {
        const branch = host.querySelector<HTMLElement>('[data-tree-node-id="branch"]')!
        const arrow = branch.firstElementChild!.firstElementChild!
        branch.focus()
        await userEvent.keyboard('{ArrowLeft}')
        expect(onToggle).toHaveBeenCalledWith('branch')
        await expect.poll(() => getComputedStyle(arrow).rotate).toBe('180deg')
        host.style.direction = 'ltr'
        await userEvent.keyboard('{ArrowRight}')
        expect(onToggle).toHaveBeenCalledTimes(2)
        await expect.poll(() => getComputedStyle(arrow).rotate).toBe('none')
    } finally {
        wrapper.unmount()
        host.remove()
    }
})
