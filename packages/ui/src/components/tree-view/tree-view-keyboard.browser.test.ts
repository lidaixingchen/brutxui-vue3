import { afterEach, describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, onUpdated, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import TreeView from './TreeView.vue'
import type { SelectionMode, TreeNode } from './types'
import '../../../dist/styles.css'

let wrapper: ReturnType<typeof mount> | null = null

afterEach(() => {
    wrapper?.unmount()
    wrapper = null
})

function treeItem(label: string): HTMLElement {
    const item = Array.from(wrapper!.element.querySelectorAll<HTMLElement>('[role="treeitem"]'))
        .find(element => Array.from(element.firstElementChild?.children ?? [])
            .some(child => child.textContent?.trim() === label))
    if (!item) throw new Error(`Tree item missing: ${label}`)
    return item
}

it('拖动经过行首、内部和行尾时只更新放置标记', async () => {
    wrapper = mount(TreeView, { props: {
        nodes: [{ id: 'a', label: '来源' }, { id: 'b', label: '目标' }, { id: 'c', label: '下行' }],
        draggable: true,
    } })
    const source = treeItem('来源').firstElementChild!
    const target = treeItem('目标').firstElementChild!
    const below = treeItem('下行')
    const label = target.querySelector('[data-tree-label]')!
    const bounds = target.getBoundingClientRect()
    const top = below.getBoundingClientRect().top
    const edgeInset = 1
    const middle = bounds.top + bounds.height / 2
    const positions = [
        { clientY: bounds.top + edgeInset, edge: 'top' },
        { clientY: middle, edge: null },
        { clientY: bounds.bottom - edgeInset, edge: 'bottom' },
    ]
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true }))
    for (const { clientY, edge } of positions) {
        const event = new DragEvent('dragover', { clientY, bubbles: true, cancelable: true })
        label.dispatchEvent(event)
        await nextTick()
        expect(event.defaultPrevented).toBe(true)
        expect(target.getBoundingClientRect().height).toBe(bounds.height)
        expect(below.getBoundingClientRect().top).toBe(top)
        if (edge) {
            const style = getComputedStyle(target, '::before')
            expect(style.getPropertyValue(`border-${edge}-style`)).toBe('dashed')
            expect(parseFloat(style.getPropertyValue(`border-${edge}-width`))).toBeGreaterThan(0)
        } else {
            expect(target.classList.contains('bg-brutal-overlay-subtle')).toBe(true)
        }
    }
})

it.each(['ltr', 'rtl'])('%s 深层复选树从行首缩进并完整显示长名称', async dir => {
    const label = '阶段性成果归档_Version_20261221'
    const depth = 6
    const expanded = Array.from({ length: depth }, (_, index) => String(index))
    const root = expanded.reduceRight<TreeNode>((child, id) => ({
        id, label: `目录${id}`, children: [child],
    }), { id: 'file', label })
    wrapper = mount(TreeView, { props: {
        nodes: [root], selectionMode: 'checkbox', defaultExpanded: expanded,
    } })
    const tree = wrapper.element as HTMLElement
    tree.dir = dir
    tree.style.width = '16rem'
    const offset = (item: HTMLElement) => {
        const rect = item.firstElementChild!.firstElementChild!.getBoundingClientRect()
        const bounds = tree.getBoundingClientRect()
        return dir === 'rtl' ? bounds.right - rect.right : rect.left - bounds.left
    }
    expect(offset(treeItem('目录1'))).toBeGreaterThan(offset(treeItem('目录0')))
    const leaf = treeItem(label)
    const text = [...leaf.querySelectorAll('span')].find(span => span.textContent === label)!
    expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth)
    expect(tree.scrollWidth).toBeLessThanOrEqual(tree.clientWidth)
    const range = document.createRange()
    range.selectNodeContents(text)
    expect(range.getClientRects().length).toBeGreaterThan(1)
})

it('从右到左时左键展开并进入子级，右键返回并收起', async () => {
    wrapper = mount(TreeView, { props: { nodes: [
        { id: 'root', label: '文件夹', children: [{ id: 'leaf', label: '合同' }] },
    ] } })
    wrapper.element.setAttribute('dir', 'rtl')
    const root = treeItem('文件夹')
    root.focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(root.getAttribute('aria-expanded')).toBe('true')
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement).toBe(treeItem('合同'))
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(root)
    await userEvent.keyboard('{ArrowRight}')
    expect(root.getAttribute('aria-expanded')).toBe('false')
    const arrow = root.firstElementChild!.firstElementChild!
    await expect.poll(() => getComputedStyle(arrow).rotate).toBe('180deg')
    wrapper.element.setAttribute('dir', 'ltr')
    await userEvent.keyboard('{ArrowRight}')
    expect(root.getAttribute('aria-expanded')).toBe('true')
})

it('键盘重试加载时明确显示目标，并将焦点留在所属树项', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const load = vi.fn().mockRejectedValueOnce(new Error('加载失败'))
        .mockResolvedValueOnce([{ id: 'leaf', label: '明细', isLeaf: true }])
    try {
        wrapper = mount(TreeView, { props: {
            nodes: [{ id: 'root', label: '报表', isLeaf: false }],
            defaultExpanded: ['root'], lazy: true, retryOnError: true, load,
        } })
        const item = treeItem('报表')
        await expect.poll(() => item.querySelector('button')).toBeTruthy()
        const retry = item.querySelector('button')!
        expect(retry.getAttribute('aria-label')).toBe('重新加载报表')
        const minimumTarget = 24
        expect(retry.getBoundingClientRect().width).toBeGreaterThanOrEqual(minimumTarget)
        expect(retry.getBoundingClientRect().height).toBeGreaterThanOrEqual(minimumTarget)
        item.focus()
        await userEvent.tab()
        expect(document.activeElement).toBe(retry)
        await userEvent.keyboard('{Enter}')
        await expect.poll(() => item.textContent).toContain('明细')
        expect(document.activeElement).toBe(item)
        expect(load).toHaveBeenCalledTimes(2)
    } finally {
        log.mockRestore()
    }
})

function mountTree() {
    const nodes = ref<TreeNode[]>([
        {
            id: 'branch', label: 'Branch', children: [
                { id: 'blocked', label: 'Blocked', disabled: true },
                { id: 'ready', label: 'Ready' },
                { id: 'next', label: 'Next' },
            ],
        },
        { id: 'tail', label: 'Tail' },
    ])
    wrapper = mount(defineComponent({
        setup: () => () => h(TreeView, { nodes: nodes.value, defaultExpanded: ['branch'] }),
    }))
    return nodes
}

function mountTreeInTabOrder(initialValue: string | null, selectionMode: SelectionMode = 'single') {
    const nodes = ref<TreeNode[]>([
        { id: 'branch', label: 'Branch', children: [{ id: 'child', label: 'Child' }] },
        { id: 'tail', label: 'Tail' },
    ])
    const modelValue = ref(initialValue)
    const checkedIds = ref<string[]>([])
    const tree = ref<InstanceType<typeof TreeView> | null>(null)
    const before = ref<HTMLButtonElement | null>(null)
    const after = ref<HTMLButtonElement | null>(null)
    const selectedIds: (string | null)[] = []
    const nodeUpdates: TreeNode[][] = []

    wrapper = mount(defineComponent({
        setup: () => () => h('div', [
            h('button', { type: 'button', ref: before }, 'Before'),
            h(TreeView, {
                ref: tree,
                nodes: nodes.value,
                modelValue: modelValue.value,
                selectionMode,
                checkedIds: checkedIds.value,
                filterable: true,
                'onUpdate:modelValue': id => selectedIds.push(id),
                'onUpdate:checkedIds': ids => { checkedIds.value = ids },
                'onUpdate:nodes': value => { nodeUpdates.push(value) },
            }),
            h('button', { type: 'button', ref: after }, 'After'),
        ]),
    }))

    async function expectTabEntry(label?: string) {
        const item = label === undefined ? null : treeItem(label)
        before.value!.focus()
        await userEvent.tab()
        expect(document.activeElement).toBe(item ?? after.value)
        if (item) {
            await userEvent.tab()
            expect(document.activeElement).toBe(after.value)
        }
        await userEvent.tab({ shift: true })
        expect(document.activeElement).toBe(item ?? before.value)

        const tabStops = wrapper!.element.querySelectorAll('[role="treeitem"][tabindex="0"]:not([inert] *)')
        expect(tabStops).toHaveLength(item ? 1 : 0)
        if (item) expect(tabStops[0]).toBe(item)
    }

    return { nodes, modelValue, tree, selectedIds, nodeUpdates, expectTabEntry }
}

describe('TreeView sequential keyboard focus', () => {
    it('enters the first enabled item without a selection', async () => {
        const { expectTabEntry } = mountTreeInTabOrder(null)
        await expectTabEntry('Branch')
    })

    it('uses the controlled selection when its branch is expanded', async () => {
        const { modelValue, expectTabEntry, selectedIds } = mountTreeInTabOrder('child')
        await expectTabEntry('Branch')
        expect(treeItem('Branch').getAttribute('aria-selected')).toBe('false')
        expect(selectedIds).toEqual([])

        await userEvent.keyboard('{ArrowRight}')
        await expectTabEntry('Child')
        expect(treeItem('Child').getAttribute('aria-selected')).toBe('true')
        expect(selectedIds).toEqual(['branch'])

        treeItem('Branch').focus()
        await userEvent.keyboard('{ArrowLeft}')
        await expectTabEntry('Branch')

        modelValue.value = 'tail'
        await nextTick()
        await expectTabEntry('Tail')
    })

    it('recomputes the entry when nodes or their availability change', async () => {
        const { nodes, modelValue, tree, selectedIds, expectTabEntry } = mountTreeInTabOrder('tail')
        await expectTabEntry('Tail')

        tree.value!.filter('Branch')
        await nextTick()
        await expectTabEntry('Branch')
        expect(treeItem('Tail').getAttribute('aria-selected')).toBe('true')

        tree.value!.filter('')
        await nextTick()
        await expectTabEntry('Tail')

        nodes.value[1]!.disabled = true
        await nextTick()
        await expectTabEntry('Branch')

        nodes.value[1]!.disabled = false
        await nextTick()
        await expectTabEntry('Tail')

        nodes.value.pop()
        await nextTick()
        await expectTabEntry('Branch')
        expect(modelValue.value).toBe('tail')
        expect(selectedIds).toEqual([])

        nodes.value[0]!.disabled = true
        await nextTick()
        await expectTabEntry()

        nodes.value = []
        await nextTick()
        await expectTabEntry()
    })

    it('enters checkbox trees through the available tree item and preserves checking', async () => {
        const { nodes, modelValue, tree, selectedIds, expectTabEntry } = mountTreeInTabOrder('tail', 'checkbox')
        const tail = treeItem('Tail')
        const checkbox = tail.querySelector<HTMLButtonElement>('[role="checkbox"]')!

        await expectTabEntry('Tail')
        await userEvent.keyboard(' ')
        expect(tail.getAttribute('aria-checked')).toBe('true')
        expect(checkbox.getAttribute('aria-checked')).toBe('true')

        await userEvent.click(checkbox)
        expect(tail.getAttribute('aria-checked')).toBe('false')
        expect(checkbox.getAttribute('aria-checked')).toBe('false')
        expect(selectedIds).toEqual([])

        nodes.value[1]!.disabled = true
        await nextTick()
        expect(checkbox.disabled).toBe(true)
        await expectTabEntry('Branch')

        modelValue.value = 'child'
        tree.value!.filter('Child')
        await nextTick()
        await expectTabEntry('Child')

        tree.value!.filter('')
        await nextTick()
        await expectTabEntry('Branch')
    })

    it('keeps the active query and visible keyboard order after the parent replaces the tree', async () => {
        const { nodes, modelValue, tree, nodeUpdates, selectedIds, expectTabEntry } = mountTreeInTabOrder('child')
        tree.value!.filter('Child')
        await nextTick()
        await expectTabEntry('Child')

        nodes.value = [
            { id: 'branch', label: 'Branch', children: [{ id: 'child', label: 'Other label' }] },
            { id: 'middle', label: 'New branch', children: [{ id: 'new', label: 'Child result' }] },
            { id: 'tail', label: 'Child tail' },
            { id: 'hidden', label: 'Child hidden', hidden: true },
        ]
        await nextTick()
        expect(treeItem('Branch').getClientRects()).toHaveLength(0)
        expect(treeItem('Child hidden').getClientRects()).toHaveLength(0)
        await expectTabEntry('New branch')
        treeItem('New branch').focus()
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Child result'))
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Child tail'))
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Child tail'))
        expect(modelValue.value).toBe('child')
        expect(selectedIds).toEqual([])
        expect(nodeUpdates).toEqual([])
    })
})

describe('TreeView keyboard navigation in nested trees', () => {
    it('moves to exactly one enabled neighbor per key press', async () => {
        mountTree()
        treeItem('Branch').focus()
        await userEvent.keyboard('{ArrowRight}')
        expect(document.activeElement).toBe(treeItem('Ready'))

        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Next'))
        await userEvent.keyboard('{ArrowUp}')
        expect(document.activeElement).toBe(treeItem('Ready'))
    })

    it('continues navigation after the focused root becomes disabled', async () => {
        const nodes = mountTree()
        treeItem('Branch').focus()
        nodes.value[0]!.disabled = true
        await nextTick()

        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Ready'))
        await userEvent.keyboard('{End}')
        expect(document.activeElement).toBe(treeItem('Tail'))
    })

    it('continues from a newly disabled child in visible order', async () => {
        const nodes = mountTree()
        treeItem('Ready').focus()
        nodes.value[0]!.children![1]!.disabled = true
        await nextTick()

        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Next'))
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

function mountUpdatingTree({ expandRight = true, moveFocusOnUpdate = false, scrollable = false } = {}) {
    const nodes = ref(branches([alpha, beta], [gamma]))
    const before = ref<HTMLButtonElement | null>(null)
    const after = ref<HTMLButtonElement | null>(null)
    const viewport = ref<HTMLDivElement | null>(null)
    const events: unknown[] = []
    let pendingNodes: TreeNode[] | undefined
    wrapper = mount(defineComponent({
        setup() {
            onUpdated(() => {
                if (moveFocusOnUpdate) after.value?.focus()
                if (pendingNodes) {
                    nodes.value = pendingNodes
                    pendingNodes = undefined
                }
            })
            return () => h('div', [
                h('button', { ref: before }, 'Before'),
                h('div', {
                    ref: viewport,
                    style: scrollable ? { height: '4rem', overflowY: 'auto', overflowAnchor: 'none' } : undefined,
                }, [h(TreeView, {
                    nodes: nodes.value,
                    modelValue: 'alpha',
                    defaultExpanded: expandRight ? ['left', 'right'] : ['left'],
                    'onUpdate:modelValue': id => events.push(id),
                    'onUpdate:expanded': ids => events.push(ids),
                    onSelect: node => events.push(node),
                    onExpand: (id, expanded) => events.push([id, expanded]),
                })]),
                h('button', { ref: after }, 'After'),
            ])
        },
    }))
    function replaceInSameFlush(first: TreeNode[], last: TreeNode[]) {
        pendingNodes = last
        nodes.value = first
    }
    return { nodes, before, after, viewport, events, replaceInSameFlush }
}

async function focusBeta(before: HTMLButtonElement) {
    before.focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(treeItem('Alpha'))
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(treeItem('Beta'))
}

describe('TreeView focus continuity after a parent updates nodes', () => {
    it.each([
        { name: 'reorders', updated: branches([beta, alpha], [gamma]), sameItem: true, focus: 'Beta', next: 'Alpha' },
        { name: 'moves', updated: branches([alpha], [gamma, beta]), sameItem: false, focus: 'Beta', next: 'Tail' },
        { name: 'removes', updated: branches([alpha], [gamma]), sameItem: false, focus: 'Left', next: 'Alpha' },
        { name: 'removes the ancestor of', updated: branches([], [gamma, alpha]).slice(1), sameItem: false, focus: 'Right', next: 'Gamma' },
        { name: 'renames', updated: branches([alpha, { ...beta, label: 'Renamed' }], [gamma]), sameItem: true, focus: 'Renamed', next: 'Right' },
        { name: 'moves and disables', updated: branches([alpha], [gamma, { ...beta, disabled: true }]), sameItem: false, focus: 'Left', next: 'Alpha' },
    ])('$name the focused item', async ({ updated, sameItem, focus, next }) => {
        const { nodes, before, events } = mountUpdatingTree()
        await focusBeta(before.value!)
        const original = document.activeElement

        nodes.value = updated
        await nextTick()
        await expect.poll(() => document.activeElement).toBe(treeItem(focus))
        expect(document.activeElement === original).toBe(sameItem)

        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem(next))
        const entries = wrapper!.element.querySelectorAll('[role="treeitem"][tabindex="0"]')
        expect(entries).toHaveLength(1)
        expect(entries[0]).toBe(treeItem('Alpha'))
        expect(treeItem('Alpha').getAttribute('aria-selected')).toBe('true')
        expect(events).toEqual([])
    })

    it('focuses the old ancestor when a child moves below a collapsed branch', async () => {
        const { nodes, before } = mountUpdatingTree({ expandRight: false })
        await focusBeta(before.value!)
        nodes.value = branches([alpha], [gamma, beta])
        await expect.poll(() => document.activeElement).toBe(treeItem('Left'))
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Alpha'))
        expect(treeItem('Right').getAttribute('aria-expanded')).toBe('false')
    })

    it('keeps focus on the control chosen by the parent during its update', async () => {
        const { nodes, before, after } = mountUpdatingTree({ moveFocusOnUpdate: true })
        await focusBeta(before.value!)
        nodes.value = branches([alpha], [gamma, beta])
        await nextTick()
        await nextTick()
        expect(document.activeElement).toBe(after.value)
    })

    it('restores focus using the last data when the parent updates again in the same flush', async () => {
        const { before, replaceInSameFlush } = mountUpdatingTree()
        await focusBeta(before.value!)
        replaceInSameFlush(branches([alpha], [gamma]), branches([alpha], [gamma, beta]))
        await nextTick()
        await expect.poll(() => document.activeElement).toBe(treeItem('Beta'))
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Tail'))
    })

    it.each(['outside', 'inside'])('keeps closed node payloads unread when toggling another branch with focus %s', async (focus) => {
        let reads = 0
        const before = ref<HTMLButtonElement | null>(null)
        const hiddenNodeCount = 64
        const nodes: TreeNode[] = [
            { id: 'toggle', label: 'Toggle', children: [alpha] },
            {
                id: 'hidden', label: 'Closed',
                children: Array.from({ length: hiddenNodeCount }, (_, index) => ({
                    id: `closed-${index}`,
                    label: `Closed ${index}`,
                    data: { get metric() { reads++; return index } },
                })),
            },
        ]
        wrapper = mount(defineComponent({
            setup: () => () => h('div', [
                h('button', { ref: before }, 'Before'),
                h(TreeView, { nodes }),
            ]),
        }))
        before.value!.focus()
        if (focus === 'inside') await userEvent.tab()
        const active = document.activeElement
        const toggle = treeItem('Toggle')
        const row = toggle.firstElementChild as HTMLElement
        reads = 0
        row.click()
        await nextTick()
        expect(toggle.getAttribute('aria-expanded')).toBe('true')
        row.click()
        await nextTick()
        expect(toggle.getAttribute('aria-expanded')).toBe('false')
        expect(document.activeElement).toBe(active)
        expect(reads).toBe(0)
    })

    it('keeps the viewport scroll offset when restoring focus below the viewport', async () => {
        const { nodes, before, viewport } = mountUpdatingTree({ scrollable: true })
        await focusBeta(before.value!)
        const list = viewport.value!
        list.scrollTop = 0
        nodes.value = branches([alpha], [
            ...Array.from({ length: 20 }, (_, index) => ({ id: `extra-${index}`, label: `Extra ${index}` })),
            beta,
        ])
        await nextTick()
        await expect.poll(() => document.activeElement).toBe(treeItem('Beta'))
        expect(treeItem('Beta').getBoundingClientRect().top).toBeGreaterThan(list.getBoundingClientRect().bottom)
        expect(list.scrollTop).toBe(0)
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Tail'))
        expect(list.scrollTop).toBeGreaterThan(0)
    })

    it('leaves Tab on the next control when the focused tree becomes empty', async () => {
        const { nodes, before, after } = mountUpdatingTree()
        await focusBeta(before.value!)
        nodes.value = []
        await nextTick()
        await nextTick()
        expect(document.activeElement).toBe(document.body)
        before.value!.focus()
        await userEvent.tab()
        expect(document.activeElement).toBe(after.value)
    })

    it('limits focus recovery to the nearest tree', async () => {
        const { nodes } = mountUpdatingTree()
        const innerHost = document.createElement('div')
        treeItem('Beta').append(innerHost)
        const inner = mount(TreeView, { attachTo: innerHost, props: { nodes: [beta] } })
        try {
            treeItem('Beta').focus()
            await userEvent.tab()
            expect(document.activeElement).toBe(inner.element.querySelector('[role="treeitem"]'))

            nodes.value = branches([alpha], [gamma, beta])
            await nextTick()
            await nextTick()
            expect(document.activeElement).toBe(document.body)
        } finally {
            inner.unmount()
        }
    })
})

async function mountLoadingTree(echoNodes: boolean) {
    const nodes = ref<TreeNode[]>(branches([alpha, beta], [gamma]))
    const before = ref<HTMLButtonElement | null>(null)
    let finishLoad!: (loadedNodes: TreeNode[]) => void
    const load = () => new Promise<TreeNode[]>(resolve => { finishLoad = resolve })
    wrapper = mount(defineComponent({
        setup: () => () => h('div', [
            h('button', { ref: before }, 'Before'),
            h(TreeView, {
                nodes: nodes.value,
                modelValue: 'alpha',
                lazy: true,
                load,
                'onUpdate:nodes': next => {
                    if (echoNodes) nodes.value = next
                },
            }),
        ]),
    }))
    before.value!.focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(treeItem('Left'))
    await userEvent.keyboard('{ArrowRight}{ArrowDown}{ArrowDown}')
    expect(document.activeElement).toBe(treeItem('Beta'))
    return { nodes, finishLoad }
}

describe('TreeView focus continuity after in-place node updates', () => {
    it('hands focus back to the branch when an asynchronous load removes a focused child', async () => {
        const { finishLoad } = await mountLoadingTree(false)
        finishLoad([alpha])
        await expect.poll(() => document.activeElement).toBe(treeItem('Left'))
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Alpha'))
    })

    it('restores the keyed row after its parent reverses the echoed child array in place', async () => {
        const { nodes, finishLoad } = await mountLoadingTree(true)
        finishLoad([alpha, beta])
        await expect.poll(() => nodes.value[0]?.loaded).toBe(true)
        const row = treeItem('Beta')
        expect(document.activeElement).toBe(row)

        nodes.value[0]!.children!.reverse()
        await nextTick()
        await expect.poll(() => document.activeElement).toBe(row)
        await userEvent.keyboard('{ArrowDown}')
        expect(document.activeElement).toBe(treeItem('Alpha'))
    })
})
