<script setup lang="ts">
import { Comment, computed, defineComponent, Fragment, h, isVNode, provide, Text, type VNodeChild } from 'vue'
import { cn } from '@/lib/utils'
import BreadcrumbItem from './BreadcrumbItem.vue'
import BreadcrumbSeparator from './BreadcrumbSeparator.vue'
import { breadcrumbPartTag } from './breadcrumb-key'
import { breadcrumbListVariants } from './breadcrumb-variants'

// 契约：BreadcrumbList 自身无 aria-label，可访问性语义由外层 Breadcrumb 的
// `<nav aria-label="breadcrumb.label">` 提供，独立使用时须自行包裹带命名标签的 nav
interface BreadcrumbListProps {
    class?: string
    /** 档案插片形态：链接渲染为文件夹标签插片 */
    variant?: 'default' | 'folder'
}

const props = withDefaults(defineProps<BreadcrumbListProps>(), {
    class: undefined,
    variant: 'default',
})

const classes = computed(() =>
    cn(breadcrumbListVariants({ variant: props.variant }), props.class)
)

provide(breadcrumbPartTag, 'li')

// 分隔符和后一个路径共享列表项，换行时一起移动，读屏只统计实际路径。
const PathItem = defineComponent({
    setup(_, { slots }) {
        provide(breadcrumbPartTag, 'span')
        return () => h('li', { class: 'inline-flex min-w-0 max-w-full items-center' }, slots.default?.())
    },
})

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
            items.push(h(PathItem, { key: node.key ?? previous.key ?? undefined }, () => [previous, node]))
        } else {
            items.push(node)
        }
    }
    return items
}

const RenderItems = defineComponent({
    setup(_, { slots }) {
        return () => renderPaths(slots.default?.() ?? [])
    },
})
</script>

<template>
    <ol class="breadcrumb-list" :class="classes">
        <RenderItems>
            <slot />
        </RenderItems>
    </ol>
</template>
