import type { CheckState, TreeNode } from './types'
import type { ComputedRef, InjectionKey } from 'vue'

export type { CheckState } from './types'

export const TREE_CHECK_STATES_KEY: InjectionKey<ComputedRef<ReadonlyMap<string, CheckState>>> = Symbol('TreeViewCheckStates')
export const TREE_TAB_STOP_ID_KEY: InjectionKey<ComputedRef<string | undefined>> = Symbol('TreeViewTabStopId')
export const TREE_FILTER_VISIBLE_IDS_KEY: InjectionKey<ComputedRef<ReadonlySet<string> | undefined>> = Symbol('TreeViewFilterVisibleIds')

export function isTreeViewLeaf(node: TreeNode, lazy: boolean): boolean {
    return node.isLeaf ?? ((!lazy || Boolean(node.loaded)) && !node.children?.length)
}

interface TreeEntry {
    node: TreeNode
    parent?: TreeNode
}

function* subtreeEntries(root: TreeNode) {
    const stack: TreeEntry[] = [{ node: root }]
    while (stack.length) {
        const entry = stack.pop()!
        yield entry
        const children = entry.node.children
        if (!children) continue
        for (let index = children.length - 1; index >= 0; index--) {
            stack.push({ node: children[index]!, parent: entry.node })
        }
    }
}

export function createTreeIndex(roots: readonly TreeNode[]) {
    const nodes = new Map<string, TreeNode>()
    const parents = new Map<string, TreeNode>()
    for (const root of roots) {
        for (const { node, parent } of subtreeEntries(root)) {
            nodes.set(node.id, node)
            if (parent) parents.set(node.id, parent)
        }
    }
    return { nodes, parents }
}

export function getAllDescendantIds(node: TreeNode): string[] {
    return Array.from(subtreeEntries(node), entry => entry.node.id)
}

export function getCheckState(node: TreeNode, checkedIds: Set<string>): CheckState {
    let total = 0
    let checked = 0
    for (const { node: item } of subtreeEntries(node)) {
        if (item !== node && item.disabled) continue
        total++
        if (checkedIds.has(item.id)) checked++
    }
    return resolveCheckState(total, checked)
}

interface TreeNodeCheckSummary {
    total: number
    checked: number
}

function resolveCheckState(total: number, checked: number): CheckState {
    if (checked === total) return 'checked'
    if (checked === 0) return 'unchecked'
    return 'indeterminate'
}

export function getCheckStateMap(
    nodes: readonly TreeNode[],
    checkedIds: ReadonlySet<string>,
): ReadonlyMap<string, CheckState> {
    return createTreeCheckIndex(createTreeIndex(nodes), checkedIds).states
}

export function createTreeCheckIndex(tree: ReturnType<typeof createTreeIndex>, checkedIds: ReadonlySet<string>) {
    const states = new Map<string, CheckState>()
    const summaries = new Map<string, TreeNodeCheckSummary>()

    // 索引按先序写入。逆序汇总时，每个子节点的勾选状态都已就绪。
    for (const node of Array.from(tree.nodes.values()).reverse()) {
        let total: number = node.disabled ? 0 : 1
        let checked: number = !node.disabled && checkedIds.has(node.id) ? 1 : 0
        const children: TreeNode[] | undefined = node.children
        if (children) {
            for (const child of children) {
                const childSummary: TreeNodeCheckSummary = summaries.get(child.id)!
                total += childSummary.total
                checked += childSummary.checked
            }
        }

        summaries.set(node.id, { total, checked })
        const stateTotal: number = total + (node.disabled ? 1 : 0)
        const stateChecked: number = checked + (node.disabled && checkedIds.has(node.id) ? 1 : 0)
        states.set(node.id, resolveCheckState(stateTotal, stateChecked))
    }

    function toggle(node: TreeNode) {
        const select = states.get(node.id) === 'unchecked'
        const next = new Set(checkedIds)
        for (const { node: item } of subtreeEntries(node)) {
            if (item.disabled) continue
            if (select) next.add(item.id)
            else next.delete(item.id)
        }

        // 只更新当前路径。兄弟分支复用勾选摘要，禁用节点自身的值保持原样。
        let current = node
        let complete = select
        let parent = tree.parents.get(current.id)
        while (parent) {
            complete = complete && parent.children!.every(child => {
                if (child.id === current.id) return true
                const { checked, total } = summaries.get(child.id)!
                return checked === total
            })
            if (!parent.disabled) {
                if (complete) next.add(parent.id)
                else next.delete(parent.id)
            }
            current = parent
            parent = tree.parents.get(current.id)
        }
        return { checked: select, ids: Array.from(next) }
    }

    return { states, toggle }
}

function cloneTreeAndExtract(nodes: TreeNode[], dragId: string): [TreeNode[], TreeNode | null] {
    let extracted: TreeNode | null = null

    function clone(list: TreeNode[]): TreeNode[] {
        const result: TreeNode[] = []
        for (const node of list) {
            if (node.id === dragId) {
                extracted = cloneNode(node)
                continue
            }
            result.push(cloneNode(node))
        }
        return result
    }

    function cloneNode(node: TreeNode): TreeNode {
        return {
            ...node,
            // 递归走 clone()：既做深拷贝，又能在每个层级检查并提取嵌套的 dragId 节点
            children: node.children ? clone(node.children) : undefined,
        }
    }

    const newNodes = clone(nodes)
    return [newNodes, extracted]
}

function insertNode(
    nodes: TreeNode[],
    dropId: string,
    extracted: TreeNode,
    dropType: 'before' | 'after' | 'inner'
): boolean {
    for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i]
        if (node.id === dropId) {
            if (dropType === 'before') {
                nodes.splice(i, 0, extracted)
                return true
            } else if (dropType === 'after') {
                nodes.splice(i + 1, 0, extracted)
                return true
            } else if (dropType === 'inner') {
                if (!node.children) {
                    node.children = []
                }
                node.children.push(extracted)
                node.isLeaf = false
                return true
            }
        }
        if (node.children && node.children.length > 0) {
            const inserted = insertNode(node.children, dropId, extracted, dropType)
            if (inserted) return true
        }
    }
    return false
}

export function cloneTree(nodes: TreeNode[]): TreeNode[] {
    return nodes.map((node: TreeNode) => ({
        ...node,
        children: node.children ? cloneTree(node.children) : undefined,
    }))
}

export function moveNode(
    nodes: TreeNode[],
    dragId: string,
    dropId: string,
    dropType: 'before' | 'after' | 'inner'
): TreeNode[] {
    const [treeWithoutDrag, dragNode] = cloneTreeAndExtract(nodes, dragId)
    if (!dragNode || !insertNode(treeWithoutDrag, dropId, dragNode, dropType)) return nodes
    return treeWithoutDrag
}
