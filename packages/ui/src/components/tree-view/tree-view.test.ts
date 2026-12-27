import { computeAccessibleName } from 'dom-accessibility-api'
import { flushPromises, mount } from '@vue/test-utils'
import { computed, defineComponent, h, nextTick, ref } from 'vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import TreeView from './TreeView.vue'
import TreeViewNode from './TreeViewNode.vue'
import { getAllDescendantIds, getCheckState, getCheckStateMap, moveNode } from './tree-view-utils'
import type { CheckState, TreeNode } from './types'

const localeProvide = { [LOCALE_INJECTION_KEY]: en }

const sampleNodes: TreeNode[] = [
    {
        id: 'src',
        label: 'src',
        children: [
            { id: 'main.ts', label: 'main.ts' },
            { id: 'utils.ts', label: 'utils.ts' },
        ],
    },
    {
        id: 'package.json',
        label: 'package.json',
    },
]

const deepNodes: TreeNode[] = [
    {
        id: 'root',
        label: 'root',
        children: [
            {
                id: 'level1',
                label: 'level1',
                children: [
                    { id: 'level2', label: 'level2' },
                ],
            },
        ],
    },
]

const emptyExpandedIds: Set<string> = new Set()
const emptyCheckedIds: Set<string> = new Set()
const TREE_CHECK_STATE_SCALE_NODE_COUNT: number = 2_048

describe('TreeView', () => {
    it('renders with role="tree"', () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes },
            global: { provide: localeProvide },
        })
        expect(wrapper.attributes('role')).toBe('tree')
    })

    it('renders nodes', () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes },
            global: { provide: localeProvide },
        })
        const items = wrapper.findAll('[role="treeitem"]')
        expect(items.length).toBeGreaterThanOrEqual(2)
        expect(wrapper.text()).toContain('src')
        expect(wrapper.text()).toContain('package.json')
    })

    it('applies custom class', () => {
        const wrapper = mount(TreeView, {
            props: { nodes: [], class: 'custom-tree' },
            global: { provide: localeProvide },
        })
        expect(wrapper.classes()).toContain('custom-tree')
        expect(wrapper.classes()).toContain('grid')
        const content = wrapper.get('[class~="@container/tree"]')
        expect(content.classes()).toContain('flex')
        expect(content.classes()).toContain('flex-col')
    })

    it('emits select event and update:modelValue', async () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes },
            global: { provide: localeProvide },
        })
        const treeItems = wrapper.findAll('[role="treeitem"]')
        await treeItems[treeItems.length - 1].find('div').trigger('click')
        expect(wrapper.emitted('select')).toBeTruthy()
        expect(wrapper.emitted('select')![0][0]).toEqual(
            expect.objectContaining({ id: 'package.json' })
        )
        expect(wrapper.emitted('update:modelValue')).toBeTruthy()
        expect(wrapper.emitted('update:modelValue')![0][0]).toBe('package.json')
    })

    it('has aria-label="File tree"', () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes },
            global: { provide: localeProvide },
        })
        expect(wrapper.attributes('aria-label')).toBe('File tree')
    })

    it('emits expand and update:expanded when clicking a branch node', async () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes },
            global: { provide: localeProvide },
        })
        const srcNode = wrapper.findAll('[role="treeitem"]')[0]
        await srcNode.find('div').trigger('click')

        expect(wrapper.emitted('expand')).toBeTruthy()
        expect(wrapper.emitted('expand')![0]).toEqual(['src', true])
        expect(wrapper.emitted('update:expanded')).toBeTruthy()
        expect(wrapper.emitted('update:expanded')![0][0]).toEqual(['src'])
    })

    it('collapses an expanded node when clicked again', async () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes, defaultExpanded: ['src'] },
            global: { provide: localeProvide },
        })
        const srcNode = wrapper.findAll('[role="treeitem"]')[0]
        await srcNode.find('div').trigger('click')

        const expandEvents = wrapper.emitted('expand')!
        expect(expandEvents[0]).toEqual(['src', false])
        expect(wrapper.emitted('update:expanded')![0][0]).toEqual([])
    })

    it('reports each expansion when two clicks occur before the next render', async () => {
        const events: unknown[][] = []
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                onExpand: (id, expanded) => { events.push(['expand', id, expanded]) },
                'onUpdate:expanded': ids => { events.push(['update:expanded', ids]) },
            },
            global: { provide: localeProvide },
        })
        const branch = wrapper.get<HTMLElement>('[role="treeitem"] > div').element

        branch.click()
        branch.click()
        const expected = [
            ['expand', 'src', true], ['update:expanded', ['src']],
            ['expand', 'src', false], ['update:expanded', []],
        ]
        expect(events).toEqual(expected)
        await nextTick()
        expect(events).toEqual(expected)
    })

    it('expands nodes with defaultExpanded prop', () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes, defaultExpanded: ['src'] },
            global: { provide: localeProvide },
        })
        // When src is expanded, children should be visible
        const items = wrapper.findAll('[role="treeitem"]')
        expect(items.length).toBe(4) // src + main.ts + utils.ts + package.json
    })

    it('defaultExpanded is non-controlled initial value: changes do not override user expansion', async () => {
        // defaultExpanded 语义为非受控初始值，仅在初始化时生效。
        // 用户手动展开节点后，父组件传入新的 defaultExpanded 数组不应覆盖用户展开状态。
        // 若需受控同步，应使用 v-model:expanded。
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes, defaultExpanded: [] },
            global: { provide: localeProvide },
        })
        expect(wrapper.findAll('[role="treeitem"]').length).toBe(2)

        // 用户手动展开 src
        const srcNode = wrapper.findAll('[role="treeitem"]')[0]
        await srcNode.find('div').trigger('click')
        expect(wrapper.findAll('[role="treeitem"]').length).toBe(4)

        // 父组件传入新的 defaultExpanded（即使内容不同），不应覆盖用户展开
        await wrapper.setProps({ defaultExpanded: ['nonexistent'] } as Record<string, unknown>)
        await nextTick()
        // src 仍应展开（用户手动展开的状态保留）
        expect(wrapper.findAll('[role="treeitem"]').length).toBe(4)
    })

    it('renders empty tree', () => {
        const wrapper = mount(TreeView, {
            props: { nodes: [] },
            global: { provide: localeProvide },
        })
        expect(wrapper.findAll('[role="treeitem"]').length).toBe(0)
        expect(wrapper.attributes('role')).toBe('tree')
    })
})

describe('TreeView - Keyboard Navigation', () => {
    function createTreeWithFocus() {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                defaultExpanded: ['src'],
            },
            global: { provide: localeProvide },
            attachTo: document.body,
        })
        return wrapper
    }

    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('focuses first item via Home key', async () => {
        const wrapper = createTreeWithFocus()
        const items = wrapper.findAll('[role="treeitem"]')
        // Focus the last item first
        await items[items.length - 1].trigger('keydown', { key: 'Home' })

        // The first item should receive focus
        const firstItem = items[0].element as HTMLElement
        expect(document.activeElement).toBe(firstItem)
    })

    it('focuses last item via End key', async () => {
        const wrapper = createTreeWithFocus()
        const items = wrapper.findAll('[role="treeitem"]')
        // Focus the first item first
        ;(items[0].element as HTMLElement).focus()
        await items[0].trigger('keydown', { key: 'End' })

        const lastItem = items[items.length - 1].element as HTMLElement
        expect(document.activeElement).toBe(lastItem)
    })

    it('focuses next item via ArrowDown', async () => {
        const wrapper = createTreeWithFocus()
        const items = wrapper.findAll('[role="treeitem"]')
        ;(items[0].element as HTMLElement).focus()
        await items[0].trigger('keydown', { key: 'ArrowDown' })

        const secondItem = items[1].element as HTMLElement
        expect(document.activeElement).toBe(secondItem)
    })

    it('focuses previous item via ArrowUp', async () => {
        const wrapper = createTreeWithFocus()
        const items = wrapper.findAll('[role="treeitem"]')
        ;(items[1].element as HTMLElement).focus()
        await items[1].trigger('keydown', { key: 'ArrowUp' })

        const firstItem = items[0].element as HTMLElement
        expect(document.activeElement).toBe(firstItem)
    })

    it('focuses parent via ArrowLeft on a leaf node', async () => {
        const wrapper = createTreeWithFocus()
        const items = wrapper.findAll('[role="treeitem"]')
        // Focus on main.ts (child of src)
        ;(items[1].element as HTMLElement).focus()
        await items[1].trigger('keydown', { key: 'ArrowLeft' })

        // Should focus parent (src)
        const parentNode = items[0].element as HTMLElement
        expect(document.activeElement).toBe(parentNode)
    })

    it('collapses expanded node via ArrowLeft', async () => {
        const wrapper = createTreeWithFocus()
        const items = wrapper.findAll('[role="treeitem"]')
        // src is expanded, focus on src
        ;(items[0].element as HTMLElement).focus()
        await items[0].trigger('keydown', { key: 'ArrowLeft' })

        expect(wrapper.emitted('expand')).toBeTruthy()
        expect(wrapper.emitted('expand')![0]).toEqual(['src', false])
    })

    it('expands collapsed node via ArrowRight', async () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes, defaultExpanded: [] },
            global: { provide: localeProvide },
            attachTo: document.body,
        })
        const items = wrapper.findAll('[role="treeitem"]')
        ;(items[0].element as HTMLElement).focus()
        await items[0].trigger('keydown', { key: 'ArrowRight' })

        expect(wrapper.emitted('expand')).toBeTruthy()
        expect(wrapper.emitted('expand')![0]).toEqual(['src', true])
    })

    it('focuses first child via ArrowRight on expanded node', async () => {
        const wrapper = createTreeWithFocus()
        const items = wrapper.findAll('[role="treeitem"]')
        // src is expanded, focus on src
        ;(items[0].element as HTMLElement).focus()
        await items[0].trigger('keydown', { key: 'ArrowRight' })

        // Should focus first child (main.ts)
        const firstChild = items[1].element as HTMLElement
        expect(document.activeElement).toBe(firstChild)
    })

    it('skips a disabled first child and continues through visible items', async () => {
        const nodes: TreeNode[] = [
            {
                id: 'branch',
                label: 'Branch',
                children: [
                    { id: 'blocked', label: 'Blocked child', disabled: true },
                    { id: 'ready', label: 'Ready child' },
                ],
            },
            { id: 'tail', label: 'Tail' },
        ]
        const wrapper = mount(TreeView, {
            props: { nodes, defaultExpanded: ['branch'] },
            global: { provide: localeProvide },
            attachTo: document.body,
        })
        let branch = wrapper.findAll('[role="treeitem"]')[0]
        const blocked = wrapper.findAll('[role="treeitem"]')
            .find((item) => item.text().trim() === 'Blocked child')!
        ;(blocked.element as HTMLElement).focus()
        await blocked.trigger('keydown', { key: 'ArrowDown' })
        const readyAfterBlocked = wrapper.findAll('[role="treeitem"]')
            .find((item) => item.text().trim() === 'Ready child')!
        expect(document.activeElement).toBe(readyAfterBlocked.element)

        ;(branch.element as HTMLElement).focus()
        await branch.trigger('keydown', { key: 'ArrowLeft' })
        await branch.trigger('keydown', { key: 'ArrowRight' })
        await nextTick()
        branch = wrapper.findAll('[role="treeitem"]')[0]
        await branch.trigger('keydown', { key: 'ArrowRight' })

        const ready = wrapper.findAll('[role="treeitem"]')
            .find((item) => item.text().trim() === 'Ready child')!
        expect(document.activeElement).toBe(ready.element)

        await ready.trigger('keydown', { key: 'ArrowDown' })
        const tail = wrapper.findAll('[role="treeitem"]')
            .find((item) => item.text().includes('Tail'))!
        expect(document.activeElement).toBe(tail.element)
    })

    it('advances from a focused node that becomes disabled in visible order', async () => {
        const nodes = ref<TreeNode[]>([
            {
                id: 'branch',
                label: 'Branch',
                children: [{ id: 'ready', label: 'Ready child' }],
            },
            { id: 'tail', label: 'Tail' },
        ])
        const wrapper = mount(TreeView, {
            props: { nodes: nodes.value, defaultExpanded: ['branch'] },
            global: { provide: localeProvide },
            attachTo: document.body,
        })
        const ready = wrapper.findAll('[role="treeitem"]')
            .find((item) => item.text().trim() === 'Ready child')!
        ;(ready.element as HTMLElement).focus()

        const updatedNodes: TreeNode[] = [
            { ...nodes.value[0]!, children: [{ ...nodes.value[0]!.children![0]!, disabled: true }] },
            nodes.value[1]!,
        ]
        await wrapper.setProps({ nodes: updatedNodes })
        await nextTick()
        const focusedReady = wrapper.findAll('[role="treeitem"]')
            .find((item) => item.text().trim() === 'Ready child')!
        expect(focusedReady.attributes('aria-disabled')).toBe('true')
        expect(document.activeElement).toBe(focusedReady.element)

        await focusedReady.trigger('keydown', { key: 'ArrowDown' })
        const tail = wrapper.findAll('[role="treeitem"]')
            .find((item) => item.text().includes('Tail'))!
        expect(document.activeElement).toBe(tail.element)
    })

    it('keeps focus and selection stable when navigation keys reach an empty tree', async () => {
        const wrapper = mount(TreeView, {
            props: { nodes: [] },
            attrs: { tabindex: -1 },
            global: { provide: localeProvide },
            attachTo: document.body,
        })
        const tree = wrapper.get<HTMLElement>('[role="tree"]')
        tree.element.focus()
        expect(document.activeElement).toBe(tree.element)

        for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'Enter', ' ']) {
            const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
            tree.element.dispatchEvent(event)
            await nextTick()

            expect(document.activeElement).toBe(tree.element)
            expect(event.defaultPrevented).toBe(false)
        }

        expect(tree.findAll('[role="treeitem"]')).toHaveLength(0)
        for (const event of ['select', 'expand', 'check', 'update:modelValue', 'update:expanded', 'update:checkedIds']) {
            expect(wrapper.emitted(event)).toBeUndefined()
        }
        wrapper.unmount()
    })
})

describe('TreeViewNode', () => {
    it('renders label', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
        })
        expect(wrapper.text()).toContain('file.ts')
    })

    it('shows folder icon for non-leaf node', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'main.ts', label: 'main.ts' }] },
                expandedIds: emptyExpandedIds,
            },
        })
        expect(wrapper.attributes('aria-expanded')).toBe('false')
        const chevron = wrapper.find('.rotate-90')
        expect(chevron.exists()).toBe(false)
    })

    it('shows file icon for leaf node', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'readme.md', label: 'readme.md' },
                expandedIds: emptyExpandedIds,
            },
        })
        expect(wrapper.attributes('aria-selected')).toBe('false')
        expect(wrapper.attributes('aria-expanded')).toBeUndefined()
    })

    it('keeps the single-selection marker visible when selected', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectedId: 'file.ts',
            },
        })
        const inner = wrapper.find('[role="treeitem"] > div')
        const selectionSlot = inner.element.lastElementChild as HTMLElement
        expect(wrapper.attributes('aria-selected')).toBe('true')
        expect(selectionSlot.getAttribute('aria-hidden')).toBe('true')
        expect(selectionSlot.querySelector('svg')).not.toBeNull()
    })

    it('keeps an empty single-selection marker slot when unselected', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectedId: 'other.ts',
            },
        })
        const inner = wrapper.find('[role="treeitem"] > div')
        const selectionSlot = inner.element.lastElementChild as HTMLElement
        expect(wrapper.attributes('aria-selected')).toBe('false')
        expect(selectionSlot.getAttribute('aria-hidden')).toBe('true')
        expect(selectionSlot.childElementCount).toBe(0)
    })

    it('keeps selection separate from the focused current node', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: [
                    { id: 'selected', label: 'Selected' },
                    { id: 'current', label: 'Current' },
                ],
                modelValue: 'selected',
            },
            global: { provide: localeProvide },
            attachTo: document.body,
        })
        const items = wrapper.findAll('[role="treeitem"]')
        const selected = items[0]
        const current = items[1]
        ;(current.element as HTMLElement).focus()
        await nextTick()

        const selectedRow = selected.find('div')
        const currentRow = current.find('div')
        expect(selected.attributes('aria-selected')).toBe('true')
        expect(selectedRow.attributes('data-highlighted')).toBeUndefined()
        expect((selectedRow.element.lastElementChild as HTMLElement).querySelector('svg')).not.toBeNull()
        expect(current.attributes('aria-selected')).toBe('false')
        expect(currentRow.attributes('data-highlighted')).toBe('')
        expect((currentRow.element.lastElementChild as HTMLElement).childElementCount).toBe(0)

        await selectedRow.trigger('pointerenter')
        expect(selectedRow.attributes('data-highlighted')).toBe('')
        expect(currentRow.attributes('data-highlighted')).toBeUndefined()
        expect((selectedRow.element.lastElementChild as HTMLElement).querySelector('svg')).not.toBeNull()

        await selectedRow.trigger('pointerleave')
        expect(currentRow.attributes('data-highlighted')).toBe('')
        wrapper.unmount()
    })

    it('has role="treeitem"', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
        })
        expect(wrapper.attributes('role')).toBe('treeitem')
    })

    it('sets aria-expanded when expanded', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: new Set(['src']),
            },
        })
        expect(wrapper.attributes('aria-expanded')).toBe('true')
    })

    it('rotates chevron when expanded', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: new Set(['src']),
            },
        })
        const chevron = wrapper.find('.rotate-90')
        expect(chevron.exists()).toBe(true)
    })

    it('树项和对应复选框都以该项的可见文字命名，改名后同步更新', async () => {
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes, selectionMode: 'checkbox', defaultExpanded: ['src'] },
            global: { provide: localeProvide },
        })
        function names() {
            return wrapper.findAll('[role="treeitem"]').map(item => [
                computeAccessibleName(item.element),
                computeAccessibleName(item.get('[role="checkbox"]').element),
            ])
        }
        expect(names()).toEqual(['src', 'main.ts', 'utils.ts', 'package.json'].map(label => [label, label]))
        await wrapper.setProps({ nodes: [{ ...sampleNodes[0], label: 'Source' }] })
        expect(names()[0]).toEqual(['Source', 'Source'])
        wrapper.unmount()
    })

    it('分支仅在展开时引用存在的子组', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: emptyExpandedIds,
            },
        })
        expect(wrapper.attributes('aria-controls')).toBeUndefined()
        await wrapper.setProps({ expandedIds: new Set(['src']) })
        expect(wrapper.attributes('aria-controls')).toBe(wrapper.get('[role="group"]').attributes('id'))
        await wrapper.setProps({ expandedIds: emptyExpandedIds })
        expect(wrapper.attributes('aria-controls')).toBeUndefined()
    })

    it('does not set aria-controls for leaf node', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
        })
        expect(wrapper.attributes('aria-controls')).toBeUndefined()
    })

    it('sets tabindex=0 when isFirstRoot and no selection', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                isFirstRoot: true,
            },
        })
        expect(wrapper.attributes('tabindex')).toBe('0')
    })

    it('sets tabindex=-1 when not selected and not first root', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                isFirstRoot: false,
            },
        })
        expect(wrapper.attributes('tabindex')).toBe('-1')
    })

    it('applies depth-based indent style', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                depth: 2,
            },
        })
        const inner = wrapper.find('[role="treeitem"] > div')
        expect((inner.element as HTMLElement).style.paddingInlineStart).toContain('44px')
    })

    it('applies base indent when depth=0', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                depth: 0,
            },
        })
        const inner = wrapper.find('[role="treeitem"] > div')
        expect((inner.element as HTMLElement).style.paddingInlineStart).toContain('4px')
    })

    it('renders children when expanded', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }, { id: 'b.ts', label: 'b.ts' }] },
                expandedIds: new Set(['src']),
            },
        })
        const group = wrapper.find('[role="group"]')
        expect(group.exists()).toBe(true)
        const children = group.findAll('[role="treeitem"]')
        expect(children.length).toBe(2)
    })

    it('does not render children when collapsed', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: emptyExpandedIds,
            },
        })
        const group = wrapper.find('[role="group"]')
        expect(group.exists()).toBe(false)
    })

    it('emits toggle when clicking a branch node', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: emptyExpandedIds,
            },
        })
        await wrapper.find('[role="treeitem"] > div').trigger('click')
        expect(wrapper.emitted('toggle')).toBeTruthy()
        expect(wrapper.emitted('toggle')![0]).toEqual(['src'])
        expect(wrapper.emitted('select')).toBeTruthy()
    })

    it('emits select but not toggle when clicking a leaf node', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
        })
        await wrapper.find('[role="treeitem"] > div').trigger('click')
        expect(wrapper.emitted('select')).toBeTruthy()
        expect(wrapper.emitted('toggle')).toBeFalsy()
    })

    it('does not emit when clicking a disabled node', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                disabled: true,
            },
        })
        await wrapper.find('[role="treeitem"] > div').trigger('click')
        expect(wrapper.emitted('select')).toBeFalsy()
        expect(wrapper.emitted('toggle')).toBeFalsy()
    })

    it('exposes focus method and nodeId', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
            attachTo: document.body,
        })
        expect(wrapper.vm.nodeId).toBe('file.ts')
        expect(typeof wrapper.vm.focus).toBe('function')
    })

    it('focus method focuses the treeitem element', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
            attachTo: document.body,
        })
        ;(wrapper.vm as unknown as { focus: () => void }).focus()
        await nextTick()
        expect(document.activeElement).toBe(wrapper.find('[role="treeitem"]').element)
    })
})

describe('TreeViewNode - Keyboard Navigation', () => {
    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('selects leaf node on Space key in single mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: ' ' })
        expect(wrapper.emitted('select')).toBeTruthy()
        expect(wrapper.emitted('select')![0][0]).toEqual(
            expect.objectContaining({ id: 'file.ts' })
        )
    })

    it('toggles and selects branch on Space key in single mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: ' ' })
        expect(wrapper.emitted('toggle')).toBeTruthy()
        expect(wrapper.emitted('toggle')![0]).toEqual(['src'])
        expect(wrapper.emitted('select')).toBeTruthy()
    })

    it('emits check on Enter key in checkbox mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: emptyCheckedIds,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('check')).toBeTruthy()
    })

    it('does not emit check on Enter when disabled in checkbox mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: emptyCheckedIds,
                disabled: true,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('check')).toBeFalsy()
    })

    it('does not emit check on Space when disabled in checkbox mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: emptyCheckedIds,
                disabled: true,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: ' ' })
        expect(wrapper.emitted('check')).toBeFalsy()
    })

    it('selects leaf on Enter key in single mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('select')).toBeTruthy()
        expect(wrapper.emitted('toggle')).toBeFalsy()
    })

    it('toggles and selects branch on Enter key in single mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('toggle')).toBeTruthy()
        expect(wrapper.emitted('select')).toBeTruthy()
    })

    it('expands collapsed node via ArrowRight and selects', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'ArrowRight' })
        expect(wrapper.emitted('toggle')).toBeTruthy()
        expect(wrapper.emitted('toggle')![0]).toEqual(['src'])
        expect(wrapper.emitted('select')).toBeTruthy()
    })

    it('emits focus-first-child via ArrowRight on expanded node', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: new Set(['src']),
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'ArrowRight' })
        expect(wrapper.emitted('focus-first-child')).toBeTruthy()
        expect(wrapper.emitted('toggle')).toBeFalsy()
    })

    it('collapses expanded node via ArrowLeft', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: new Set(['src']),
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'ArrowLeft' })
        expect(wrapper.emitted('toggle')).toBeTruthy()
        expect(wrapper.emitted('toggle')![0]).toEqual(['src'])
        expect(wrapper.emitted('select')).toBeTruthy()
    })

    it('emits focus-parent via ArrowLeft on collapsed non-leaf node', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'src', label: 'src', children: [{ id: 'a.ts', label: 'a.ts' }] },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'ArrowLeft' })
        expect(wrapper.emitted('focus-parent')).toBeTruthy()
        expect(wrapper.emitted('toggle')).toBeFalsy()
    })

    it('emits focus-parent via ArrowLeft on leaf node', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'ArrowLeft' })
        expect(wrapper.emitted('focus-parent')).toBeTruthy()
    })

    it('emits focus-prev on ArrowUp', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'ArrowUp' })
        expect(wrapper.emitted('focus-prev')).toBeTruthy()
    })

    it('emits focus-next on ArrowDown', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'ArrowDown' })
        expect(wrapper.emitted('focus-next')).toBeTruthy()
    })

    it('emits focus-first on Home', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'Home' })
        expect(wrapper.emitted('focus-first')).toBeTruthy()
    })

    it('emits focus-last on End', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: 'End' })
        expect(wrapper.emitted('focus-last')).toBeTruthy()
    })

    it('ignores Space/Enter bubbled from a child element', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        // 事件从子元素（label span）冒泡上来，Space 是子控件消费的按键，treeitem 不应二次处理
        const child = wrapper.find('[data-tree-label]')
        await child.trigger('keydown', { key: ' ' })
        expect(wrapper.emitted('select')).toBeFalsy()
    })

    it('still navigates when nav keys bubble from a child element', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
            },
            attachTo: document.body,
        })
        // 导航键子控件不消费，冒泡到 treeitem 后应继续生效（不被无差别拦截吞掉）
        const child = wrapper.find('[data-tree-label]')
        await child.trigger('keydown', { key: 'ArrowDown' })
        expect(wrapper.emitted('focus-next')).toBeTruthy()
    })
})

describe('TreeView checkbox mode', () => {
    it('renders Checkbox components in checkbox mode', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
            },
            global: { provide: localeProvide },
        })
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        expect(checkboxes.length).toBeGreaterThan(0)
    })

    it('does not render Checkbox in single mode', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'single',
                defaultExpanded: ['src'],
            },
            global: { provide: localeProvide },
        })
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        expect(checkboxes.length).toBe(0)
    })

    it('emits update:checkedIds with all descendant ids when checking a parent', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: [],
            },
            global: { provide: localeProvide },
        })
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        const srcCheckbox = checkboxes[0]
        await srcCheckbox.vm.$emit('update:checked', true)

        const emitted = wrapper.emitted('update:checkedIds')
        expect(emitted).toBeTruthy()
        const newIds = emitted![0][0] as string[]
        expect(newIds).toEqual(expect.arrayContaining(['src', 'main.ts', 'utils.ts']))
        expect(newIds.length).toBe(3)
    })

    it('emits update:checkedIds removing all descendant ids when unchecking', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: ['src', 'main.ts', 'utils.ts'],
            },
            global: {
                provide: localeProvide,
            },
        })
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        const srcCheckbox = checkboxes[0]
        await srcCheckbox.vm.$emit('update:checked', false)

        const emitted = wrapper.emitted('update:checkedIds')
        expect(emitted).toBeTruthy()
        const newIds = emitted![0][0] as string[]
        expect(newIds).toEqual([])
    })

    it('cascades only through checkable nodes and preserves externally checked disabled nodes', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: [{
                    id: 'root',
                    label: 'Root',
                    children: [
                        { id: 'enabled', label: 'Enabled' },
                        { id: 'disabled', label: 'Disabled', disabled: true },
                    ],
                }],
                selectionMode: 'checkbox',
                defaultExpanded: ['root'],
                checkedIds: ['disabled'],
            },
            global: { provide: localeProvide },
        })

        const root = wrapper.findAll('[role="treeitem"]')[0]
        const disabled = wrapper.findAll('[role="treeitem"]')[2]
        expect(root.attributes('aria-checked')).toBe('false')
        expect(disabled.attributes('aria-checked')).toBe('true')

        const rootCheckbox = wrapper.findAllComponents({ name: 'Checkbox' })[0]
        await rootCheckbox.vm.$emit('update:checked', true)

        const emitted = wrapper.emitted('update:checkedIds')
        expect(emitted).toBeTruthy()
        expect(emitted![0][0]).toEqual(['disabled', 'root', 'enabled'])

        await wrapper.setProps({ checkedIds: emitted![0][0] as string[] })
        expect(root.attributes('aria-checked')).toBe('true')
        await rootCheckbox.vm.$emit('update:checked', false)

        expect(wrapper.emitted('update:checkedIds')![1][0]).toEqual(['disabled'])
    })

    it('emits check event with checked flag', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: [],
            },
            global: { provide: localeProvide },
        })
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        await checkboxes[0].vm.$emit('update:checked', true)

        const checkEvents = wrapper.emitted('check')
        expect(checkEvents).toBeTruthy()
        const [node, checked] = checkEvents![0] as [TreeNode, boolean]
        expect(node.id).toBe('src')
        expect(checked).toBe(true)
    })

    it('shows indeterminate state when partial descendants are checked', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: ['main.ts'],
            },
            global: { provide: localeProvide },
        })
        const treeItems = wrapper.findAll('[role="treeitem"]')
        const srcItem = treeItems[0]
        expect(srcItem.attributes('aria-checked')).toBe('mixed')
    })

    it('shows checked state when all descendants are checked', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: ['src', 'main.ts', 'utils.ts'],
            },
            global: { provide: localeProvide },
        })
        const treeItems = wrapper.findAll('[role="treeitem"]')
        const srcItem = treeItems[0]
        expect(srcItem.attributes('aria-checked')).toBe('true')
    })

    it('shows unchecked state when no descendants are checked', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: [],
            },
            global: { provide: localeProvide },
        })
        const treeItems = wrapper.findAll('[role="treeitem"]')
        const srcItem = treeItems[0]
        expect(srcItem.attributes('aria-checked')).toBe('false')
    })

    it('does not set aria-checked in single mode', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'single',
                defaultExpanded: ['src'],
            },
            global: { provide: localeProvide },
        })
        const treeItems = wrapper.findAll('[role="treeitem"]')
        expect(treeItems[0].attributes('aria-checked')).toBeUndefined()
    })

    it('does not toggle when node is disabled', async () => {
        const disabledNodes: TreeNode[] = [
            {
                id: 'src',
                label: 'src',
                disabled: true,
                children: [{ id: 'main.ts', label: 'main.ts' }],
            },
        ]
        const wrapper = mount(TreeView, {
            props: {
                nodes: disabledNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: [],
            },
            global: { provide: localeProvide },
        })
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        await checkboxes[0].vm.$emit('update:checked', true)

        expect(wrapper.emitted('update:checkedIds')).toBeFalsy()
        expect(wrapper.emitted('check')).toBeFalsy()
    })

    it('reflects externally updated checkedIds', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: [],
            },
            global: { provide: localeProvide },
        })
        const treeItems = wrapper.findAll('[role="treeitem"]')
        expect(treeItems[0].attributes('aria-checked')).toBe('false')

        await wrapper.setProps({ checkedIds: ['src', 'main.ts', 'utils.ts'] } as Record<string, unknown>)
        const updatedItems = wrapper.findAll('[role="treeitem"]')
        expect(updatedItems[0].attributes('aria-checked')).toBe('true')
    })

    it('toggles only target subtree when checking a leaf', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: [],
            },
            global: { provide: localeProvide },
        })
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        const mainTsCheckbox = checkboxes[1]
        await mainTsCheckbox.vm.$emit('update:checked', true)

        const emitted = wrapper.emitted('update:checkedIds')
        expect(emitted).toBeTruthy()
        const newIds = emitted![0][0] as string[]
        expect(newIds).toEqual(['main.ts'])
    })

    it('逐项勾满时同步祖先，取消任一项时清除路径上的全选标记', async () => {
        const ids = ['main.ts', 'unrelated']
        const wrapper = mount(TreeView, {
            props: {
                nodes: [{ id: 'root', label: 'root', children: [sampleNodes[0]!] }, sampleNodes[1]!],
                selectionMode: 'checkbox', defaultExpanded: ['root', 'src'], checkedIds: ids,
            },
        })
        const leaf = wrapper.get('[data-tree-node-id="utils.ts"]')
        const root = wrapper.get('[data-tree-node-id="root"]')
        const src = wrapper.get('[data-tree-node-id="src"]')
        await leaf.trigger('keydown', { key: ' ' })
        const checked = wrapper.emitted('update:checkedIds')![0][0] as string[]
        expect(checked).toEqual(['main.ts', 'unrelated', 'utils.ts', 'src', 'root'])
        expect(ids).toEqual(['main.ts', 'unrelated'])
        await wrapper.setProps({ checkedIds: checked })
        expect(root.attributes('aria-checked')).toBe('true')
        expect(src.attributes('aria-checked')).toBe('true')
        await leaf.trigger('keydown', { key: 'Enter' })
        const remaining = wrapper.emitted('update:checkedIds')![1][0] as string[]
        expect(remaining).toEqual(ids)
        await wrapper.setProps({ checkedIds: remaining })
        expect(src.attributes('aria-checked')).toBe('mixed')
        expect(root.attributes('aria-checked')).toBe('mixed')
        await wrapper.get('[data-tree-node-id="main.ts"]').trigger('keydown', { key: ' ' })
        expect(wrapper.emitted('update:checkedIds')![2][0]).toEqual(['unrelated'])
    })

    it('跨过禁用分支同步可用祖先，保留禁用项与其他分支的勾选值', async () => {
        const nodes = [{
            id: 'a', label: 'A', children: [
                { id: 'locked', label: 'Locked', disabled: true, children: [
                    { id: 'x', label: 'X' }, { id: 'y', label: 'Y', disabled: true },
                ] },
                { id: 'z', label: 'Z', disabled: true },
            ],
        }, { id: 'b', label: 'B', children: [{ id: 't', label: 'T' }] }]
        const ids = ['locked', 'z', 't']
        const wrapper = mount(TreeView, {
            props: {
                nodes, selectionMode: 'checkbox', defaultExpanded: ['a', 'locked'], checkedIds: ids,
            },
        })
        const leaf = wrapper.get('[data-tree-node-id="x"]')
        await leaf.trigger('keydown', { key: 'Enter' })
        const next = wrapper.emitted('update:checkedIds')![0][0] as string[]
        expect(next).toEqual([...ids, 'x', 'a'])
        await wrapper.setProps({ checkedIds: next })
        await leaf.trigger('keydown', { key: 'Enter' })
        expect(wrapper.emitted('update:checkedIds')![1][0]).toEqual(ids)
    })

    it('unchecks from indeterminate state', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: sampleNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['src'],
                checkedIds: ['main.ts'],
            },
            global: { provide: localeProvide },
        })
        // src is indeterminate, clicking should uncheck all
        const checkboxes = wrapper.findAllComponents({ name: 'Checkbox' })
        await checkboxes[0].vm.$emit('update:checked', false)

        const emitted = wrapper.emitted('update:checkedIds')
        expect(emitted).toBeTruthy()
        const newIds = emitted![0][0] as string[]
        expect(newIds).toEqual([])
    })
})

describe('TreeViewNode checkbox mode', () => {
    it('computes checked state from checkedIds', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: new Set<string>(['file.ts']),
            },
        })
        expect(wrapper.attributes('aria-checked')).toBe('true')
    })

    it('computes indeterminate state from partial descendant coverage', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: {
                    id: 'src',
                    label: 'src',
                    children: [{ id: 'a.ts', label: 'a.ts' }, { id: 'b.ts', label: 'b.ts' }],
                },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: new Set<string>(['a.ts']),
            },
        })
        expect(wrapper.attributes('aria-checked')).toBe('mixed')
    })

    it('renders Checkbox only in checkbox mode', () => {
        const singleWrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'single',
                checkedIds: emptyCheckedIds,
            },
        })
        expect(singleWrapper.findComponent({ name: 'Checkbox' }).exists()).toBe(false)

        const checkboxWrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: emptyCheckedIds,
            },
        })
        expect(checkboxWrapper.findComponent({ name: 'Checkbox' }).exists()).toBe(true)
    })

    it('emits check on Space key in checkbox mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: emptyCheckedIds,
            },
            attachTo: document.body,
        })
        await wrapper.trigger('keydown', { key: ' ' })
        const checkEvents = wrapper.emitted('check')
        expect(checkEvents).toBeTruthy()
    })

    it('keeps the standalone checkbox tabbable and emits check when clicked', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: emptyCheckedIds,
            },
        })
        const checkbox = wrapper.get<HTMLButtonElement>('[role="checkbox"]')
        expect(checkbox.element.tabIndex).toBe(0)
        await checkbox.trigger('click')
        expect(wrapper.emitted('check')).toEqual([[{ id: 'file.ts', label: 'file.ts' }]])
        expect(wrapper.emitted('select')).toBeFalsy()
        expect(wrapper.emitted('toggle')).toBeFalsy()
    })

    it('still emits select when clicking row label in checkbox mode', async () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectionMode: 'checkbox',
                checkedIds: emptyCheckedIds,
            },
        })
        const rowLabel = wrapper.find('[data-tree-label]')
        await rowLabel.trigger('click')
        expect(wrapper.emitted('select')).toBeTruthy()
    })

    it('sets aria-disabled when disabled prop is true', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                disabled: true,
            },
        })
        expect(wrapper.attributes('aria-disabled')).toBe('true')
    })

    it('keeps disabled roots out of the tab sequence', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: [
                    { id: 'disabled', label: 'Disabled', disabled: true },
                    { id: 'enabled', label: 'Enabled' },
                ],
            },
            global: { provide: localeProvide },
        })
        const items = wrapper.findAll('[role="treeitem"]')

        expect(items[0].attributes('tabindex')).toBe('-1')
        expect(items[1].attributes('tabindex')).toBe('0')
    })

    it('sets tabindex=0 on selected node', () => {
        const wrapper = mount(TreeViewNode, {
            props: {
                node: { id: 'file.ts', label: 'file.ts' },
                expandedIds: emptyExpandedIds,
                selectedId: 'file.ts',
            },
        })
        expect(wrapper.attributes('tabindex')).toBe('0')
    })
})

describe('TreeView - Deep nesting', () => {
    it('renders deeply nested nodes when expanded', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: deepNodes,
                defaultExpanded: ['root', 'level1'],
            },
            global: { provide: localeProvide },
        })
        const items = wrapper.findAll('[role="treeitem"]')
        expect(items.length).toBe(3)
        expect(wrapper.text()).toContain('root')
        expect(wrapper.text()).toContain('level1')
        expect(wrapper.text()).toContain('level2')
    })

    it('check state propagates through deep nesting', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: deepNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['root', 'level1'],
                checkedIds: ['level1', 'level2'],
            },
            global: { provide: localeProvide },
        })
        const items = wrapper.findAll('[role="treeitem"]')
        // level1 should be checked (itself and child level2)
        expect(items[1].attributes('aria-checked')).toBe('true')
        // root should be indeterminate (level1+level2 checked but root itself is not)
        expect(items[0].attributes('aria-checked')).toBe('mixed')
    })

    it('check state all checked through deep nesting', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: deepNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['root', 'level1'],
                checkedIds: ['root', 'level1', 'level2'],
            },
            global: { provide: localeProvide },
        })
        const items = wrapper.findAll('[role="treeitem"]')
        expect(items[0].attributes('aria-checked')).toBe('true')
        expect(items[1].attributes('aria-checked')).toBe('true')
        expect(items[2].attributes('aria-checked')).toBe('true')
    })

    it('indeterminate state propagates up through deep nesting', () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: deepNodes,
                selectionMode: 'checkbox',
                defaultExpanded: ['root', 'level1'],
                checkedIds: ['level2'],
            },
            global: { provide: localeProvide },
        })
        const items = wrapper.findAll('[role="treeitem"]')
        // level2 is a leaf and checked
        expect(items[2].attributes('aria-checked')).toBe('true')
        // level1 has descendantIds=['level1','level2'], only level2 is checked => indeterminate
        expect(items[1].attributes('aria-checked')).toBe('mixed')
        // root is also indeterminate
        expect(items[0].attributes('aria-checked')).toBe('mixed')
    })
})

describe('tree-view-utils', () => {
    describe('getAllDescendantIds', () => {
        it('returns only the node id for a leaf', () => {
            const node: TreeNode = { id: 'a', label: 'a' }
            expect(getAllDescendantIds(node)).toEqual(['a'])
        })

        it('returns the node id and all descendant ids', () => {
            const node: TreeNode = {
                id: 'root',
                label: 'root',
                children: [
                    { id: 'child1', label: 'child1' },
                    {
                        id: 'child2',
                        label: 'child2',
                        children: [
                            { id: 'grandchild', label: 'grandchild' },
                        ],
                    },
                ],
            }
            const result = getAllDescendantIds(node)
            expect(result).toEqual(['root', 'child1', 'child2', 'grandchild'])
        })
    })

    describe('getCheckState', () => {
        const node: TreeNode = {
            id: 'parent',
            label: 'parent',
            children: [
                { id: 'child1', label: 'child1' },
                { id: 'child2', label: 'child2' },
            ],
        }

        it('returns unchecked when no ids are checked', () => {
            expect(getCheckState(node, new Set())).toBe('unchecked')
        })

        it('returns checked when all ids are checked', () => {
            const checked = new Set(['parent', 'child1', 'child2'])
            expect(getCheckState(node, checked)).toBe('checked')
        })

        it('returns indeterminate when some ids are checked', () => {
            const checked = new Set(['child1'])
            expect(getCheckState(node, checked)).toBe('indeterminate')
        })

        it('returns checked for a leaf when its id is checked', () => {
            const leaf: TreeNode = { id: 'leaf', label: 'leaf' }
            expect(getCheckState(leaf, new Set(['leaf']))).toBe('checked')
        })

        it('returns unchecked for a leaf when its id is not checked', () => {
            const leaf: TreeNode = { id: 'leaf', label: 'leaf' }
            expect(getCheckState(leaf, new Set())).toBe('unchecked')
        })

        it('does not count checked disabled descendants in the parent state', () => {
            const node: TreeNode = {
                id: 'root',
                label: 'Root',
                children: [
                    { id: 'disabled', label: 'Disabled', disabled: true },
                    { id: 'child', label: 'Child' },
                ],
            }

            expect(getCheckState(node, new Set(['disabled']))).toBe('unchecked')
        })
    })

    describe('getCheckStateMap', () => {
        it('excludes disabled nodes from parent states and preserves their own state', () => {
            const nodes: TreeNode[] = [
                {
                    id: 'root',
                    label: 'Root',
                    children: [
                        { id: 'disabled', label: 'Disabled', disabled: true },
                        { id: 'child', label: 'Child' },
                    ],
                },
            ]
            const checkedIds: ReadonlySet<string> = new Set(['disabled'])

            const states: ReadonlyMap<string, CheckState> = getCheckStateMap(nodes, checkedIds)

            expect(states.get('root')).toBe('unchecked')
            expect(states.get('disabled')).toBe('checked')
            expect(states.get('child')).toBe('unchecked')
        })

        it('tracks nested children added in place', () => {
            const nodes = ref<TreeNode[]>([{ id: 'root', label: 'Root' }])
            const checkedIds: ReadonlySet<string> = new Set(['root'])
            const states = computed<ReadonlyMap<string, CheckState>>(
                () => getCheckStateMap(nodes.value, checkedIds),
            )

            expect(states.value.get('root')).toBe('checked')
            nodes.value[0]!.children = [{ id: 'child', label: 'Child' }]

            expect(states.value.get('root')).toBe('indeterminate')
        })

        it('reads links linearly for a deep tree without recursion', () => {
            const nodes: TreeNode[] = []
            for (let index = 0; index < TREE_CHECK_STATE_SCALE_NODE_COUNT; index += 1) {
                nodes.push({
                    id: `node-${index}`,
                    label: `Node ${index}`,
                })
            }
            let childReadCount: number = 0

            for (let index = 0; index < TREE_CHECK_STATE_SCALE_NODE_COUNT; index += 1) {
                const child: TreeNode | undefined = nodes[index + 1]
                const children: TreeNode[] = child ? [child] : []
                Object.defineProperty(nodes[index]!, 'children', {
                    configurable: true,
                    get: (): TreeNode[] => {
                        childReadCount += 1
                        return children
                    },
                })
            }

            const checkedIds: ReadonlySet<string> = new Set(['node-0'])
            const states: ReadonlyMap<string, CheckState> = getCheckStateMap([nodes[0]!], checkedIds)

            expect(states.size).toBe(TREE_CHECK_STATE_SCALE_NODE_COUNT)
            expect(states.get('node-0')).toBe('indeterminate')
            expect(states.get(`node-${TREE_CHECK_STATE_SCALE_NODE_COUNT - 1}`)).toBe('unchecked')
            expect(childReadCount).toBeLessThanOrEqual(TREE_CHECK_STATE_SCALE_NODE_COUNT * 2)
        })
    })

    describe('moveNode', () => {
        it('moves a node before another node', () => {
            const tree: TreeNode[] = [
                { id: '1', label: '1' },
                { id: '2', label: '2' },
            ]
            const result = moveNode(tree, '2', '1', 'before')
            expect(result.map(n => n.id)).toEqual(['2', '1'])
        })

        it('moves a node after another node', () => {
            const tree: TreeNode[] = [
                { id: '1', label: '1' },
                { id: '2', label: '2' },
            ]
            const result = moveNode(tree, '1', '2', 'after')
            expect(result.map(n => n.id)).toEqual(['2', '1'])
        })

        it('moves a node inner to another node', () => {
            const tree: TreeNode[] = [
                { id: '1', label: '1' },
                { id: '2', label: '2' },
            ]
            const result = moveNode(tree, '2', '1', 'inner')
            expect(result[0].children).toHaveLength(1)
            expect(result[0].children![0].id).toBe('2')
            expect(result).toHaveLength(1)
        })

        it('refuses to move if target is same as source', () => {
            const tree: TreeNode[] = [{ id: '1', label: '1' }]
            const result = moveNode(tree, '1', '1', 'inner')
            expect(result).toBe(tree)
        })

        it('refuses to move to a descendant of itself', () => {
            const tree: TreeNode[] = [
                {
                    id: '1',
                    label: '1',
                    children: [{ id: '2', label: '2' }],
                },
            ]
            const result = moveNode(tree, '1', '2', 'inner')
            expect(result).toBe(tree)
        })

        it('extracts and moves a nested child node', () => {
            const tree: TreeNode[] = [
                {
                    id: '1',
                    label: '1',
                    children: [
                        { id: '2', label: '2' },
                        { id: '3', label: '3' },
                    ],
                },
                { id: '4', label: '4' },
            ]
            const result = moveNode(tree, '2', '4', 'after')

            expect(result.map(n => n.id)).toEqual(['1', '4', '2'])
            const node1 = result.find(n => n.id === '1')!
            expect(node1.children!.map(c => c.id)).toEqual(['3'])

            // 原树不被修改（不可变更新语义，深拷贝生效）
            const originalNode1 = tree.find(n => n.id === '1')!
            expect(originalNode1.children!.map(c => c.id)).toEqual(['2', '3'])
        })

        it('moves a nested child node inner into another node', () => {
            const tree: TreeNode[] = [
                {
                    id: '1',
                    label: '1',
                    children: [{ id: '2', label: '2' }],
                },
                { id: '3', label: '3' },
            ]
            const result = moveNode(tree, '2', '3', 'inner')

            expect(result.map(n => n.id)).toEqual(['1', '3'])
            const node1 = result.find(n => n.id === '1')!
            // 唯一子节点被拖走后 children 清空为空数组（非 undefined）
            expect(node1.children).toEqual([])
            const node3 = result.find(n => n.id === '3')!
            expect(node3.children!.map(c => c.id)).toEqual(['2'])
        })
    })
})

describe('TreeView - Drag and Drop', () => {
    it('shows placement feedback and commits only for a target outside the dragged subtree', async () => {
        const child = { id: 'child', label: 'Child' }
        const folder = { id: 'folder', label: 'Folder', children: [child] }
        const peer = { id: 'peer', label: 'Peer' }
        const wrapper = mount(TreeView, {
            props: { nodes: [folder, peer], defaultExpanded: ['folder'], draggable: true },
            global: { provide: localeProvide },
        })
        const [source, descendant, target] = wrapper.findAll('[draggable="true"]')

        await source.trigger('dragstart')
        await target.trigger('dragover')
        expect(target.classes()).toContain('bg-brutal-overlay-subtle')
        await descendant.trigger('dragover')
        expect(descendant.classes()).not.toContain('bg-brutal-overlay-subtle')
        expect(target.classes()).not.toContain('bg-brutal-overlay-subtle')
        await descendant.trigger('drop')
        expect(wrapper.emitted('node-drag-over')).toHaveLength(1)
        expect(wrapper.emitted('node-drop')).toBeUndefined()
        expect(wrapper.emitted('update:nodes')).toBeUndefined()

        await target.trigger('dragover')
        await target.trigger('drop')
        expect(wrapper.emitted('node-drop')).toEqual([[expect.any(Event), expect.objectContaining(peer), 'inner']])
        expect(wrapper.emitted('update:nodes')).toEqual([[[{ ...peer, children: [folder], isLeaf: false }]]])
    })

    it('按节点权限标记拖动来源，拖动中撤销权限会清除放置提示', async () => {
        const allowed = ref(true)
        const wrapper = mount(TreeView, { props: {
            nodes: [{ id: 'a', label: '来源' }, { id: 'b', label: '目标' }],
            draggable: true,
            allowDrag: (node: TreeNode) => node.id === 'a' && allowed.value,
        } })
        const source = wrapper.get('[data-tree-node-id="a"] > div')
        const target = wrapper.get('[data-tree-node-id="b"] > div')
        expect(source.attributes('draggable')).toBe('true')
        expect(target.attributes('draggable')).toBe('false')
        await source.trigger('dragstart')
        await target.trigger('dragover')
        expect(target.classes()).toContain('bg-brutal-overlay-subtle')
        allowed.value = false
        await nextTick()
        expect(source.attributes('draggable')).toBe('false')
        expect(target.classes()).not.toContain('bg-brutal-overlay-subtle')
        await target.trigger('drop')
        expect(wrapper.emitted('update:nodes')).toBeUndefined()
    })

    it('等待目标分支加载完成后再接收节点，加载结果保留原有文件', async () => {
        let finish!: (nodes: TreeNode[]) => void
        const pending = new Promise<TreeNode[]>(resolve => { finish = resolve })
        const wrapper = mount(TreeView, { props: {
            nodes: [{ id: 'file', label: '文件', isLeaf: true }, { id: 'target', label: '目录', isLeaf: false }],
            draggable: true, lazy: true, load: () => pending, defaultExpanded: ['target'],
        } })
        const source = wrapper.get('[data-tree-node-id="file"] > div')
        const target = wrapper.get('[data-tree-node-id="target"] > div')
        await source.trigger('dragstart')
        await target.trigger('dragover')
        await target.trigger('drop')
        await source.trigger('dragend')
        finish([{ id: 'remote', label: '远端文件', isLeaf: true }])
        await flushPromises()
        expect(wrapper.find('[data-tree-node-id="file"]').exists()).toBe(true)
        expect(wrapper.emitted('node-drop')).toBeUndefined()
        expect(wrapper.find('[data-tree-node-id="remote"]').exists()).toBe(true)

        await target.trigger('click')
        await source.trigger('dragstart')
        await target.trigger('dragover')
        await target.trigger('drop')
        await flushPromises()
        expect(wrapper.emitted('node-drop')).toHaveLength(1)
        const branch = wrapper.get('[data-tree-node-id="target"]')
        expect(branch.attributes('aria-expanded')).toBe('true')
        expect(branch.find('[data-tree-node-id="file"]').exists()).toBe(true)
        expect(branch.find('[data-tree-node-id="remote"]').exists()).toBe(true)
    })

    it('checks the current allowDrop policy before committing a placement', async () => {
        let allowed = true
        const wrapper = mount(TreeView, {
            props: {
                nodes: [{ id: 'source', label: 'Source' }, { id: 'target', label: 'Target' }],
                draggable: true,
                allowDrop: () => allowed,
            },
            global: { provide: localeProvide },
        })
        const [source, target] = wrapper.findAll('[draggable="true"]')

        await source.trigger('dragstart')
        await target.trigger('dragover')
        expect(target.classes()).toContain('bg-brutal-overlay-subtle')
        allowed = false
        await target.trigger('drop')
        expect(target.classes()).not.toContain('bg-brutal-overlay-subtle')
        expect(wrapper.emitted('node-drop')).toBeUndefined()
        expect(wrapper.emitted('update:nodes')).toBeUndefined()
    })

    it('supports draggable props and triggers drag events', async () => {
        const tree: TreeNode[] = [
            { id: 'drag-node', label: 'Drag' },
            { id: 'drop-node', label: 'Drop' }
        ]
        
        const wrapper = mount(TreeView, {
            props: {
                nodes: tree,
                draggable: true,
            },
            global: { provide: localeProvide },
        })

        const nodes = wrapper.findAllComponents(TreeViewNode)
        const dragItem = nodes[0]
        const dropItem = nodes[1]

        await dragItem.find('[draggable="true"]').trigger('dragstart', { preventDefault: () => {} })
        expect(wrapper.emitted('node-drag-start')).toBeTruthy()

        await dropItem.find('[role="treeitem"] > div').trigger('dragover', { clientY: 10, preventDefault: () => {} })
        expect(wrapper.emitted('node-drag-over')).toBeTruthy()

        await dropItem.find('[role="treeitem"] > div').trigger('drop', { preventDefault: () => {} })
        expect(wrapper.emitted('node-drop')).toBeTruthy()
        expect(wrapper.emitted('update:nodes')).toBeTruthy()
    })
})

describe('TreeView - Lazy Loading', () => {
    function deferredLoad() {
        let resolve!: (children: TreeNode[]) => void
        let reject!: (error: Error) => void
        const promise = new Promise<TreeNode[]>((resolveLoad, rejectLoad) => {
            resolve = resolveLoad
            reject = rejectLoad
        })
        return { promise, resolve, reject }
    }

    function mountReloadableTree() {
        const older = deferredLoad()
        const latest = deferredLoad()
        const load = vi.fn<(node: TreeNode) => Promise<TreeNode[]>>()
            .mockReturnValueOnce(older.promise)
            .mockReturnValueOnce(latest.promise)
        const wrapper = mount(TreeView, {
            props: {
                nodes: [{ id: 'root', label: 'Root', isLeaf: false }],
                lazy: true,
                retryOnError: true,
                load,
            },
            global: { provide: localeProvide },
        })
        return { wrapper, load, older, latest }
    }

    it.each([true, false])('沿默认展开的可见路径加载异步子级（初始根为空：%s）', async (startsEmpty) => {
        const root: TreeNode = { id: 'root', label: 'Root', isLeaf: false }
        const rootRequest = deferredLoad()
        const childRequest = deferredLoad()
        const load = vi.fn((node: TreeNode) => node.id === 'root' ? rootRequest.promise : childRequest.promise)
        const wrapper = mount(TreeView, {
            props: {
                nodes: startsEmpty ? [] : [root],
                defaultExpanded: ['root', 'child', 'hidden'],
                lazy: true,
                load,
            },
            global: { provide: localeProvide },
        })
        try {
            if (startsEmpty) await wrapper.setProps({ nodes: [root] })
            expect(load.mock.calls.map(([node]) => node.id)).toEqual(['root'])
            rootRequest.resolve([
                { id: 'child', label: 'Child', isLeaf: false },
                { id: 'hidden', label: 'Hidden', isLeaf: false, hidden: true },
            ])
            await flushPromises()
            expect(load.mock.calls.map(([node]) => node.id)).toEqual(['root', 'child'])
            childRequest.resolve([{ id: 'leaf', label: 'Leaf', isLeaf: true }])
            await flushPromises()
            expect(wrapper.text()).toContain('Leaf')
            expect(load).toHaveBeenCalledTimes(2)
        } finally {
            wrapper.unmount()
        }
    })

    it('折叠期间到达的默认展开子级延至可见时加载，失败后等待用户重试', async () => {
        const rootRequest = deferredLoad()
        const childRequest = deferredLoad()
        const load = vi.fn((node: TreeNode) => node.id === 'root' ? rootRequest.promise : childRequest.promise)
        const wrapper = mount(TreeView, {
            props: {
                nodes: [{ id: 'root', label: 'Root', isLeaf: false }],
                defaultExpanded: ['root', 'child'],
                lazy: true,
                retryOnError: true,
                load,
            },
            global: { provide: localeProvide },
        })
        try {
            const rootRow = wrapper.get('[role="treeitem"] > div')
            await rootRow.trigger('click')
            rootRequest.resolve([{ id: 'child', label: 'Child', isLeaf: false }])
            await flushPromises()
            expect(load.mock.calls.map(([node]) => node.id)).toEqual(['root'])
            await rootRow.trigger('click')
            expect(load.mock.calls.map(([node]) => node.id)).toEqual(['root', 'child'])
            childRequest.reject(new Error('Child request failed'))
            await flushPromises()
            expect(load).toHaveBeenCalledTimes(2)
            load.mockResolvedValueOnce([{ id: 'retry-leaf', label: 'Retried Leaf', isLeaf: true }])
            await wrapper.get('button[title][aria-label]').trigger('click')
            await flushPromises()
            expect(load.mock.calls.map(([node]) => node.id)).toEqual(['root', 'child', 'child'])
            expect(wrapper.text()).toContain('Retried Leaf')
        } finally {
            wrapper.unmount()
        }
    })

    it('回写同一模型中的已加载子树清除组件写入的加载状态', async () => {
        const request = deferredLoad()
        const nodes = ref<TreeNode[]>([{ id: 'root', label: 'Root', isLeaf: false }])
        const write = vi.fn((value: TreeNode[]) => { nodes.value = value })
        const parent = mount({
            setup: () => () => h(TreeView, {
                nodes: nodes.value,
                defaultExpanded: ['root'],
                lazy: true,
                load: () => request.promise,
                'onUpdate:nodes': write,
            }),
        }, { global: { provide: localeProvide } })
        try {
            await nextTick()
            const node = nodes.value[0]!
            expect(node.loading).toBe(true)
            node.children = [{ id: 'supplied', label: 'Supplied Child', isLeaf: true }]
            node.loaded = true
            await nextTick()
            expect(node.loading).toBe(false)
            expect(parent.find('.lucide-loader-circle').exists()).toBe(false)
            request.resolve([{ id: 'stale', label: 'Stale Child', isLeaf: true }])
            await flushPromises()
            expect(parent.text()).toContain('Supplied Child')
            expect(parent.text()).not.toContain('Stale Child')
            expect(write).toHaveBeenCalledTimes(1)
        } finally {
            parent.unmount()
        }
    })

    it('loads the initially expanded branch on mount and reuses its request when it is reopened', async () => {
        const request = deferredLoad()
        const load = vi.fn(() => request.promise)
        const wrapper = mount(TreeView, {
            props: {
                nodes: [
                    { id: 'root', label: 'Root', isLeaf: false },
                    { id: 'ready', label: 'Ready', loaded: true, children: [{ id: 'existing', label: 'Existing Child', isLeaf: true }] },
                ],
                defaultExpanded: ['root', 'ready'],
                lazy: true,
                load,
            },
            global: { provide: localeProvide },
        })
        expect(load).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'root' }))
        await nextTick()
        const root = wrapper.find('[role="treeitem"]')
        expect(root.attributes('aria-expanded')).toBe('true')
        expect(root.find('.lucide-loader-circle').exists()).toBe(true)
        expect(wrapper.text()).toContain('Existing Child')
        expect(wrapper.emitted('expand')).toBeUndefined()

        await root.find('div').trigger('click')
        await root.find('div').trigger('click')
        expect(load).toHaveBeenCalledTimes(1)
        request.resolve([{ id: 'child', label: 'Loaded Child', isLeaf: true }])
        await flushPromises()
        expect(wrapper.text()).toContain('Loaded Child')
        expect(root.find('.lucide-loader-circle').exists()).toBe(false)
        wrapper.unmount()
    })

    it.each(['success', 'error'] as const)('keeps an authoritative loaded parent replacement after an old request ends in %s', async (outcome) => {
        const request = deferredLoad()
        const load = vi.fn(() => request.promise)
        const nodes = ref<TreeNode[]>([{ id: 'root', label: 'Root', isLeaf: false }])
        const onUpdate = vi.fn((updated: TreeNode[]) => { nodes.value = updated })
        const Parent = defineComponent({
            components: { TreeView },
            setup: () => ({ nodes, load, onUpdate }),
            template: '<TreeView :nodes="nodes" lazy retry-on-error :load="load" @update:nodes="onUpdate" />',
        })
        const wrapper = mount(Parent, { global: { provide: localeProvide } })

        try {
            await wrapper.find('[role="treeitem"] > div').trigger('click')
            expect(load).toHaveBeenCalledTimes(1)
            expect(onUpdate).toHaveBeenCalledTimes(1)
            if (outcome === 'success') request.resolve([{ id: 'old', label: 'Old Child', isLeaf: true }])
            nodes.value = [{
                id: 'root', label: 'New Root', loaded: true,
                children: [{ id: 'current', label: 'Current Child', isLeaf: true }],
            }]
            await nextTick()

            if (outcome === 'error') request.reject(new Error('Stale request failed'))
            await flushPromises()

            expect(wrapper.text()).toContain('Current Child')
            expect(wrapper.text()).not.toContain('Old Child')
            expect(wrapper.find('.lucide-loader-circle').exists()).toBe(false)
            expect(wrapper.find('button[title][aria-label]').exists()).toBe(false)
            expect(onUpdate).toHaveBeenCalledTimes(1)
            expect(nodes.value[0]?.children?.map(node => node.id)).toEqual(['current'])
        } finally {
            wrapper.unmount()
        }
    })

    it('shows branch chevron/icon and loads children on expand', async () => {
        const mockLoad = vi.fn().mockResolvedValue([
            { id: 'child', label: 'Child Node', isLeaf: true }
        ])
        const tree: TreeNode[] = [
            { id: 'lazy-root', label: 'Lazy Root' }
        ]
        const wrapper = mount(TreeView, {
            props: {
                nodes: tree,
                lazy: true,
                load: mockLoad,
            },
            global: { provide: localeProvide },
        })

        const node = wrapper.findComponent(TreeViewNode)
        expect(node.text()).toContain('Lazy Root')
        
        await node.find('[role="treeitem"] > div').trigger('click')
        
        expect(mockLoad).toHaveBeenCalledWith(expect.objectContaining({ id: 'lazy-root' }))
        
        await new Promise(resolve => setTimeout(resolve, 0))
        await nextTick()
        
        expect(wrapper.text()).toContain('Child Node')
    })

    it('updates checkbox summaries when lazy loading adds children', async () => {
        const mockLoad = vi.fn().mockResolvedValue([
            { id: 'child', label: 'Child Node', isLeaf: true },
        ])
        const wrapper = mount(TreeView, {
            props: {
                nodes: [{ id: 'lazy-root', label: 'Lazy Root' }],
                selectionMode: 'checkbox',
                checkedIds: ['lazy-root'],
                lazy: true,
                load: mockLoad,
            },
            global: { provide: localeProvide },
        })
        const root = wrapper.findComponent(TreeViewNode)

        expect(root.attributes('aria-checked')).toBe('true')
        await root.find('[role="treeitem"] > div').trigger('click')
        await flushPromises()
        await nextTick()

        expect(root.attributes('aria-checked')).toBe('mixed')
        expect(wrapper.findAll('[role="treeitem"]')).toHaveLength(2)
    })

    it('shows retry button on failure and retries loading', async () => {
        let callCount = 0
        const mockLoad = vi.fn().mockImplementation(() => {
            callCount++
            if (callCount === 1) {
                return Promise.reject(new Error('Load error'))
            }
            return Promise.resolve([{ id: 'child', label: 'Child Node', isLeaf: true }])
        })
        const tree: TreeNode[] = [
            { id: 'lazy-root', label: 'Lazy Root' }
        ]
        const wrapper = mount(TreeView, {
            props: {
                nodes: tree,
                lazy: true,
                load: mockLoad,
                retryOnError: true,
            },
            global: { provide: localeProvide },
        })

        const node = wrapper.findComponent(TreeViewNode)
        await node.find('[role="treeitem"] > div').trigger('click')
        
        await new Promise(resolve => setTimeout(resolve, 0))
        await nextTick()
        
        const retryBtn = node.find('button[title][aria-label]')
        expect(retryBtn.attributes('aria-label')).toBe('Reload Lazy Root')
        expect(retryBtn.attributes('title')).toBe('Reload Lazy Root')
        
        await retryBtn.trigger('click')
        
        await new Promise(resolve => setTimeout(resolve, 0))
        await nextTick()
        
        expect(wrapper.text()).toContain('Child Node')
        expect(node.find('button[title][aria-label]').exists()).toBe(false)
    })

    it.each(['older', 'latest'] as const)('commits the latest reload when the %s request resolves first', async (first) => {
        const { wrapper, load, older, latest } = mountReloadableTree()
        await wrapper.get('[role="treeitem"] > div').trigger('click')
        wrapper.vm.reloadNode('root')
        expect(load).toHaveBeenCalledTimes(2)
        const updatesBeforeResolution = wrapper.emitted('update:nodes')!.length
        const completions = {
            older: () => older.resolve([{ id: 'old-child', label: 'Old Child', isLeaf: true }]),
            latest: () => latest.resolve([{ id: 'new-child', label: 'New Child', isLeaf: true }]),
        }

        completions[first]()
        await flushPromises()
        expect(wrapper.text()).not.toContain('Old Child')
        expect(wrapper.find('.lucide-loader-circle').exists()).toBe(first === 'older')

        completions[first === 'older' ? 'latest' : 'older']()
        await flushPromises()
        expect(wrapper.text()).toContain('New Child')
        expect(wrapper.text()).not.toContain('Old Child')
        expect(wrapper.find('.lucide-loader-circle').exists()).toBe(false)
        expect(wrapper.emitted('update:nodes')).toHaveLength(updatesBeforeResolution + 1)
    })

    it('keeps a reload pending when the superseded request fails', async () => {
        const { wrapper, load, older, latest } = mountReloadableTree()
        const rootRow = wrapper.get('[role="treeitem"] > div')
        await rootRow.trigger('click')
        wrapper.vm.reloadNode('root')

        older.reject(new Error('Superseded request failed'))
        await flushPromises()
        expect(rootRow.find('button[title][aria-label]').exists()).toBe(false)
        expect(rootRow.find('.lucide-loader-circle').exists()).toBe(true)

        await rootRow.trigger('click')
        await rootRow.trigger('click')
        expect(load).toHaveBeenCalledTimes(2)

        latest.resolve([{ id: 'new-child', label: 'New Child', isLeaf: true }])
        await flushPromises()
        expect(wrapper.text()).toContain('New Child')
        expect(rootRow.find('button[title][aria-label]').exists()).toBe(false)
    })

    it('retries the latest failure after a superseded request resolves', async () => {
        const { wrapper, load, older, latest } = mountReloadableTree()
        const retry = deferredLoad()
        load.mockReturnValueOnce(retry.promise)
        const rootRow = wrapper.get('[role="treeitem"] > div')
        await rootRow.trigger('click')
        wrapper.vm.reloadNode('root')

        latest.reject(new Error('Current request failed'))
        await flushPromises()
        expect(rootRow.find('button[title][aria-label]').exists()).toBe(true)
        older.resolve([{ id: 'old-child', label: 'Old Child', isLeaf: true }])
        await flushPromises()
        expect(wrapper.text()).not.toContain('Old Child')

        await rootRow.get('button[title][aria-label]').trigger('click')
        expect(load).toHaveBeenCalledTimes(3)
        retry.resolve([{ id: 'retry-child', label: 'Retry Child', isLeaf: true }])
        await flushPromises()
        expect(wrapper.text()).toContain('Retry Child')
        expect(rootRow.find('button[title][aria-label]').exists()).toBe(false)
    })

    it('merges the current reload and concurrent sibling results into a replacement tree', async () => {
        const { wrapper, load, older, latest } = mountReloadableTree()
        const sibling = deferredLoad()
        load.mockReturnValueOnce(sibling.promise)
        const siblingNode: TreeNode = { id: 'sibling', label: 'Sibling', isLeaf: false }
        await wrapper.setProps({
            nodes: [{ id: 'root', label: 'Root', isLeaf: false }, siblingNode],
        })
        await wrapper.findAll('[role="treeitem"] > div')[0]!.trigger('click')
        wrapper.vm.reloadNode('root')
        await wrapper.findAll('[role="treeitem"] > div')[1]!.trigger('click')

        await wrapper.setProps({
            nodes: [
                { id: 'root', label: 'Updated Root', isLeaf: false },
                siblingNode,
                { id: 'external', label: 'External Node', isLeaf: true },
            ],
        })
        expect(wrapper.findAll('.lucide-loader-circle')).toHaveLength(2)
        older.resolve([{ id: 'old-child', label: 'Old Child', isLeaf: true }])
        await flushPromises()
        expect(wrapper.findAll('.lucide-loader-circle')).toHaveLength(2)

        sibling.resolve([{ id: 'sibling-child', label: 'Sibling Child', isLeaf: true }])
        await flushPromises()
        expect(wrapper.text()).toContain('Sibling Child')
        expect(wrapper.findAll('.lucide-loader-circle')).toHaveLength(1)

        latest.resolve([{ id: 'new-child', label: 'New Child', isLeaf: true }])
        await flushPromises()
        expect(wrapper.text()).toContain('Updated Root')
        expect(wrapper.text()).toContain('External Node')
        expect(wrapper.text()).toContain('Sibling Child')
        expect(wrapper.text()).toContain('New Child')
        expect(wrapper.text()).not.toContain('Old Child')
        expect(wrapper.find('.lucide-loader-circle').exists()).toBe(false)
    })

    it.each(['initial load', 'reload'] as const)('releases the echoed parent model when unmounted during %s', async (kind) => {
        const nodes = ref<TreeNode[]>([{ id: 'root', label: 'Root', isLeaf: false }])
        const visible = ref(true)
        const initial = deferredLoad()
        const latest = deferredLoad()
        const load = vi.fn<(node: TreeNode) => Promise<TreeNode[]>>()
            .mockReturnValueOnce(initial.promise)
            .mockReturnValueOnce(latest.promise)
        const parent = mount({
            setup: () => () => visible.value ? h(TreeView, {
                nodes: nodes.value,
                lazy: true,
                load,
                'onUpdate:nodes': (value) => { nodes.value = value },
            }) : null,
        }, { global: { provide: localeProvide } })
        const tree = parent.getComponent(TreeView)
        await tree.get('[role="treeitem"] > div').trigger('click')
        if (kind === 'reload') tree.vm.reloadNode('root')
        await nextTick()
        expect(nodes.value[0]?.loading).toBe(true)

        visible.value = false
        await nextTick()
        const lastParentNodes = nodes.value.map(node => ({ ...node }))
        initial.resolve([{ id: 'initial-child', label: 'Initial Child', isLeaf: true }])
        latest.resolve([{ id: 'latest-child', label: 'Latest Child', isLeaf: true }])
        await flushPromises()
        expect(nodes.value).toEqual(lastParentNodes)
    })

    it('starts a fresh load for an ID reinserted into the echoed parent tree', async () => {
        const nodes = ref<TreeNode[]>([{
            id: 'root',
            label: 'Root',
            loaded: true,
            children: [{ id: 'branch', label: 'Original Branch', isLeaf: false }],
        }])
        const detached = deferredLoad()
        const current = deferredLoad()
        const load = vi.fn<(node: TreeNode) => Promise<TreeNode[]>>()
            .mockReturnValueOnce(detached.promise)
            .mockReturnValueOnce(current.promise)
        const parent = mount({
            setup: () => () => h(TreeView, {
                nodes: nodes.value,
                defaultExpanded: ['root'],
                lazy: true,
                load,
                'onUpdate:nodes': (value) => { nodes.value = value },
            }),
        }, { global: { provide: localeProvide } })
        const getBranchRow = () => parent.findAll('[role="treeitem"] > div')[1]!
        await getBranchRow().trigger('click')
        expect(nodes.value[0]?.children?.[0]?.loading).toBe(true)

        nodes.value[0]!.children = []
        await nextTick()
        nodes.value[0]!.children = [{ id: 'branch', label: 'Replacement Branch', isLeaf: false }]
        await nextTick()
        expect(getBranchRow().find('.lucide-loader-circle').exists()).toBe(false)

        await getBranchRow().trigger('click')
        await getBranchRow().trigger('click')
        expect(load).toHaveBeenCalledTimes(2)
        detached.resolve([{ id: 'detached-child', label: 'Detached Child', isLeaf: true }])
        await flushPromises()
        expect(parent.text()).not.toContain('Detached Child')
        expect(getBranchRow().find('.lucide-loader-circle').exists()).toBe(true)

        current.resolve([{ id: 'current-child', label: 'Current Child', isLeaf: true }])
        await flushPromises()
        expect(parent.text()).toContain('Current Child')
    })
})

describe('TreeView - Filtering', () => {
    it('reports each expansion when a query is applied and cleared before the next render', async () => {
        const onExpanded = vi.fn<(ids: string[]) => void>()
        const wrapper = mount(TreeView, {
            props: { nodes: sampleNodes, filterable: true, 'onUpdate:expanded': onExpanded },
            global: { provide: localeProvide },
        })
        onExpanded.mockImplementationOnce(() => wrapper.vm.filter('main'))

        wrapper.vm.filter('main')
        wrapper.vm.filter('')
        const expected = [[['src']], [[]]]
        expect(wrapper.emitted('update:expanded')).toEqual(expected)
        await nextTick()
        expect(wrapper.emitted('update:expanded')).toEqual(expected)
        expect(wrapper.emitted('update:nodes')).toBeUndefined()
    })

    it('reapplies the active query to parent replacements and restores manual expansions', async () => {
        const wrapper = mount(TreeView, {
            props: {
                nodes: [
                    { id: 'first', label: 'First branch', children: [{ id: 'a', label: 'Match old' }] },
                    { id: 'second', label: 'Second branch', children: [{ id: 'b', label: 'Ignore old' }] },
                    { id: 'manual', label: 'Manual branch', children: [{ id: 'other', label: 'Other' }] },
                ],
                filterable: true,
                modelValue: 'a',
            },
            global: { provide: localeProvide },
        })
        const getItem = (id: string) => wrapper.findAllComponents(TreeViewNode)
            .find(item => item.props('node').id === id)!

        await getItem('manual').get('[role="treeitem"] > div').trigger('click')
        wrapper.vm.filter('match')
        await nextTick()
        expect(getItem('a').attributes('tabindex')).toBe('0')
        expect(getItem('second').attributes('data-hidden')).toBe('true')

        const replacement: TreeNode[] = [
            { id: 'first', label: 'First branch', children: [{ id: 'a', label: 'Ignore new' }] },
            { id: 'second', label: 'Second branch', children: [{ id: 'b', label: 'Match new' }] },
            { id: 'manual', label: 'Manual branch', children: [{ id: 'other', label: 'Other' }] },
            { id: 'hidden', label: 'Hidden branch', hidden: true, children: [{ id: 'c', label: 'Match hidden' }] },
        ]
        await wrapper.setProps({ nodes: replacement })
        expect(getItem('first').attributes('data-hidden')).toBe('true')
        expect(getItem('first').attributes('aria-expanded')).toBe('false')
        expect(getItem('second').attributes('tabindex')).toBe('0')
        expect(getItem('b').attributes('data-hidden')).toBeUndefined()
        expect(getItem('hidden').attributes('data-hidden')).toBe('true')
        expect(getItem('hidden').attributes('aria-expanded')).toBe('false')
        expect(wrapper.props('modelValue')).toBe('a')

        wrapper.vm.filter('')
        await nextTick()
        expect(getItem('manual').attributes('aria-expanded')).toBe('true')
        expect(getItem('second').attributes('aria-expanded')).toBe('false')
        expect(getItem('hidden').attributes('data-hidden')).toBe('true')
        expect(wrapper.emitted('update:modelValue')).toEqual([['manual']])
        expect(wrapper.emitted('update:expanded')).toEqual([
            [['manual']], [['manual', 'first']], [['manual', 'second']], [['manual']],
        ])
        expect(wrapper.emitted('update:nodes')).toBeUndefined()
    })

    it('recomputes a custom match after in-place node and matcher updates', async () => {
        const nodes = ref<TreeNode[]>([
            { id: 'a', label: 'Alpha', data: 'team' },
            { id: 'b', label: 'Team calendar', data: 'general' },
        ])
        const wrapper = mount(TreeView, {
            props: { nodes: nodes.value, filterable: true, filterMethod: (query, node) => node.data === query },
            global: { provide: localeProvide },
        })
        const getVisibleLabels = () => wrapper.findAll('[role="treeitem"]:not([data-hidden])').map(item => item.text())

        wrapper.vm.filter('team')
        await nextTick()
        expect(getVisibleLabels()).toEqual(['Alpha'])

        nodes.value[0]!.data = 'general'
        await nextTick()
        expect(getVisibleLabels()).toEqual([])

        await wrapper.setProps({ filterMethod: (query, node) => node.label.toLowerCase().includes(query) })
        expect(getVisibleLabels()).toEqual(['Team calendar'])
        expect(wrapper.emitted('update:nodes')).toBeUndefined()
    })

    it('keeps lazy-loaded children in the data and applies the active query to their display', async () => {
        const children: TreeNode[] = [
            { id: 'matching', label: 'Match child', isLeaf: true },
            { id: 'other', label: 'Other child', isLeaf: true },
            { id: 'hidden', label: 'Match hidden child', isLeaf: true, hidden: true },
        ]
        const load = vi.fn().mockResolvedValue(children)
        const wrapper = mount(TreeView, {
            props: { nodes: [{ id: 'root', label: 'Match branch' }], filterable: true, lazy: true, load },
            global: { provide: localeProvide },
        })
        wrapper.vm.filter('Match')
        await nextTick()
        expect(wrapper.emitted('update:nodes')).toBeUndefined()
        expect(load).not.toHaveBeenCalled()

        await wrapper.get('[role="treeitem"] > div').trigger('click')
        await flushPromises()
        expect(load).toHaveBeenCalledTimes(1)
        const visibleChildren = () => wrapper.findAll('[role="group"] > [role="treeitem"]:not([data-hidden])').map(item => item.text())
        expect(visibleChildren()).toEqual(['Match child'])
        expect(wrapper.emitted('update:nodes')).toHaveLength(2)
        const latestNodes = wrapper.emitted<[TreeNode[]]>('update:nodes')!.at(-1)![0]
        expect(latestNodes[0]!.children).toEqual(children)
        expect(children.map(node => node.hidden)).toEqual([undefined, undefined, true])

        wrapper.vm.filter('')
        await nextTick()
        expect(wrapper.get('[role="treeitem"]').attributes('aria-expanded')).toBe('false')
        expect(wrapper.emitted('update:nodes')).toHaveLength(2)
    })

    it('reorders the full tree while filtering and preserves authored hidden values', async () => {
        const visibleDrag = { id: 'drag', label: 'Match drag' }
        const outsideQuery = { id: 'other', label: 'Other' }
        const visibleTarget = { id: 'target', label: 'Match target' }
        const authorHidden = { id: 'hidden', label: 'Match hidden', hidden: true }
        const wrapper = mount(TreeView, {
            props: { nodes: [visibleDrag, outsideQuery, visibleTarget, authorHidden], draggable: true, filterable: true },
            global: { provide: localeProvide },
        })
        wrapper.vm.filter('Match')
        await nextTick()
        const [drag, target] = wrapper.findAll('[role="treeitem"]:not([data-hidden]) > [draggable="true"]')
        await drag!.trigger('dragstart')
        await target!.trigger('dragover', { clientY: 1 })
        await target!.trigger('drop')

        expect(wrapper.emitted('update:nodes')).toEqual([[[outsideQuery, visibleTarget, visibleDrag, authorHidden]]])
        expect(wrapper.findAll('[role="treeitem"]:not([data-hidden])').map(item => item.text()))
            .toEqual(['Match target', 'Match drag'])
    })

    it('filters nodes based on query and exposes filter method', async () => {
        const tree: TreeNode[] = [
            {
                id: 'parent1',
                label: 'Parent 1',
                children: [
                    { id: 'child1', label: 'Match Me' },
                    { id: 'child2', label: 'Hidden Node' }
                ]
            },
            { id: 'parent2', label: 'Other Parent' }
        ]
        const wrapper = mount(TreeView, {
            props: {
                nodes: tree,
                filterable: true,
            },
            global: { provide: localeProvide },
        })

        const vm = wrapper.vm as any
        vm.filter('Match')
        await nextTick()

        const items = wrapper.findAllComponents(TreeViewNode)
        const parent1 = items.find(i => i.props('node').id === 'parent1')
        expect((parent1?.element as HTMLElement).style.display).not.toBe('none')
        
        const child1 = items.find(i => i.props('node').id === 'child1')
        expect((child1?.element as HTMLElement).style.display).not.toBe('none')

        const child2 = items.find(i => i.props('node').id === 'child2')
        expect((child2?.element as HTMLElement).style.display).toBe('none')

    })
})

describe('TreeView - Local State Sync and Immutable Props', () => {
    it('does not mutate original nodes on filtering', async () => {
        const tree: TreeNode[] = [
            {
                id: 'parent',
                label: 'Parent',
                children: [{ id: 'child', label: 'Child' }]
            }
        ]
        const wrapper = mount(TreeView, {
            props: { nodes: tree, filterable: true },
            global: { provide: localeProvide }
        })
        const vm = wrapper.vm as any
        vm.filter('Parent')
        await nextTick()
        
        expect(wrapper.text()).toContain('Parent')
        expect(tree[0].hidden).toBeUndefined()
        expect(tree[0].children![0].hidden).toBeUndefined()
    })

    it('does not mutate original nodes on lazy load', async () => {
        const mockLoad = vi.fn().mockResolvedValue([
            { id: 'child', label: 'Child Node', isLeaf: true }
        ])
        const tree: TreeNode[] = [
            { id: 'lazy-root', label: 'Lazy Root' }
        ]
        const wrapper = mount(TreeView, {
            props: {
                nodes: tree,
                lazy: true,
                load: mockLoad,
            },
            global: { provide: localeProvide }
        })

        const node = wrapper.findComponent(TreeViewNode)
        await node.find('[role="treeitem"] > div').trigger('click')
        
        await new Promise(resolve => setTimeout(resolve, 0))
        await nextTick()
        
        expect(wrapper.text()).toContain('Child Node')
        expect(tree[0].loading).toBeUndefined()
        expect(tree[0].loaded).toBeUndefined()
        expect(tree[0].children).toBeUndefined()
    })

    it('triggers update:nodes event when node is modified internally', async () => {
        const mockLoad = vi.fn().mockResolvedValue([
            { id: 'child', label: 'Child Node', isLeaf: true }
        ])
        const tree: TreeNode[] = [
            { id: 'lazy-root', label: 'Lazy Root' }
        ]
        const wrapper = mount(TreeView, {
            props: {
                nodes: tree,
                lazy: true,
                load: mockLoad,
            },
            global: { provide: localeProvide }
        })

        const node = wrapper.findComponent(TreeViewNode)
        await node.find('[role="treeitem"] > div').trigger('click')
        
        await new Promise(resolve => setTimeout(resolve, 0))
        await nextTick()

        const emitted = wrapper.emitted('update:nodes')
        expect(emitted).toBeTruthy()

        const lastEmitted = emitted![emitted!.length - 1][0] as TreeNode[]
        expect(lastEmitted[0].loaded).toBe(true)
        expect(lastEmitted[0].children).toHaveLength(1)
        expect(lastEmitted[0].children![0].id).toBe('child')
    })
})

describe('TreeView - Echo write-back and external updates', () => {
    it('preserves lazy-loaded children when parent echoes update:nodes via v-model', async () => {
        const mockLoad = vi.fn().mockResolvedValue([{ id: 'child', label: 'Child Node', isLeaf: true }])
        const Parent = defineComponent({
            components: { TreeView },
            props: { load: { type: Function, required: true } },
            setup(props) {
                const nodes = ref<TreeNode[]>([{ id: 'lazy-root', label: 'Lazy Root' }])
                return { nodes, loadFn: props.load }
            },
            template: `<TreeView :nodes="nodes" :lazy="true" :load="loadFn" @update:nodes="nodes = $event" />`,
        })
        const wrapper = mount(Parent, {
            props: { load: mockLoad },
            global: { provide: localeProvide },
        })

        const node = wrapper.findComponent(TreeViewNode)
        await node.find('[role="treeitem"] > div').trigger('click')
        await new Promise(resolve => setTimeout(resolve, 0))
        await nextTick()

        // 父组件把 update:nodes 原样回写（v-model:nodes）时，懒加载数据不应被 cloneTree 重建丢失
        expect(wrapper.text()).toContain('Child Node')
    })

    it('rebuilds localNodes when external nodes prop changes after internal emit', async () => {
        const mockLoad = vi.fn().mockResolvedValue([{ id: 'child', label: 'Child Node', isLeaf: true }])
        const wrapper = mount(TreeView, {
            props: { nodes: [{ id: 'lazy-root', label: 'Lazy Root' }], lazy: true, load: mockLoad },
            global: { provide: localeProvide },
        })

        // 触发内部 emit（update:nodes），父组件不回写
        const node = wrapper.findComponent(TreeViewNode)
        await node.find('[role="treeitem"] > div').trigger('click')
        await new Promise(resolve => setTimeout(resolve, 0))
        await nextTick()
        expect(wrapper.text()).toContain('Child Node')

        // 外部用新引用替换 nodes，不应被回写判定吞掉，应触发重建
        await wrapper.setProps({ nodes: [{ id: 'new-root', label: 'New Root' }] } as Record<string, unknown>)
        await nextTick()
        expect(wrapper.text()).toContain('New Root')
        expect(wrapper.text()).not.toContain('Lazy Root')
    })
})

describe('TreeView - Reactive nodes prop', () => {
    it('renders additions and removals from the same reactive parent array', async () => {
        const nodes = ref<TreeNode[]>([{ id: 'first', label: 'First' }])
        const Parent = defineComponent({
            components: { TreeView },
            setup() {
                return { nodes }
            },
            template: '<TreeView :nodes="nodes" />',
        })
        const wrapper = mount(Parent, {
            global: { provide: localeProvide },
        })

        try {
            nodes.value.push({ id: 'second', label: 'Second' })
            await nextTick()

            expect(wrapper.text()).toContain('Second')

            nodes.value.splice(0, 1)
            await nextTick()

            expect(wrapper.text()).not.toContain('First')
            expect(wrapper.text()).toContain('Second')
        } finally {
            wrapper.unmount()
        }
    })

    it('renders in-place node field and nested child updates', async () => {
        const nodes = ref<TreeNode[]>([
            {
                id: 'root',
                label: 'Original Root',
                children: [{ id: 'existing-child', label: 'Existing Child' }],
            },
        ])
        const Parent = defineComponent({
            components: { TreeView },
            setup() {
                return { nodes }
            },
            template: '<TreeView :nodes="nodes" :default-expanded="[\'root\']" />',
        })
        const wrapper = mount(Parent, {
            global: { provide: localeProvide },
        })

        try {
            nodes.value[0]!.label = 'Updated Root'
            nodes.value[0]!.children!.push({ id: 'new-child', label: 'New Child' })
            await nextTick()

            expect(wrapper.text()).toContain('Updated Root')
            expect(wrapper.text()).toContain('New Child')
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps an in-flight lazy load attached after an echoed tree changes in place', async () => {
        let resolveLoad!: (loadedNodes: TreeNode[]) => void
        const nodes = ref<TreeNode[]>([{ id: 'lazy-root', label: 'Lazy Root' }])
        const Parent = defineComponent({
            components: { TreeView },
            setup() {
                const load = () => new Promise<TreeNode[]>((resolve) => {
                    resolveLoad = resolve
                })
                return { nodes, load }
            },
            template: '<TreeView :nodes="nodes" lazy :load="load" @update:nodes="nodes = $event" />',
        })
        const wrapper = mount(Parent, {
            global: { provide: localeProvide },
        })

        try {
            await wrapper.find('[role="treeitem"] > div').trigger('click')
            await nextTick()

            nodes.value.push({ id: 'external-node', label: 'External Node' })
            await nextTick()
            resolveLoad([{ id: 'loaded-child', label: 'Loaded Child', isLeaf: true }])
            await flushPromises()

            expect(wrapper.text()).toContain('External Node')
            expect(wrapper.text()).toContain('Loaded Child')
        } finally {
            wrapper.unmount()
        }
    })

    it('applies lazy results after a non-echo parent changes the source array in place', async () => {
        let resolveLoad!: (loadedNodes: TreeNode[]) => void
        const nodes = ref<TreeNode[]>([{ id: 'lazy-root', label: 'Lazy Root' }])
        const Parent = defineComponent({
            components: { TreeView },
            setup() {
                const load = () => new Promise<TreeNode[]>((resolve) => {
                    resolveLoad = resolve
                })
                return { nodes, load }
            },
            template: '<TreeView :nodes="nodes" lazy :load="load" />',
        })
        const wrapper = mount(Parent, {
            global: { provide: localeProvide },
        })

        try {
            await wrapper.find('[role="treeitem"] > div').trigger('click')
            await nextTick()

            nodes.value.push({ id: 'external-node', label: 'External Node' })
            await nextTick()
            resolveLoad([{ id: 'loaded-child', label: 'Loaded Child', isLeaf: true }])
            await flushPromises()

            expect(wrapper.text()).toContain('External Node')
            expect(wrapper.text()).toContain('Loaded Child')
        } finally {
            wrapper.unmount()
        }
    })

    it('does not apply a lazy result after the source node is removed', async () => {
        let resolveLoad!: (loadedNodes: TreeNode[]) => void
        const nodes = ref<TreeNode[]>([{ id: 'lazy-root', label: 'Lazy Root' }])
        const Parent = defineComponent({
            components: { TreeView },
            setup() {
                const load = () => new Promise<TreeNode[]>((resolve) => {
                    resolveLoad = resolve
                })
                return { nodes, load }
            },
            template: '<TreeView :nodes="nodes" lazy :load="load" />',
        })
        const wrapper = mount(Parent, {
            global: { provide: localeProvide },
        })

        try {
            await wrapper.find('[role="treeitem"] > div').trigger('click')
            await nextTick()

            nodes.value.splice(0, 1)
            await nextTick()
            resolveLoad([{ id: 'loaded-child', label: 'Loaded Child', isLeaf: true }])
            await flushPromises()

            expect(wrapper.text()).not.toContain('Lazy Root')
            expect(wrapper.text()).not.toContain('Loaded Child')
            expect(wrapper.findComponent(TreeView).emitted('update:nodes')).toHaveLength(1)
        } finally {
            wrapper.unmount()
        }
    })

    it('applies failed load state to the current node after a non-echo update', async () => {
        let rejectLoad!: (error: Error) => void
        const nodes = ref<TreeNode[]>([{ id: 'lazy-root', label: 'Lazy Root' }])
        const Parent = defineComponent({
            components: { TreeView },
            setup() {
                const load = () => new Promise<TreeNode[]>((_, reject) => {
                    rejectLoad = reject
                })
                return { nodes, load }
            },
            template: '<TreeView :nodes="nodes" lazy retry-on-error :load="load" />',
        })
        const wrapper = mount(Parent, {
            global: { provide: localeProvide },
        })

        try {
            await wrapper.find('[role="treeitem"] > div').trigger('click')
            await nextTick()

            nodes.value.push({ id: 'external-node', label: 'External Node' })
            await nextTick()
            rejectLoad(new Error('Load error'))
            await flushPromises()

            const treeView = wrapper.findComponent(TreeView)
            const updates = treeView.emitted('update:nodes')!
            const updatedNodes = updates[updates.length - 1]![0] as TreeNode[]
            const currentRoot = updatedNodes.find((node) => node.id === 'lazy-root')!

            expect(currentRoot).toMatchObject({ loading: false, loaded: false })
            expect(wrapper.find('button[title][aria-label]').exists()).toBe(true)
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps drag reordering after the parent echoes update:nodes', async () => {
        const nodes = ref<TreeNode[]>([
            { id: 'drag-node', label: 'Drag Node' },
            { id: 'drop-node', label: 'Drop Node' },
        ])
        const Parent = defineComponent({
            components: { TreeView },
            setup() {
                return { nodes }
            },
            template: '<TreeView :nodes="nodes" draggable @update:nodes="nodes = $event" />',
        })
        const wrapper = mount(Parent, {
            global: { provide: localeProvide },
        })

        try {
            const treeItems = wrapper.findAll('[role="treeitem"]')
            const dragItem = treeItems[0]!
            const dropItem = treeItems[1]!

            await dragItem.find('[draggable="true"]').trigger('dragstart', { preventDefault: () => {} })
            await dropItem.find('[role="treeitem"] > div').trigger('dragover', { clientY: 10, preventDefault: () => {} })
            await dropItem.find('[role="treeitem"] > div').trigger('drop', { preventDefault: () => {} })
            await nextTick()

            expect(wrapper.findAll('[role="treeitem"]').map((item) => item.text())).toEqual([
                'Drop Node',
                'Drag Node',
            ])
        } finally {
            wrapper.unmount()
        }
    })
})

