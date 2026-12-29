<script setup lang="ts">
import { computed, inject, ref, useId } from 'vue'
import { getDocument } from '@/lib/env'
import { Check, ChevronRight, Folder, FolderOpen } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { collectionItemAttrs } from '@/lib/collection-item-attributes'
import { getOwnedTreeItem, getTreeNavigationKey, getVisibleTreeItems, isEnabledTreeItem, treeItemAttrs, useTreeNodeRtl } from '@/lib/tree-focus'
import { treeSelectNodeVariants } from './tree-select-variants'
import { canNavigateTreeSelectNode, treeSelectVisibleChildrenKey } from './tree-select-search'
import { BASE_INDENT_TREE_SELECT, treeChevronBaseClass, treeChevronRtlClass, treeChevronExpandedClass, treeIndentStyle, treeLabelBaseClass, treeDecorationClasses, treeLabelAttrs } from '@/lib/tree-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import type { TreeNode } from './tree-select-types'

const ICON_SIZE_CLASSES = iconSizeVariants({ size: 'md' })
const treeItemRef = ref<HTMLDivElement | null>(null)
const rtl = useTreeNodeRtl(treeItemRef)

const contentId = `tree-select-content-${useId()}`

interface TreeSelectNodeProps {
    node: TreeNode
    selectedIds: Set<string>
    expandedIds: Set<string>
    depth?: number
    multiple?: boolean
    focusedId?: string
    highlightedId?: string
    variant?: 'default' | 'primary' | 'secondary'
}

const props = withDefaults(defineProps<TreeSelectNodeProps>(), {
    depth: 0,
    multiple: false,
    focusedId: undefined,
    highlightedId: undefined,
    variant: 'default',
})

const emit = defineEmits<{
    toggle: [id: string]
    select: [node: TreeNode]
    focus: [id: string]
    'pointer-enter': [id: string]
    'pointer-leave': [id: string]
}>()

const getVisibleChildren = inject(treeSelectVisibleChildrenKey, (node: TreeNode) => node.children)
const visibleChildren = computed(() => getVisibleChildren(props.node))
const enabled = computed(() => canNavigateTreeSelectNode(props.node, visibleChildren.value))
const hasVisibleChildren = computed(() => !!visibleChildren.value?.length)
const isLeaf = computed(() => !props.node.children?.length)
const isExpanded = computed(() => hasVisibleChildren.value && props.expandedIds.has(props.node.id))
const isSelected = computed(() => props.selectedIds.has(props.node.id))
const isFocusVisible = ref(false)

const itemClass = computed(() =>
    cn(
        treeSelectNodeVariants({
            variant: props.variant,
        })
    )
)

const indentStyle = computed(() => treeIndentStyle(props.depth, BASE_INDENT_TREE_SELECT))
const labelClasses = computed(() => cn(treeLabelBaseClass, 'flex-1'))

const chevronClasses = computed(() =>
    cn(ICON_SIZE_CLASSES, treeChevronBaseClass, isExpanded.value ? treeChevronExpandedClass : rtl.value && treeChevronRtlClass)
)
const checkSlotClasses = computed(() => cn(
    ICON_SIZE_CLASSES,
    'flex-shrink-0',
    !isLeaf.value && !isSelected.value && '@max-3xs/tree:hidden',
))
const checkClasses = computed(() => cn(ICON_SIZE_CLASSES, 'stroke-[3]'))
const spacerClasses = cn(ICON_SIZE_CLASSES, 'flex-shrink-0')

function handleClick() {
    if (!enabled.value) return
    if (isLeaf.value) {
        emit('select', props.node)
    } else if (hasVisibleChildren.value) {
        emit('toggle', props.node.id)
    }
}

function handleFocus(event: FocusEvent) {
    // 禁用节点不进焦点序列（roving tabindex），点击后也不应获得焦点资格
    if (!enabled.value) return
    isFocusVisible.value = event.target instanceof Element && event.target.matches(':focus-visible')
    emit('focus', props.node.id)
}

function getTreeItems(): HTMLElement[] {
    const doc = getDocument()
    if (!doc) return []
    const tree = doc.activeElement?.closest('[role="tree"]')
    if (!tree) return []
    return getVisibleTreeItems(tree)
}

function getNavigableTreeItems(allItems = getTreeItems()): HTMLElement[] {
    return allItems.filter(isEnabledTreeItem)
}

function focusAdjacent(direction: -1 | 1) {
    const doc = getDocument()
    if (!doc) return
    const allItems = getTreeItems()
    const navigableItems = new Set(getNavigableTreeItems(allItems))
    const activeEl = doc.activeElement
    const activeItem = activeEl instanceof HTMLElement ? activeEl.closest<HTMLElement>('[role="treeitem"]') : null
    const currentIndex = activeItem ? allItems.indexOf(activeItem) : -1
    for (let index = currentIndex + direction; index >= 0 && index < allItems.length; index += direction) {
        const item = allItems[index]
        if (navigableItems.has(item)) {
            item.focus()
            return
        }
    }
}

function focusParent() {
    const active = getDocument()?.activeElement
    const tree = active?.closest('[role="tree"]')
    if (!tree) return
    const currentItem = getOwnedTreeItem(tree, active ?? null)
    for (let parent = getOwnedTreeItem(tree, currentItem?.parentElement ?? null); parent; parent = getOwnedTreeItem(tree, parent.parentElement)) {
        if (isEnabledTreeItem(parent)) {
            parent.focus()
            return
        }
    }
}

function focusFirstChild() {
    const doc = getDocument()
    if (!doc) return
    const activeEl = doc.activeElement as HTMLElement | null
    if (!activeEl) return
    const currentItem = activeEl.closest('[role="treeitem"]')
    if (!currentItem) return
    const childGroup = currentItem.querySelector('[role="group"]')
    if (childGroup) {
        const firstChild = Array.from(childGroup.children)
            .filter((item): item is HTMLElement => item instanceof HTMLElement && item.getAttribute('role') === 'treeitem')
            .find((item) => item.getAttribute('aria-disabled') !== 'true')
        if (firstChild) firstChild.focus()
    }
}

function handleKeydown(e: KeyboardEvent) {
    if (!canHandleSelectionKey(e)) return
    const isTreeKey = e.key === 'Enter' ||
        e.key === ' ' ||
        e.key === 'ArrowRight' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp' ||
        e.key === 'Home' ||
        e.key === 'End'
    if (isTreeKey) e.stopPropagation()
    // 禁用节点仅拦截 Enter/Space 触发类按键，导航类按键（方向键/Home/End）仍可移走焦点
    if (!enabled.value && (e.key === 'Enter' || e.key === ' ')) return
    switch (getTreeNavigationKey(e.key, rtl.value)) {
        case 'Enter':
        case ' ':
            e.preventDefault()
            handleClick()
            break
        case 'expand':
            e.preventDefault()
            // 禁用节点不可展开/折叠，仅保留导航行为
            if (enabled.value && hasVisibleChildren.value && !isExpanded.value) {
                emit('toggle', props.node.id)
            } else if (isExpanded.value) {
                focusFirstChild()
            }
            break
        case 'collapse':
            e.preventDefault()
            // 禁用节点不可展开/折叠，仅保留导航行为
            if (enabled.value && isExpanded.value) {
                emit('toggle', props.node.id)
            } else {
                focusParent()
            }
            break
        case 'ArrowDown':
            e.preventDefault()
            focusAdjacent(1)
            break
        case 'ArrowUp':
            e.preventDefault()
            focusAdjacent(-1)
            break
        case 'Home': {
            e.preventDefault()
            getNavigableTreeItems()[0]?.focus()
            break
        }
        case 'End': {
            e.preventDefault()
            const items = getNavigableTreeItems()
            if (items.length > 0) items[items.length - 1].focus()
            break
        }
    }
}

function handleBlur() {
    isFocusVisible.value = false
}
</script>

<template>
    <div
        ref="treeItemRef"
        v-bind="treeItemAttrs(node.id)"
        class="focus:outline-hidden"
        :tabindex="enabled && focusedId === node.id ? 0 : -1"
        :aria-expanded="!isLeaf ? isExpanded : undefined"
        :aria-controls="isExpanded ? contentId : undefined"
        :aria-selected="isSelected"
        :aria-disabled="enabled ? undefined : true"
        @mousedown.self="!enabled && $event.preventDefault()"
        @blur="handleBlur"
        @focus="handleFocus"
        @keydown="handleKeydown"
    >
        <div
            :class="itemClass"
            :style="indentStyle"
            v-bind="collectionItemAttrs({ highlighted: highlightedId === node.id, focusVisible: isFocusVisible, disabled: !enabled })"
            @click="handleClick"
            @pointerenter="emit('pointer-enter', node.id)"
            @pointerleave="emit('pointer-leave', node.id)"
        >
            <ChevronRight
                v-if="hasVisibleChildren"
                :class="chevronClasses"
                aria-hidden="true"
            />
            <Folder v-else-if="!isLeaf" :class="spacerClasses" aria-hidden="true" />
            <span v-else :class="spacerClasses" />

            <FolderOpen v-if="isExpanded" :class="treeDecorationClasses" aria-hidden="true" />
            <Folder v-else-if="hasVisibleChildren" :class="treeDecorationClasses" aria-hidden="true" />
            <span v-else :class="treeDecorationClasses" />

            <span :class="labelClasses" v-bind="treeLabelAttrs">{{ node.label }}</span>
            <span :class="checkSlotClasses" aria-hidden="true">
                <Check v-if="isSelected" :class="checkClasses" />
            </span>
        </div>

        <div v-if="isExpanded" :id="contentId" role="group">
            <TreeSelectNode
                v-for="child in visibleChildren"
                :key="child.id"
                :node="child"
                :selected-ids="selectedIds"
                :expanded-ids="expandedIds"
                :depth="depth + 1"
                :multiple="multiple"
                :focused-id="focusedId"
                :highlighted-id="highlightedId"
                :variant="variant"
                @toggle="emit('toggle', $event)"
                @select="emit('select', $event)"
                @focus="emit('focus', $event)"
                @pointer-enter="emit('pointer-enter', $event)"
                @pointer-leave="emit('pointer-leave', $event)"
            />
        </div>
    </div>
</template>
