import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, onUpdated, ref } from 'vue'
import { userEvent } from 'vitest/browser'
import '../../../dist/styles.css'
import { mount } from '@/test/browser-mount'
import TreeSelect from './TreeSelect.vue'
import type { TreeNode } from './tree-select-types'

type BrowserMountResult = ReturnType<typeof mount>

const nodes: TreeNode[] = [
    {
        id: 'root',
        label: 'Root',
        children: [
            {
                id: 'branch',
                label: 'Branch',
                children: [{ id: 'grandchild', label: 'Grandchild' }],
            },
            { id: 'first-sibling', label: 'First Sibling' },
            { id: 'second-sibling', label: 'Second Sibling' },
        ],
    },
    { id: 'outside', label: 'Outside' },
]

let host: HTMLDivElement | null = null
let wrapper: BrowserMountResult | null = null

beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
})

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    if (host?.parentNode) host.parentNode.removeChild(host)
    host = null
})

function getTreeItem(label: string): HTMLElement {
    const item = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]')).find((candidate) =>
        candidate.querySelector('span.min-w-0')?.textContent === label
    )
    if (!item) throw new Error(`Tree item not found: ${label}`)
    return item
}

async function pressKey(item: HTMLElement, key: string): Promise<void> {
    expect(document.activeElement).toBe(item)
    await userEvent.keyboard(`[${key}]`)
    await nextTick()
    const focused = document.activeElement
    if (focused?.getAttribute('role') === 'treeitem') {
        await expect.poll(() => document.querySelectorAll('[role="treeitem"][tabindex="0"]')).toHaveLength(1)
        await expect.poll(() => document.querySelector('[role="treeitem"][tabindex="0"]')).toBe(focused)
    }
}

describe('TreeSelect keyboard browser integration', () => {
    it('局部从右到左布局的分支图标和按键按树的排版方向展开', async () => {
        host!.dir = 'rtl'
        wrapper = mount(TreeSelect, { props: { nodes, searchable: false }, attachTo: host! })
        await userEvent.click(host!.querySelector<HTMLElement>('[role="combobox"]')!)
        const root = getTreeItem('Root')
        await expect.poll(() => document.activeElement).toBe(root)
        expect(getComputedStyle(root).direction).toBe('rtl')
        await pressKey(root, 'ArrowLeft')
        expect(root.getAttribute('aria-expanded')).toBe('true')
        await pressKey(root, 'ArrowLeft')
        const branch = getTreeItem('Branch')
        expect(document.activeElement).toBe(branch)
        await pressKey(branch, 'ArrowRight')
        await pressKey(root, 'ArrowRight')
        expect(root.getAttribute('aria-expanded')).toBe('false')
        const arrow = root.firstElementChild!.firstElementChild!
        await expect.poll(() => getComputedStyle(arrow).rotate).toBe('180deg')
        host!.dir = 'ltr'
        await expect.poll(() => getComputedStyle(root).direction).toBe('ltr')
        await pressKey(root, 'ArrowRight')
        expect(root.getAttribute('aria-expanded')).toBe('true')
    })

    it.each([
        { key: 'ArrowDown', label: 'First Sibling', id: 'first-sibling' },
        { key: 'ArrowUp', label: 'Second Sibling', id: 'second-sibling' },
    ])('搜索后按 $key 进入匹配的可选节点，按回车选中', async ({ key, label, id }) => {
        const disabled = { id: 'disabled', label: 'Disabled Sibling', disabled: true }
        const selections: string[] = []
        wrapper = mount(TreeSelect, {
            props: {
                nodes: [disabled, ...nodes, { ...disabled, id: 'last' }],
                'onUpdate:modelValue': (value: string) => selections.push(value),
            },
            attachTo: host!,
        })
        await userEvent.click(host!.querySelector<HTMLElement>('[role="combobox"]')!)
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')!
        await userEvent.type(input, 'Sibling')
        for (const modifier of [{ isComposing: true }, { shiftKey: true }, { altKey: true }]) {
            input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...modifier }))
            expect(document.activeElement).toBe(input)
        }
        await pressKey(input, key)
        const item = getTreeItem(label)
        expect(document.activeElement).toBe(item)
        await pressKey(item, 'Enter')
        expect(selections).toEqual([id])
    })

    it.each(['ArrowDown', 'ArrowUp'])('搜索时按 %s 略过只匹配目录名的结果', async (key) => {
        const folder = { id: 'folder', label: 'Archive', children: [{ id: 'item', label: 'Report' }] }
        const file = { id: 'file', label: 'Archive.txt' }
        const selections: string[] = []
        wrapper = mount(TreeSelect, {
            props: {
                nodes: [folder, file, { id: 'last', label: 'Archive copy', children: [{ id: 'last-item', label: 'News' }] }],
                'onUpdate:modelValue': (value: string) => selections.push(value),
            },
            attachTo: host!,
        })
        await userEvent.click(host!.querySelector<HTMLElement>('[role="combobox"]')!)
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')!
        await userEvent.type(input, 'Archive copy')
        await pressKey(input, key)
        expect(document.activeElement).toBe(input)
        await userEvent.fill(input, 'Archive')
        const item = getTreeItem(file.label)
        expect(item.querySelector('[data-highlighted]')).not.toBeNull()
        await pressKey(input, key)
        await pressKey(item, key)
        expect(document.activeElement).toBe(item)
        await userEvent.keyboard('[Enter]')
        await expect.poll(() => document.activeElement).toBe(host!.querySelector('[role="combobox"]'))
        expect(selections).toEqual([file.id])
    })

    it('仅命中禁用子项或结果为空时，方向键让焦点保留在搜索框', async () => {
        const parent = { id: 'root', label: 'Root', children: [{ id: 'archived', label: 'Archived', disabled: true }] }
        wrapper = mount(TreeSelect, { props: { nodes: [parent] }, attachTo: host! })
        await userEvent.click(host!.querySelector<HTMLElement>('[role="combobox"]')!)
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')!
        await userEvent.type(input, 'Archived')
        expect(getTreeItem('Root').getAttribute('aria-expanded')).toBe('true')
        await pressKey(input, 'ArrowDown')
        await pressKey(input, 'ArrowUp')
        await userEvent.type(input, ' more')
        expect(document.querySelector('[role="treeitem"]')).toBeNull()
        await pressKey(input, 'ArrowUp')
        expect(document.activeElement).toBe(input)
    })

    it('keeps the search input focused when opened with every node disabled', async () => {
        wrapper = mount(TreeSelect, {
            props: {
                nodes: [
                    { id: 'disabled-first', label: 'Disabled First', disabled: true },
                    { id: 'disabled-last', label: 'Disabled Last', disabled: true },
                ],
            },
            attachTo: host!,
        })
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')
        if (!trigger) throw new Error('TreeSelect trigger not found')

        await userEvent.click(trigger)
        const searchInput = document.querySelector<HTMLInputElement>('input[type="text"]')
        if (!searchInput) throw new Error('TreeSelect search input not found')

        await expect.poll(() => document.activeElement).toBe(searchInput)
        await pressKey(searchInput, 'ArrowDown')
        await pressKey(searchInput, 'ArrowUp')
        expect(document.activeElement).toBe(searchInput)
        const items = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]'))
        expect(items).toHaveLength(2)
        expect(items.every((item) => item.getAttribute('tabindex') === '-1')).toBe(true)
    })

    it.each([
        { searchable: true, replaceNodes: false },
        { searchable: false, replaceNodes: false },
        { searchable: true, replaceNodes: true },
        { searchable: false, replaceNodes: true },
    ])('returns focus to an available control when all nodes become disabled ($searchable, $replaceNodes)', async ({ searchable, replaceNodes }) => {
        const nodes = ref<TreeNode[]>([
            { id: 'first', label: 'First Enabled' },
            { id: 'disabled', label: 'Disabled', disabled: true },
            { id: 'last', label: 'Last Enabled' },
        ])
        const harness = defineComponent({
            setup() {
                return () => h(TreeSelect, { nodes: nodes.value, searchable })
            },
        })
        wrapper = mount(harness, { attachTo: host! })
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')
        if (!trigger) throw new Error('TreeSelect trigger not found')

        await userEvent.click(trigger)
        const searchInput = document.querySelector<HTMLInputElement>('input[type="text"]')
        const firstEnabled = getTreeItem('First Enabled')
        if (searchable) {
            expect(searchInput).not.toBeNull()
            await userEvent.tab()
        }
        await expect.poll(() => document.activeElement).toBe(firstEnabled)
        await userEvent.keyboard('[ArrowDown]')
        const lastEnabled = getTreeItem('Last Enabled')
        await expect.poll(() => document.activeElement).toBe(lastEnabled)

        nodes.value = nodes.value.map(node => ({
            ...node,
            id: replaceNodes ? `disabled-${node.id}` : node.id,
            disabled: true,
        }))
        await nextTick()

        await expect.poll(() => document.activeElement).toBe(searchInput ?? trigger)
        const items = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]'))
        expect(items).toHaveLength(nodes.value.length)
        expect(items.every((item) => item.getAttribute('tabindex') === '-1')).toBe(true)
    })

    it('moves focus to the trigger when all nodes become disabled as search is hidden', async () => {
        const nodes = ref<TreeNode[]>([
            { id: 'first', label: 'First Enabled' },
            { id: 'last', label: 'Last Enabled' },
        ])
        const searchable = ref(true)
        const harness = defineComponent({
            setup() {
                return () => h(TreeSelect, { nodes: nodes.value, searchable: searchable.value })
            },
        })
        wrapper = mount(harness, { attachTo: host! })
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')
        if (!trigger) throw new Error('TreeSelect trigger not found')

        await userEvent.click(trigger)
        const searchInput = document.querySelector<HTMLInputElement>('input[type="text"]')
        if (!searchInput) throw new Error('TreeSelect search input not found')
        await expect.poll(() => document.activeElement).toBe(searchInput)

        await userEvent.tab()
        const firstEnabled = getTreeItem('First Enabled')
        await expect.poll(() => document.activeElement).toBe(firstEnabled)
        await userEvent.keyboard('[ArrowDown]')
        const lastEnabled = getTreeItem('Last Enabled')
        await expect.poll(() => document.activeElement).toBe(lastEnabled)
        const originalItems = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]'))

        nodes.value = nodes.value.map((node) => ({ ...node, disabled: true }))
        searchable.value = false
        await nextTick()

        await expect.poll(() => document.activeElement).toBe(trigger)
        expect(trigger.getAttribute('aria-expanded')).toBe('true')
        expect(document.querySelector('input[type="text"]')).toBeNull()
        const updatedItems = Array.from(document.querySelectorAll<HTMLElement>('[role="treeitem"]'))
        expect(updatedItems).toHaveLength(nodes.value.length)
        expect(updatedItems[0]).toBe(originalItems[0])
        expect(updatedItems[1]).toBe(originalItems[1])
        expect(updatedItems.map((item) => item.querySelector('span.min-w-0')?.textContent)).toEqual([
            'First Enabled',
            'Last Enabled',
        ])
        expect(updatedItems.every((item) => item.getAttribute('aria-disabled') === 'true')).toBe(true)
    })

    it('hands off search focus to the current option and continues keyboard navigation in the restored tree', async () => {
        const searchable = ref(true)
        const openUpdates: boolean[] = []
        wrapper = mount(defineComponent({
            setup: () => () => h(TreeSelect, {
                nodes,
                modelValue: 'outside',
                searchable: searchable.value,
                open: true,
                'onUpdate:open': value => openUpdates.push(value),
            }),
        }), { attachTo: host! })
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')!
        await expect.poll(() => document.querySelector('input[type="text"]')).not.toBeNull()
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')!
        const root = getTreeItem('Root')
        await userEvent.click(root.querySelector('span.min-w-0')!)
        expect(root.getAttribute('aria-expanded')).toBe('true')

        await userEvent.type(input, 'Grandchild')
        expect(getTreeItem('Branch').getAttribute('aria-expanded')).toBe('true')
        await userEvent.clear(input)
        await userEvent.type(input, 'Outside')
        expect(document.querySelectorAll('[role="treeitem"]')).toHaveLength(1)
        expect(document.activeElement).toBe(input)

        searchable.value = false
        await expect.poll(() => document.activeElement).toBe(getTreeItem('Outside'))
        expect(input.isConnected).toBe(false)
        expect(trigger.getAttribute('aria-expanded')).toBe('true')
        expect(openUpdates).toEqual([])
        expect(getTreeItem('Outside').getAttribute('aria-selected')).toBe('true')
        expect(getTreeItem('Root').getAttribute('aria-expanded')).toBe('true')
        expect(getTreeItem('Branch').getAttribute('aria-expanded')).toBe('false')

        await userEvent.keyboard('[ArrowUp]')
        expect(document.activeElement).toBe(getTreeItem('Second Sibling'))
    })

    it.each(['trigger', 'external control'])('keeps focus on the %s when search is hidden in an empty tree', async (destination) => {
        const searchable = ref(true)
        wrapper = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { type: 'button' }, 'Outside control'),
                h(TreeSelect, { nodes: [], searchable: searchable.value, open: true }),
            ]),
        }), { attachTo: host! })
        await expect.poll(() => document.querySelector('input[type="text"]')).not.toBeNull()
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')!
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')!
        const outsideControl = host!.querySelector<HTMLElement>('button:not([role])')!

        const focusIsOutside = destination === 'external control'
        await expect.poll(() => document.activeElement).toBe(input)
        if (focusIsOutside) outsideControl.focus()
        searchable.value = false
        await expect.poll(() => input.isConnected).toBe(false)
        await expect.poll(() => document.activeElement).toBe(focusIsOutside ? outsideControl : trigger)
        expect(trigger.getAttribute('aria-expanded')).toBe('true')
    })

    it('ignores exposed search writes while search is disabled and accepts them again when enabled', async () => {
        const searchable = ref(true)
        const selector = ref<InstanceType<typeof TreeSelect> | null>(null)
        wrapper = mount(defineComponent({
            setup: () => () => h(TreeSelect, { ref: selector, nodes, searchable: searchable.value, open: true }),
        }), { attachTo: host! })
        await expect.poll(() => document.querySelector('input[type="text"]')).not.toBeNull()
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')!
        await userEvent.type(input, 'Outside')
        expect(document.querySelectorAll('[role="treeitem"]')).toHaveLength(1)

        searchable.value = false
        await nextTick()
        selector.value!.searchQuery = 'Outside'
        await nextTick()
        expect(selector.value!.searchQuery).toBe('')
        expect(document.querySelectorAll('[role="treeitem"]')).toHaveLength(nodes.length)

        searchable.value = true
        await nextTick()
        expect(document.querySelector<HTMLInputElement>('input[type="text"]')?.value).toBe('')
        selector.value!.searchQuery = 'Outside'
        await nextTick()
        expect(document.querySelectorAll('[role="treeitem"]')).toHaveLength(1)
        expect(getTreeItem('Outside')).toBeTruthy()
    })

    it('tabs to and selects a matching child below a disabled ancestor', async () => {
        const disabledRootNodes: TreeNode[] = [
            {
                id: 'disabled-root',
                label: 'Disabled Root',
                disabled: true,
                children: [
                    { id: 'enabled-child', label: 'Enabled Child' },
                    { id: 'enabled-peer', label: 'Enabled Peer' },
                ],
            },
            { id: 'outside', label: 'Outside' },
        ]
        const selectedValues: (string | string[] | undefined)[] = []
        wrapper = mount(TreeSelect, {
            props: {
                nodes: disabledRootNodes,
                'onUpdate:modelValue': (value: string | string[] | undefined) => selectedValues.push(value),
            },
            attachTo: host!,
        })
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')
        if (!trigger) throw new Error('TreeSelect trigger not found')

        await userEvent.click(trigger)
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')
        if (!input) throw new Error('TreeSelect search input not found')
        await userEvent.click(input)
        await userEvent.type(input, 'Enabled')

        const child = getTreeItem('Enabled Child')
        await expect.poll(() => child.getAttribute('tabindex')).toBe('0')

        await userEvent.tab()
        await expect.poll(() => document.activeElement).toBe(child)
        await pressKey(child, 'ArrowDown')
        expect(document.activeElement).toBe(getTreeItem('Enabled Peer'))
        await pressKey(getTreeItem('Enabled Peer'), 'ArrowUp')
        expect(document.activeElement).toBe(child)
        await pressKey(child, 'Enter')

        await expect.poll(() => selectedValues).toEqual(['enabled-child'])
        await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')

        await userEvent.click(trigger)
        const outside = getTreeItem('Outside')
        expect(document.querySelectorAll('[role="treeitem"]')).toHaveLength(2)
        expect(outside.getAttribute('tabindex')).toBe('0')
        expect(document.body.textContent).not.toContain('Enabled Child')
    })

    it('selects the original leaf by keyboard after the search data changes', async () => {
        const treeNodes = ref<TreeNode[]>([
            { id: 'archive', label: 'Archive', children: [{ id: 'previous', label: 'Previous' }] },
        ])
        const modelValue = ref<string | string[]>()
        const selected = ref<TreeNode | TreeNode[]>()
        wrapper = mount(defineComponent({
            setup() {
                return () => h(TreeSelect, {
                    nodes: treeNodes.value,
                    modelValue: modelValue.value,
                    'onUpdate:modelValue': (value: string | string[] | undefined) => {
                        modelValue.value = value
                    },
                    onSelect: (node: TreeNode | TreeNode[] | undefined) => {
                        selected.value = node
                    },
                })
            },
        }), { attachTo: host! })
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')!
        await userEvent.click(trigger)
        const input = document.querySelector<HTMLInputElement>('input[type="text"]')!
        await userEvent.type(input, 'Archive')

        const archive = getTreeItem('Archive')
        expect(archive.getAttribute('aria-expanded')).toBe('false')
        expect(archive.getAttribute('aria-disabled')).toBe('true')
        expect(archive.getAttribute('tabindex')).toBe('-1')
        await userEvent.tab()
        await pressKey(input, 'Enter')
        expect(trigger.getAttribute('aria-expanded')).toBe('true')
        expect(modelValue.value).toBeUndefined()
        expect(selected.value).toBeUndefined()

        treeNodes.value = [{
            id: 'new',
            label: 'New folder',
            disabled: true,
            children: [{ id: 'incoming', label: 'Archive copy', data: { version: 'incoming' } }],
        }]
        await nextTick()
        expect(input.value).toBe('Archive')
        const folder = getTreeItem('New folder')
        expect(folder.getAttribute('aria-expanded')).toBe('true')
        expect(folder.getAttribute('aria-disabled')).toBe('true')
        const incoming = getTreeItem('Archive copy')
        expect(incoming.getAttribute('aria-expanded')).toBeNull()
        await userEvent.click(input)
        await userEvent.tab()
        await pressKey(incoming, 'Enter')
        await expect.poll(() => modelValue.value).toBe('incoming')
        expect(selected.value).toBe(treeNodes.value[0].children![0])
        await expect.poll(() => trigger.getAttribute('aria-expanded')).toBe('false')
    })

    it('enters the tree, navigates across nested levels once, and restores trigger focus on close', async () => {
        wrapper = mount(TreeSelect, { props: { nodes }, attachTo: host! })
        const trigger = host!.querySelector<HTMLElement>('[role="combobox"]')
        if (!trigger) throw new Error('TreeSelect trigger not found')

        trigger.focus()
        expect(document.activeElement).toBe(trigger)
        await userEvent.click(trigger)
        await expect.poll(() => document.activeElement).toBe(document.querySelector('input[type="text"]'))

        expect(trigger.getAttribute('aria-expanded')).toBe('true')
        expect(document.querySelector('[role="tree"]')).not.toBeNull()
        expect(getTreeItem('Root').getAttribute('tabindex')).toBe('0')
        expect(document.activeElement).toBe(document.querySelector('input[type="text"]'))

        await userEvent.tab()
        await pressKey(getTreeItem('Root'), 'ArrowRight')
        expect(getTreeItem('Root').getAttribute('aria-expanded')).toBe('true')
        await pressKey(getTreeItem('Root'), 'ArrowRight')
        expect(document.activeElement).toBe(getTreeItem('Branch'))
        await pressKey(getTreeItem('Branch'), 'ArrowRight')
        await pressKey(getTreeItem('Branch'), 'ArrowRight')
        expect(document.activeElement).toBe(getTreeItem('Grandchild'))

        await pressKey(getTreeItem('Grandchild'), 'ArrowDown')
        expect(document.activeElement).toBe(getTreeItem('First Sibling'))

        await userEvent.keyboard('[Escape]')
        expect(trigger.getAttribute('aria-expanded')).toBe('false')
        await expect.poll(() => document.activeElement).toBe(trigger)
        await expect.poll(() => document.querySelector('[role="tree"]')).toBeNull()
    })
})

const alpha = { id: 'alpha', label: 'Alpha' }
const beta = { id: 'beta', label: 'Beta' }
const gamma = { id: 'gamma', label: 'Gamma' }

function branches(left: TreeNode[], right: TreeNode[]): TreeNode[] {
    return [
        { id: 'left', label: 'Left', children: left },
        { id: 'right', label: 'Right', children: right },
        { id: 'tail', label: 'Tail' },
    ]
}

async function mountUpdatingSelect({ expandRight = true, focusSearchOnUpdate = false } = {}) {
    const nodes = ref(branches([alpha, beta], [gamma]))
    const open = ref(false)
    const before = ref<HTMLButtonElement | null>(null)
    const modelValue = ref(['alpha'])
    const events: unknown[] = []
    const focusSearch = () => document.querySelector<HTMLInputElement>('input[type="text"]')?.focus()
    wrapper = mount(defineComponent({
        setup() {
            onUpdated(() => {
                if (focusSearchOnUpdate) focusSearch()
            })
            return () => h('div', [
                h('button', { ref: before }, 'Before'),
                h(TreeSelect, {
                    nodes: nodes.value,
                    open: open.value,
                    modelValue: modelValue.value,
                    multiple: true,
                    'onUpdate:open': value => { open.value = value },
                    'onUpdate:modelValue': value => events.push(value),
                    onSelect: value => events.push(value),
                }),
            ])
        },
    }), { attachTo: host! })
    before.value!.focus()
    await userEvent.tab()
    const trigger = host!.querySelector('[role="combobox"]')
    expect(document.activeElement).toBe(trigger)
    await userEvent.keyboard('{Enter}')
    await expect.poll(() => document.querySelector('input[type="text"]')).not.toBeNull()
    const search = document.querySelector('input[type="text"]')
    await expect.poll(() => document.activeElement).toBe(search)
    const tree = document.querySelector('[role="tree"]')!
    expect(host!.contains(tree)).toBe(false)
    await userEvent.tab()
    await pressKey(getTreeItem('Left'), 'ArrowRight')
    await pressKey(getTreeItem('Left'), 'ArrowRight')
    await pressKey(getTreeItem('Alpha'), 'ArrowDown')
    expect(document.activeElement).toBe(getTreeItem('Beta'))
    if (expandRight) {
        await pressKey(getTreeItem('Beta'), 'ArrowDown')
        await pressKey(getTreeItem('Right'), 'ArrowRight')
        await pressKey(getTreeItem('Right'), 'ArrowUp')
    }
    expect(document.activeElement).toBe(getTreeItem('Beta'))
    return { nodes, modelValue, open, trigger, search, events }
}

describe('TreeSelect focus continuity after a parent updates nodes', () => {
    it.each([
        { name: 'reorders', updated: branches([beta, alpha], [gamma]), sameItem: true, focus: 'Beta', next: 'Alpha' },
        { name: 'moves', updated: branches([alpha], [gamma, beta]), sameItem: false, focus: 'Beta', next: 'Tail' },
        { name: 'removes', updated: branches([alpha], [gamma]), sameItem: false, focus: 'Left', next: 'Alpha' },
        { name: 'renames', updated: branches([alpha, { ...beta, label: 'Renamed' }], [gamma]), sameItem: true, focus: 'Renamed', next: 'Right' },
        { name: 'moves and disables', updated: branches([alpha], [gamma, { ...beta, disabled: true }]), sameItem: false, focus: 'Left', next: 'Alpha' },
    ])('$name the focused item', async ({ updated, sameItem, focus, next }) => {
        const { nodes, modelValue, open, events } = await mountUpdatingSelect()
        const original = document.activeElement

        nodes.value = updated
        await nextTick()
        await expect.poll(() => document.activeElement).toBe(getTreeItem(focus))
        expect(document.activeElement === original).toBe(sameItem)

        await pressKey(getTreeItem(focus), 'ArrowDown')
        expect(document.activeElement).toBe(getTreeItem(next))
        expect(getTreeItem('Left').getAttribute('aria-expanded')).toBe('true')
        expect(getTreeItem('Right').getAttribute('aria-expanded')).toBe('true')
        expect(modelValue.value).toEqual(['alpha'])
        expect(getTreeItem('Alpha').getAttribute('aria-selected')).toBe('true')
        expect(open.value).toBe(true)
        expect(events).toEqual([])
    })

    it('focuses the old ancestor when a child moves below a collapsed branch', async () => {
        const { nodes } = await mountUpdatingSelect({ expandRight: false })
        nodes.value = branches([alpha], [gamma, beta])
        await expect.poll(() => document.activeElement).toBe(getTreeItem('Left'))
        await pressKey(getTreeItem('Left'), 'ArrowDown')
        expect(document.activeElement).toBe(getTreeItem('Alpha'))
        expect(getTreeItem('Right').getAttribute('aria-expanded')).toBe('false')
    })

    it('keeps focus on the search input chosen by the parent during its update', async () => {
        const { nodes, search } = await mountUpdatingSelect({ focusSearchOnUpdate: true })
        nodes.value = branches([alpha], [gamma, beta])
        await nextTick()
        await nextTick()
        expect(document.activeElement).toBe(search)
    })

    it('returns focus to the trigger when the parent closes while removing the focused item', async () => {
        const { nodes, open, trigger } = await mountUpdatingSelect()
        nodes.value = branches([alpha], [gamma])
        open.value = false
        await expect.poll(() => document.activeElement).toBe(trigger)
        await expect.poll(() => document.querySelector('[role="tree"]')).toBeNull()
    })
})
