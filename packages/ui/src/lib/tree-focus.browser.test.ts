import { expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import TreeSelect from '@/components/tree-select/TreeSelect.vue'
import TreeView from '@/components/tree-view/TreeView.vue'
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

const itemCount = 32
const nodes = Array.from({ length: itemCount }, (_, index) => ({ id: String(index), label: `项目 ${index}` }))

it.each(['TreeSelect', 'TreeView'])('%s 点击禁用行时保留当前焦点，方向键继续访问可用项', async kind => {
    const items = [nodes[0], { ...nodes[1], disabled: true }, nodes[2]]
    const onSelect = vi.fn()
    const wrapper = kind === 'TreeSelect'
        ? mount(TreeSelect, { props: { nodes: items, onSelect } })
        : mount(TreeView, { props: { nodes: items, onSelect } })
    try {
        if (kind === 'TreeSelect') {
            wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!.focus()
            await userEvent.keyboard('{Enter}')
        }
        const tree = page.getByRole('tree')
        await expect.element(tree).toBeVisible()
        const [first, disabled, last] = tree.element().querySelectorAll<HTMLElement>('[role="treeitem"]')
        if (kind === 'TreeSelect') {
            const search = page.getByRole('textbox')
            await expect.element(search).toHaveFocus()
            await userEvent.click(disabled, { force: true })
            expect(document.activeElement).toBe(search.element())
            await userEvent.keyboard('{ArrowDown}')
        } else {
            first.focus()
        }
        await expect.element(first).toHaveFocus()
        await userEvent.click(disabled, { force: true })
        expect(document.activeElement).toBe(first)
        expect(onSelect).not.toHaveBeenCalled()
        await userEvent.keyboard('{ArrowDown}')
        await expect.element(last).toHaveFocus()
        await userEvent.click(first)
        expect(onSelect).toHaveBeenCalledTimes(1)
    } finally {
        wrapper.unmount()
    }
})

it.each(['TreeSelect', 'TreeView'])('%s 键盘滚动后仅高亮焦点行，鼠标再次移动时恢复悬停', async kind => {
    const wrapper = kind === 'TreeSelect'
        ? mount(TreeSelect, { props: { nodes, searchable: false } })
        : mount(TreeView, { props: { nodes } })
    try {
        if (kind === 'TreeSelect') {
            const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
            trigger.focus()
            await userEvent.keyboard('{Enter}')
        }
        const tree = page.getByRole('tree')
        await expect.element(tree).toBeVisible()
        const root = tree.element() as HTMLElement
        Object.assign(root.style, { height: '10rem', overflow: 'auto' })
        const rows = root.querySelectorAll<HTMLElement>('[role="treeitem"]')
        const highlighted = () => root.querySelector('[data-highlighted]')?.closest('[role="treeitem"]')
        rows[0].focus()
        await userEvent.hover(rows[1])
        await expect.poll(highlighted).toBe(rows[1])
        await userEvent.keyboard('{Home}')
        expect(highlighted()).toBe(rows[0])
        await userEvent.keyboard('{ArrowDown}{ArrowDown}')
        expect(document.activeElement).toBe(rows[2])
        expect(highlighted()).toBe(rows[2])
        await userEvent.hover(rows[1], { position: { x: rows[1].clientWidth / 4, y: rows[1].clientHeight / 2 } })
        await expect.poll(highlighted).toBe(rows[1])
        await userEvent.keyboard('{End}')
        const last = rows[itemCount - 1]
        expect(document.activeElement).toBe(last)
        await expect.poll(() => root.scrollTop).toBeGreaterThan(0)
        await new Promise(requestAnimationFrame)
        expect(highlighted()).toBe(last)
        await userEvent.keyboard('{Escape}')
    } finally {
        wrapper.unmount()
    }
})

it('树选择器搜索结果在静止指针下更新时高亮首个命中项', async () => {
    const wrapper = mount(TreeSelect, { props: { nodes } })
    try {
        const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
        trigger.focus()
        await userEvent.keyboard('{Enter}')
        const search = page.getByRole('textbox')
        await expect.element(search).toHaveFocus()
        const tree = page.getByRole('tree').element()
        await userEvent.hover(tree.querySelectorAll<HTMLElement>('[role="treeitem"]')[1])
        await userEvent.keyboard('2')
        const first = tree.querySelector<HTMLElement>('[role="treeitem"]')!
        expect(first.dataset.treeNodeId).toBe('2')
        await new Promise(requestAnimationFrame)
        expect(tree.querySelector('[data-highlighted]')?.closest('[role="treeitem"]')).toBe(first)
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(first)
        await userEvent.keyboard('{Escape}')
    } finally {
        wrapper.unmount()
    }
})

it.each([true, false])('键盘打开的树选择器优先高亮首行，搜索框 %s', async searchable => {
    const wrapper = mount(TreeSelect, { props: { nodes, searchable } })
    try {
        const trigger = wrapper.element.querySelector<HTMLElement>('[role="combobox"]')!
        trigger.focus()
        await userEvent.keyboard('{Enter}')
        const tree = page.getByRole('tree')
        await expect.element(tree).toBeVisible()
        const [first, second] = tree.element().querySelectorAll<HTMLElement>('[role="treeitem"]')
        await expect.element(searchable ? page.getByRole('textbox') : first).toHaveFocus()
        const row = second.querySelector<HTMLElement>(':scope > div')!
        const bounds = row.getBoundingClientRect()
        const pointer = { pointerType: 'mouse', clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 }
        row.dispatchEvent(new PointerEvent('pointerenter', pointer))
        row.dispatchEvent(new PointerEvent('pointermove', { ...pointer, bubbles: true }))
        await new Promise(requestAnimationFrame)
        expect(first.firstElementChild!.hasAttribute('data-highlighted')).toBe(true)
        await userEvent.hover(second, { position: { x: second.clientWidth / 4, y: second.clientHeight / 2 } })
        await expect.element(row).toHaveAttribute('data-highlighted')
        await userEvent.keyboard('{Escape}')
    } finally {
        wrapper.unmount()
    }
})
