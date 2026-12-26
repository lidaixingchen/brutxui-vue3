import type { InjectionKey } from 'vue'
import type { TreeNode } from './tree-select-types'

export const treeSelectVisibleChildrenKey: InjectionKey<(node: TreeNode) => TreeNode[] | undefined> = Symbol('treeSelectVisibleChildren')

export function canNavigateTreeSelectNode(node: TreeNode, visibleChildren: TreeNode[] | undefined): boolean {
    return !node.disabled && (!node.children?.length || Boolean(visibleChildren?.length))
}

export function searchTreeSelectNodes(nodes: TreeNode[], query: string) {
    const lowerQuery = query.toLowerCase()
    const childrenByNode = new Map<TreeNode, TreeNode[]>()
    const expandedIds = new Set<string>()
    const matchedIds = new Set<string>()

    function collectMatches(items: TreeNode[]): TreeNode[] {
        const matches: TreeNode[] = []
        for (const node of items) {
            const matched = node.label.toLowerCase().includes(lowerQuery)
            if (matched) matchedIds.add(node.id)
            const children = node.children?.length ? collectMatches(node.children) : undefined
            if (children?.length) {
                childrenByNode.set(node, children)
                expandedIds.add(node.id)
            }
            if (matched || children?.length) matches.push(node)
        }
        return matches
    }

    return { nodes: collectMatches(nodes), childrenByNode, expandedIds, matchedIds }
}
