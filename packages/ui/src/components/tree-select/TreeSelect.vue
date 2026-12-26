<script setup lang="ts">
import { computed, nextTick, provide, ref, shallowRef, useId, watch } from 'vue'
import { ChevronsUpDown } from '@lucide/vue'
import SelectionControl from '../button/SelectionControl.vue'
import { cn } from '@/lib/utils'
import { selectionClearSlotClasses, clearableTextClasses } from '@/lib/clearable-trigger-variants'
import { getVisibleTreeItems, isEnabledTreeItem, treeRtlKey, useTreeFocusContinuity, useTreePointerHighlight } from '@/lib/tree-focus'
import { useElementRtl } from '@/lib/element-direction'
import { PopoverRoot } from 'reka-ui'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import PopoverContent from '../popover/PopoverContent.vue'
import Input from '../input/Input.vue'
import { selectionMessageClasses } from '@/lib/floating-content-variants'
import { pageSelectionMessage } from '@/lib/option-viewport'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { useSelectionPanelName } from '@/lib/selection-panel-name'
import { useLocale } from '@/composables/useLocale'
import { useClearableSelection } from '@/composables/useClearableSelection'
import { getSelectionArrow, useSelectionOpen } from '@/composables/useSelectionOpen'
import { useSelectableTrigger } from '@/composables/useSelectableTrigger'
import { useSelectionDisplayText } from '@/composables/useSelectionDisplayText'
import { treeSelectControlVariants, treeSelectControlTriggerVariants, treeSelectTriggerVariants, treeSelectContentVariants } from './tree-select-variants'
import { canNavigateTreeSelectNode, searchTreeSelectNodes, treeSelectVisibleChildrenKey } from './tree-select-search'
import { type TreeNode } from './tree-select-types'
import { type VariantProps } from 'class-variance-authority'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import TreeSelectNode from './TreeSelectNode.vue'

type TreeSelectVariantProps = VariantProps<typeof treeSelectTriggerVariants>
type TreeSelectModelValue = string | string[] | undefined

interface TreeSelectProps {
    /** 树形数据 */
    nodes: TreeNode[]
    /** 选中值（单选为 string，多选为 string[]） */
    modelValue?: string | string[]
    /** 受控展开状态（与 update:open 配合实现 v-model:open） */
    open?: boolean
    /** 是否支持多选 */
    multiple?: boolean
    /** 是否可搜索 */
    searchable?: boolean
    /** 占位文本 */
    placeholder?: string
    /** 搜索框占位文本 */
    searchPlaceholder?: string
    /** 无结果文本 */
    emptyText?: string
    /** 是否可清除 */
    clearable?: boolean
    /** 是否禁用 */
    disabled?: boolean
    /** 尺寸 */
    size?: NonNullable<TreeSelectVariantProps['size']>
    /** 触发器 ID，用于关联可见 Label。 */
    id?: string
    /** ARIA 标签 */
    ariaLabel?: string
    /** 关联名称元素的 ID，优先于 ariaLabel。 */
    ariaLabelledby?: string
    /** 最多显示标签数（多选模式） */
    maxDisplay?: number
    /** 下拉列表最大高度（CSS 值） */
    maxHeight?: string
    /** 下拉列表自定义类名 */
    dropdownClass?: string
    /** 自定义类名 */
    class?: string
    /** 主图标尺寸 */
    iconSize?: IconSize
    /** 下拉项的变体（选中高亮颜色） */
    itemVariant?: 'default' | 'primary' | 'secondary'
}

const props = withDefaults(defineProps<TreeSelectProps>(), {
    modelValue: undefined,
    open: undefined,
    multiple: false,
    searchable: true,
    placeholder: undefined,
    searchPlaceholder: undefined,
    emptyText: undefined,
    clearable: false,
    disabled: false,
    size: 'default',
    id: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    maxDisplay: 3,
    maxHeight: '15rem',
    dropdownClass: undefined,
    class: undefined,
    iconSize: 'md',
    itemVariant: 'default',
})

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('treeSelect.placeholder'))
const resolvedSearchPlaceholder = computed(() => props.searchPlaceholder ?? t('treeSelect.searchPlaceholder'))
const resolvedEmptyText = computed(() => props.emptyText ?? t('treeSelect.emptyText'))
const resolvedAriaLabelledby = computed(() => props.ariaLabelledby?.trim() || undefined)
const resolvedAriaLabel = computed(() => resolvedAriaLabelledby.value
    ? undefined
    : props.ariaLabel?.trim() || undefined
)

const emit = defineEmits<{
    'update:modelValue': [value: string | string[] | undefined]
    'update:open': [value: boolean]
    'select': [node: TreeNode | TreeNode[] | undefined]
    'open-change': [open: boolean]
}>()

const { open, handleTriggerArrow } = useSelectionOpen({
    openProp: () => props.open,
    disabled: () => props.disabled,
    emitUpdateOpen: value => emit('update:open', value),
})
const query = ref('')
const searchQuery = computed({
    get: () => props.searchable ? query.value : '',
    set: (value: string) => {
        if (props.searchable) query.value = value
    },
})
// 使用 shallowRef 避免对 Set 进行深层响应式转换
const expandedIds = shallowRef<Set<string>>(new Set())
const focusedId = ref<string | undefined>(undefined)
const treeRef = ref<HTMLElement | null>(null)
const { pointerHighlightedId, handleNodePointerEnter, handleNodePointerLeave } = useTreePointerHighlight(treeRef, query)
const highlightedId = computed(() => pointerHighlightedId.value ?? focusedId.value)

// 迭代式扁平化所有节点（用于查找）- 避免递归栈溢出
function flattenNodes(nodes: TreeNode[]): TreeNode[] {
    const result: TreeNode[] = []
    const stack = [...nodes]

    while (stack.length > 0) {
        const node = stack.pop()!
        result.push(node)
        if (node.children?.length) {
            for (let i = node.children.length - 1; i >= 0; i--) {
                stack.push(node.children[i])
            }
        }
    }
    return result
}

const allNodes = computed(() => flattenNodes(props.nodes))

const nodeMap = computed(() => {
    const map = new Map<string, TreeNode>()
    for (const node of allNodes.value) {
        map.set(node.id, node)
    }
    return map
})

// 查找节点 (O(1))
function findNodeById(id: string): TreeNode | undefined {
    return nodeMap.value.get(id)
}

// 单选模式：选中的节点
const selectedNode = computed(() => {
    if (props.multiple || !props.modelValue || typeof props.modelValue !== 'string') return undefined
    return findNodeById(props.modelValue)
})

// 多选模式：选中的节点列表
const selectedNodes = computed(() => {
    if (!props.multiple || !Array.isArray(props.modelValue)) return []
    return props.modelValue.map(findNodeById).filter((n): n is TreeNode => n != null)
})

// 选中 ID 集合（用于递归组件）
const selectedIds = computed(() => {
    if (props.multiple && Array.isArray(props.modelValue)) {
        return new Set(props.modelValue)
    }
    if (typeof props.modelValue === 'string' && props.modelValue) {
        return new Set([props.modelValue])
    }
    return new Set<string>()
})

const displayNodes = computed(() => {
    if (props.multiple) return selectedNodes.value
    return selectedNode.value ? [selectedNode.value] : []
})

const displayText = useSelectionDisplayText({
    selectedItems: displayNodes,
    placeholder: resolvedPlaceholder,
    multiple: () => props.multiple,
    maxDisplay: () => props.maxDisplay,
    getLabel: (node) => node.label,
    formatCount: (count) => t('treeSelect.selectedCount', { count }),
})

const searchResults = computed(() => searchQuery.value ? searchTreeSelectNodes(props.nodes, searchQuery.value) : undefined)
const filteredNodes = computed(() => searchResults.value?.nodes ?? props.nodes)

function getVisibleChildren(node: TreeNode): TreeNode[] | undefined {
    const results = searchResults.value
    return results ? results.childrenByNode.get(node) : node.children
}

provide(treeSelectVisibleChildrenKey, getVisibleChildren)

let preSearchExpanded: Set<string> | undefined
watch(searchResults, (results) => {
    if (results) {
        preSearchExpanded ??= new Set(expandedIds.value)
        expandedIds.value = new Set([...preSearchExpanded, ...results.expandedIds])
    } else if (preSearchExpanded) {
        expandedIds.value = preSearchExpanded
        preSearchExpanded = undefined
    }
})

function getVisibleFocusableNodes(nodes: TreeNode[]): TreeNode[] {
    const visibleNodes: TreeNode[] = []
    const stack = [...nodes].reverse()

    while (stack.length > 0) {
        const node = stack.pop()!
        const children = getVisibleChildren(node)
        if (canNavigateTreeSelectNode(node, children)) visibleNodes.push(node)

        if (!children || !expandedIds.value.has(node.id)) continue
        for (let index = children.length - 1; index >= 0; index--) {
            stack.push(children[index])
        }
    }

    return visibleNodes
}

const visibleFocusableNodes = computed(() => getVisibleFocusableNodes(filteredNodes.value))

const visibleMatches = computed(() => {
    const matches = searchResults.value?.matchedIds
    const nodes = visibleFocusableNodes.value
    return matches ? nodes.filter(node => matches.has(node.id)) : nodes
})

const emptyRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
provide(treeRtlKey, useElementRtl(treeRef))

function getSearchInput() {
    return contentRef.value?.querySelector<HTMLInputElement>('input[type="text"]') ?? null
}

// 搜索框和可导航节点都缺席时，触发器继续接收空态翻页和数据到达后的方向键。
function handleOpenAutoFocus(event: Event) {
    if (!props.searchable && !visibleFocusableNodes.value.length) event.preventDefault()
}

function handleTriggerKeydown(event: KeyboardEvent) {
    if (props.disabled) return
    if (event.key === 'Enter' || event.key === ' ') {
        if (!canHandleSelectionKey(event)) return
        event.preventDefault()
        open.value = !open.value
        return
    }
    if (!open.value) return handleTriggerArrow(event)
    if (event.key === 'Escape' && canHandleSelectionKey(event)) {
        open.value = false
        return
    }
    handlePanelKeydown(event)
}

function handlePanelKeydown(event: KeyboardEvent) {
    if (emptyRef.value) return pageSelectionMessage(event, emptyRef.value)
    const key = getSelectionArrow(event, 'panel')
    if (!key || !treeRef.value) return

    const nodes = visibleMatches.value
    const match = key === 'ArrowDown' ? nodes[0] : nodes.at(-1)
    if (!match) return
    const target = getVisibleTreeItems(treeRef.value).find(item => item.dataset.treeNodeId === match.id)
    if (!target) return
    event.preventDefault()
    target.focus()
}

watch(() => props.searchable, async (searchable) => {
    if (searchable) return
    query.value = ''

    const input = getSearchInput()
    if (!input || input.ownerDocument.activeElement !== input) return

    // 等待搜索框卸载并恢复展开状态，再确认焦点仍需交接。
    await nextTick()
    const tree = treeRef.value
    if (!open.value || props.searchable || !tree) return
    const { activeElement, body } = input.ownerDocument
    if (activeElement !== input && activeElement !== body) return

    const items = getVisibleTreeItems(tree).filter(isEnabledTreeItem)
    const current = items.find(item => item.dataset.treeNodeId === focusedId.value)
    const target = current ?? items[0] ?? triggerRef.value
    target?.focus({ preventScroll: true })
})

useTreeFocusContinuity(treeRef, () => open.value ? visibleFocusableNodes.value : undefined, {
    enabled: () => open.value,
    getEmptyTarget: () => (props.searchable ? getSearchInput() : null) ?? triggerRef.value,
})

// 保持焦点落在当前实际展示的可用节点中，避免搜索或折叠后焦点留在已隐藏项上。
watch([open, visibleFocusableNodes], ([isOpen, nodes]) => {
    if (!isOpen) return
    // 查询时优先高亮直接命中的节点，祖先仍可通过树内导航访问。
    const input = getSearchInput()
    const match = visibleMatches.value[0]
    if (searchResults.value && input && input === input.ownerDocument.activeElement && match) {
        focusedId.value = match.id
        return
    }
    if (nodes.some((node) => node.id === focusedId.value)) return
    focusedId.value = nodes[0]?.id
}, { flush: 'post' })

// 更新焦点节点（roving tabindex）
function handleNodeFocus(id: string) {
    focusedId.value = id
}

// 切换展开
function toggleExpand(id: string) {
    const nextSet = new Set(expandedIds.value)
    if (nextSet.has(id)) {
        nextSet.delete(id)
    } else {
        nextSet.add(id)
    }
    expandedIds.value = nextSet
}

// 选择节点
function handleSelect(node: TreeNode) {
    if (node.disabled) return

    if (props.multiple) {
        // 类型验证：多选模式下 modelValue 应为数组
        if (props.modelValue !== undefined && !Array.isArray(props.modelValue)) {
            emit('update:modelValue', [node.id])
            emit('select', [node])
            return
        }

        const current = Array.isArray(props.modelValue) ? [...props.modelValue] : []
        const index = current.indexOf(node.id)
        if (index >= 0) {
            current.splice(index, 1)
        } else {
            current.push(node.id)
        }
        emit('update:modelValue', current)
        emit('select', current.map(findNodeById).filter((n): n is TreeNode => n != null))
    } else {
        emit('update:modelValue', node.id)
        emit('select', node)
        open.value = false
        searchQuery.value = ''
    }
}

const { showClear, handleClear } = useClearableSelection<TreeSelectModelValue>({
    modelValue: () => props.modelValue,
    clearable: () => props.clearable,
    focusTrigger,
    disabled: () => props.disabled,
    emptyValue: () => props.multiple ? [] : undefined,
    onClear: (emptyValue) => {
        emit('update:modelValue', emptyValue)
        emit('select', props.multiple ? [] : undefined)
    },
})

watch(open, (isOpen) => {
    emit('open-change', isOpen)
    if (!isOpen) {
        searchQuery.value = ''
        focusedId.value = undefined
    }
})

const { triggerClasses } = useSelectableTrigger<TreeSelectModelValue>({
    modelValue: () => props.modelValue,
    baseClass: () => cn(treeSelectTriggerVariants({ size: props.size, disabled: props.disabled }), treeSelectControlTriggerVariants({ disabled: props.disabled })),
    class: () => props.class,
})
const triggerIdAttrs = computed(() => props.id?.trim() ? { id: props.id.trim() } : {})
const controlClasses = computed(() => cn(treeSelectControlVariants({ disabled: props.disabled })))
const contentClasses = treeSelectContentVariants()

const triggerIconClasses = computed(() =>
    cn('shrink-0 opacity-50 stroke-3', iconSizeVariants({ size: props.iconSize }))
)

const triggerRef = ref<HTMLElement | null>(null)
const panelName = useSelectionPanelName(triggerRef, open, () => t('treeSelect.placeholder'))

function focusTrigger(): void {
    triggerRef.value?.focus({ preventScroll: true })
}

defineExpose({
    open,
    searchQuery,
    selectedNodes,
    expandedIds,
    focus: () => triggerRef.value?.focus(),
})

const treeId = `tree-select-content-${useId()}`
const emptyId = computed(() => open.value && !filteredNodes.value.length ? `${treeId}-empty` : undefined)
const emptyClasses = computed(() => cn(
    selectionMessageClasses,
    'max-w-full px-3 py-[clamp(--spacing(1),calc(var(--brutx-search-half)_-_--spacing(8)),--spacing(4))]',
    props.dropdownClass,
))
</script>

<template>
    <PopoverRoot v-model:open="open">
        <SelectionControl
            :class="controlClasses"
            :show-clear="showClear"
            :clear-label="t('treeSelect.clear')"
            @clear="handleClear"
        >
            <PopoverTrigger :id="id" as-child>
                <button
                    ref="triggerRef"
                    type="button"
                    v-bind="triggerIdAttrs"
                    role="combobox"
                    :aria-expanded="open"
                    :aria-controls="open ? treeId : undefined"
                    :aria-describedby="emptyId"
                    :title="resolvedAriaLabelledby || resolvedAriaLabel ? undefined : resolvedPlaceholder"
                    :aria-labelledby="resolvedAriaLabelledby"
                    :aria-label="resolvedAriaLabel"
                    aria-haspopup="tree"
                    :tabindex="disabled ? -1 : undefined"
                    :disabled="disabled"
                    :aria-disabled="disabled ? 'true' : undefined"
                    :class="triggerClasses"
                    @click="focusTrigger"
                    @keydown="handleTriggerKeydown"
                >
                    <span :class="clearableTextClasses">{{ displayText }}</span>
                    <span v-if="showClear" data-clear-slot :class="selectionClearSlotClasses" aria-hidden="true" />
                    <ChevronsUpDown :class="triggerIconClasses" aria-hidden="true" />
                </button>
            </PopoverTrigger>
        </SelectionControl>
        <PopoverContent v-bind="panelName" :class="contentClasses" align="start" @open-auto-focus="handleOpenAutoFocus">
            <div ref="contentRef" class="flex min-h-0 flex-col">
                <!-- 搜索框 -->
                <div v-if="searchable" class="shrink-0 border-b-3 border-brutal px-2 py-[max(--spacing(1),var(--brutx-search-gap))]">
                    <Input
                        v-model="searchQuery"
                        type="text"
                        size="sm"
                        :placeholder="resolvedSearchPlaceholder"
                        :aria-label="t('treeSelect.search')"
                        :aria-controls="treeId"
                        :aria-describedby="emptyId"
                        class="w-full max-h-[calc(var(--brutx-search-half)_-_--spacing(2)_-_var(--brutal-border-width,3px))]"
                        @keydown="handlePanelKeydown"
                    />
                </div>
                <!-- 树形列表 - 使用递归组件 -->
                <div
                    :id="treeId"
                    ref="treeRef"
                    class="@container/tree max-w-full overflow-y-auto px-1 empty:py-0 py-[min(--spacing(1),var(--brutx-search-gap))] scroll-py-[min(--spacing(1),var(--brutx-search-gap))]"
                    :class="filteredNodes.length ? dropdownClass : undefined"
                    :style="{ maxHeight }"
                    role="tree"
                    tabindex="-1"
                    v-bind="panelName"
                    :aria-multiselectable="multiple ? 'true' : undefined"
                >
                    <TreeSelectNode
                        v-for="node in filteredNodes"
                        :key="node.id"
                        :node="node"
                        :selected-ids="selectedIds"
                        :expanded-ids="expandedIds"
                        :multiple="multiple"
                        :focused-id="focusedId"
                        :highlighted-id="highlightedId"
                        :variant="itemVariant"
                        @toggle="toggleExpand"
                        @select="handleSelect"
                        @focus="handleNodeFocus"
                        @pointer-enter="handleNodePointerEnter"
                        @pointer-leave="handleNodePointerLeave"
                    />
                </div>
                <p
                    v-if="!filteredNodes.length"
                    :id="emptyId"
                    ref="emptyRef"
                    role="status"
                    :class="emptyClasses"
                    :style="{ maxHeight }"
                >
                    {{ resolvedEmptyText }}
                </p>
            </div>
        </PopoverContent>
    </PopoverRoot>
</template>
