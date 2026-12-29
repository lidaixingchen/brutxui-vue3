<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { panelContainerSize, queryContainerGrid } from '@/lib/container-classes'
import { ListboxRoot, useFilter, type AcceptableValue } from 'reka-ui'
import type { ClassValue } from 'clsx'
import { usePrimitiveDirection } from '@/lib/primitive-direction'
import { isStationaryPointer } from '@/lib/pointer-position'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { provideCommandRootContext } from './command-context'
import { useCommandFocus } from './command-focus'
import { createCommandNavigation } from './command-navigation'

interface CommandProps {
    modelValue?: string | string[]
    multiple?: boolean
    disabled?: boolean
    class?: ClassValue
    dir?: 'ltr' | 'rtl'
    disableFilter?: boolean
}

const props = withDefaults(defineProps<CommandProps>(), {
    class: undefined,
    dir: undefined,
    disableFilter: false,
    modelValue: undefined,
    multiple: false,
    disabled: false,
})

const emit = defineEmits<{
    'update:modelValue': [value: string | string[] | undefined]
}>()

const allItems = ref<Map<string, string>>(new Map())
const allGroups = ref<Map<string, Set<string>>>(new Map())
const filterSearch = ref('')
const listbox = useTemplateRef('listbox')
const direction = usePrimitiveDirection(() => props.dir, () => {
    const root = listbox.value as (typeof listbox.value & { $el: Node }) | null
    return root?.$el.parentElement
})
const commandFocus = useCommandFocus()

const navigation = createCommandNavigation()

function isCommandValue(value: AcceptableValue | AcceptableValue[] | undefined): value is string | string[] | undefined {
    return value === undefined || typeof value === 'string'
        || (Array.isArray(value) && value.every(item => typeof item === 'string'))
}

function updateSelection(value: AcceptableValue | AcceptableValue[] | undefined) {
    if (isCommandValue(value)) emit('update:modelValue', value)
}

function handleKeydown(event: KeyboardEvent) {
    if (!event.defaultPrevented) commandFocus.handleKeydown(event)
}

function handlePointerLeave(event: PointerEvent) {
    if (event.target === event.currentTarget && isStationaryPointer(event)) event.stopPropagation()
}

function handlePointerMove(event: PointerEvent) {
    if (isStationaryPointer(event)) {
        // 原语的悬停处理会直接更改高亮项，滚动补发的事件需在到达选项前拦截。
        if ((event.target as Element).closest('[data-slot="command-item"]')) event.stopPropagation()
        return
    }
    commandFocus.handlePointerMove()
}

const rootListeners = {
    onKeydownCapture: handleKeydown,
    onPointerleaveCapture: handlePointerLeave,
    onPointermoveCapture: handlePointerMove,
} satisfies NativeElementAttributes

const { contains } = useFilter({ sensitivity: 'base' })

const filterState = computed<{
    count: number
    items: Map<string, number>
    groups: Set<string>
}>(() => {
    if (props.disableFilter || !filterSearch.value) {
        // 未过滤分支同样把全部条目写入 items（值为 1），统一「score > 0 即可见」的语义：
        // 下游无需再靠 filterSearch 空值兜底即可区分「未启用过滤」与「无匹配结果」
        const allItemsMap = new Map<string, number>()
        for (const id of allItems.value.keys()) {
            allItemsMap.set(id, 1)
        }
        return {
            count: allItems.value.size,
            items: allItemsMap,
            groups: new Set(allGroups.value.keys()),
        }
    }

    let itemCount = 0
    const filteredItems = new Map<string, number>()
    const filteredGroups = new Set<string>()

    for (const [id, value] of allItems.value) {
        // contains 只返回 0/1，此处作为「命中标记」（1=可见 0=隐藏），非相关度分数
        const score = contains(value, filterSearch.value)
        filteredItems.set(id, score ? 1 : 0)
        if (score)
            itemCount++
    }

    for (const [groupId, group] of allGroups.value) {
        for (const itemId of group) {
            // 组内条目可能晚于分组注册，get 返回 undefined 时按未命中处理
            if ((filteredItems.get(itemId) ?? 0) > 0) {
                filteredGroups.add(groupId)
                break
            }
        }
    }

    return {
        count: itemCount,
        items: filteredItems,
        groups: filteredGroups,
    }
})

provideCommandRootContext({
    listIds: ref(new Set<string>()),
    allItems,
    allGroups,
    filterDisabled: computed(() => props.disableFilter),
    filterSearch,
    filterState,
    focusMode: commandFocus.mode,
    observeList: navigation.observeList,
    handleSearchKeydown: navigation.handleKeydown,
    reconcileHighlightedItem,
})

function reconcileHighlightedItem(filterChanged = false) {
    const root = listbox.value
    if (!root) return
    const highlighted = root.highlightedElement
    const disabled = highlighted?.hasAttribute('data-disabled')
    if (highlighted && !disabled && !highlighted.hidden && !highlighted.inert
        && (highlighted.isConnected || root.getItems().some(item => item.ref === highlighted))) return
    if (highlighted) root.highlightedElement = null
    if ((disabled && commandFocus.mode.value === 'keyboard')
        || (filterChanged && (highlighted || filterSearch.value))) {
        root.highlightFirstItem()
    }
}

watch([filterState, () => listbox.value?.highlightedElement], ([state], [previousState]) => {
    if (state !== previousState || listbox.value?.highlightedElement) navigation.reset()
    reconcileHighlightedItem(state !== previousState)
}, { flush: 'post' })

defineExpose({ filterSearch })

const classes = computed(() =>
    cn(
        queryContainerGrid,
        'h-full grid-rows-1 overflow-hidden',
        'bg-brutal-bg text-brutal-fg',
        props.class
    )
)
</script>

<template>
    <ListboxRoot
        ref="listbox"
        :class="classes"
        :dir="direction"
        :highlight-on-hover="true"
        as="div"
        v-bind="rootListeners"
        :model-value="modelValue"
        :multiple="multiple"
        :disabled="disabled"
        @update:model-value="updateSelection"
    >
        <div class="@container/command flex min-h-0 min-w-0 flex-col" :class="panelContainerSize">
            <slot />
        </div>
    </ListboxRoot>
</template>
