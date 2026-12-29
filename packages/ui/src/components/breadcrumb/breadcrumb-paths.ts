import { Comment, Fragment, h, isVNode, Text, type FunctionalComponent, type VNodeChild } from 'vue'
import BreadcrumbItem from './BreadcrumbItem.vue'
import BreadcrumbPathItem from './BreadcrumbPathItem.vue'
import BreadcrumbSeparator from './BreadcrumbSeparator.vue'

// 分隔符和后一个路径共享列表项，换行时一起移动，读屏只统计实际路径。
function renderPaths(nodes: VNodeChild[], items: VNodeChild[] = []): VNodeChild[] {
    for (const node of nodes) {
        if (Array.isArray(node)) {
            renderPaths(node, items)
            continue
        }
        if (!isVNode(node)) {
            if (typeof node === 'number' || (typeof node === 'string' && node.trim())) items.push(node)
            continue
        }
        if (node.type === Comment || (node.type === Text && !String(node.children).trim())) continue
        if (node.type === Fragment && Array.isArray(node.children)) {
            if (node.key === null) renderPaths(node.children, items)
            else items.push(h(Fragment, { key: node.key }, renderPaths(node.children)))
            continue
        }
        const previous = items.at(-1)
        if (node.type === BreadcrumbItem && isVNode(previous) && previous.type === BreadcrumbSeparator) {
            items.pop()
            items.push(h(BreadcrumbPathItem, { key: node.key ?? previous.key ?? undefined }, () => [previous, node]))
        } else {
            items.push(node)
        }
    }
    return items
}

export const BreadcrumbPaths: FunctionalComponent = (_, { slots }) =>
    renderPaths(slots.default?.() ?? [])
