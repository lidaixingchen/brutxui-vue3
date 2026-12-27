<script setup lang="ts">
import { computed, nextTick, ref, useId, watch, type ComputedRef } from 'vue'
import { cn } from '@/lib/utils'
import { useElementRtl } from '@/lib/element-direction'
import Card from '../card/Card.vue'
import Checkbox from '../checkbox/Checkbox.vue'
import Button from '../button/Button.vue'
import Input from '../input/Input.vue'
import { ChevronLeft, ChevronRight, Search } from '@lucide/vue'
import { useLocale } from '@/composables/useLocale'
import { useTransferPanelSelection } from '@/composables/useTransferPanelSelection'
import { transferArrowVariants, transferItemVariants } from './transfer-variants'
import type { TransferDataItem } from './types'

interface TransferProps {
    class?: string
    modelValue?: (string | number)[]
    data?: TransferDataItem[]
    filterable?: boolean
    filterMethod?: (query: string, item: TransferDataItem) => boolean
    titles?: string[]
    buttonTexts?: string[]
    /** 左右面板宽度（像素），默认 260 */
    panelWidth?: number
    /** 左右面板高度（像素），默认 400 */
    panelHeight?: number
}

const props = withDefaults(defineProps<TransferProps>(), {
    class: undefined,
    modelValue: () => [],
    data: () => [],
    filterable: false,
    filterMethod: undefined,
    titles: undefined,
    buttonTexts: undefined,
    panelWidth: 260,
    panelHeight: 400,
})

const emit = defineEmits<{
    'update:modelValue': [value: (string | number)[]]
    change: [value: (string | number)[], direction: 'left' | 'right', movedKeys: (string | number)[]]
}>()

const { t } = useLocale()
const id = useId()
const root = ref<HTMLElement | null>(null)
const rtl = useElementRtl(root)
const arrowClasses = computed(() => transferArrowVariants({ rtl: rtl.value }))
const moveStatus = ref<{ titleIndex: number; count: number }[]>([])

function checkboxId(side: 'left' | 'right', index: number | 'all') {
    return `${id}-${side}-${index}`
}

const rootClasses = computed(() => cn(
    'grid w-full min-w-0 grid-cols-1 max-w-full text-brutal-fg',
    props.class,
))

// 语言环境回退机制
const resolvedTitles = computed(() => {
    if (props.titles && props.titles.length >= 2) return props.titles
    return [t('transfer.sourceTitle'), t('transfer.targetTitle')]
})

const resolvedButtonTexts = computed(() => {
    if (props.buttonTexts && props.buttonTexts.length >= 2) return props.buttonTexts
    return ['', '']
})

const leftQuery = ref('')
const rightQuery = ref('')
const composingSearchInputs = new WeakSet<HTMLInputElement>()
const IME_PROCESS_KEY_CODE = 229

function startSearchComposition(event: CompositionEvent) {
    composingSearchInputs.add(event.currentTarget as HTMLInputElement)
}

function endSearchComposition(event: CompositionEvent) {
    composingSearchInputs.delete(event.currentTarget as HTMLInputElement)
}

function handleSearchEnter(event: KeyboardEvent) {
    // 输入法在 keydown 阶段处理确认，浏览器仍可能在后续 keypress 阶段提交表单。
    if (event.type === 'keydown' && (event.isComposing || event.keyCode === IME_PROCESS_KEY_CODE
        || composingSearchInputs.has(event.currentTarget as HTMLInputElement))) return
    event.preventDefault()
}

const panelStyle = computed(() => ({
    width: `${props.panelWidth}px`,
    height: `${props.panelHeight}px`,
}))

const dataMap = computed(() => new Map(props.data.map(item => [item.key, item])))

const sourceData = computed<TransferDataItem[]>(() => {
    const selectedSet = new Set(props.modelValue)
    return props.data.filter(item => !selectedSet.has(item.key))
})

const targetData = computed<TransferDataItem[]>(() => {
    const uniqueKeys = Array.from(new Set(props.modelValue))
    return uniqueKeys.map(key => dataMap.value.get(key)).filter((item): item is TransferDataItem => !!item)
})

// 默认过滤方法
const defaultFilterMethod = (query: string, item: TransferDataItem) => {
    return item.label.toLowerCase().includes(query.toLowerCase())
}

const activeFilterMethod = computed(() => {
    return props.filterMethod || defaultFilterMethod
})

// 过滤后的列表
const filteredSourceData = computed<TransferDataItem[]>(() => {
    if (!props.filterable || !leftQuery.value) return sourceData.value
    return sourceData.value.filter(item => activeFilterMethod.value(leftQuery.value, item))
})

const filteredTargetData = computed<TransferDataItem[]>(() => {
    if (!props.filterable || !rightQuery.value) return targetData.value
    return targetData.value.filter(item => activeFilterMethod.value(rightQuery.value, item))
})

const {
    checked: leftChecked,
    allChecked: leftAllChecked,
    indeterminate: leftIndeterminate,
    handleAllCheckChange: handleLeftAllCheckChange,
    toggleItem: toggleLeftChecked,
    removeKeys: removeLeftCheckedKeys,
    pruneKeys: pruneLeftCheckedKeys,
} = useTransferPanelSelection({
    items: () => filteredSourceData.value,
})

const {
    checked: rightChecked,
    allChecked: rightAllChecked,
    indeterminate: rightIndeterminate,
    handleAllCheckChange: handleRightAllCheckChange,
    toggleItem: toggleRightChecked,
    removeKeys: removeRightCheckedKeys,
    pruneKeys: pruneRightCheckedKeys,
} = useTransferPanelSelection({
    items: () => filteredTargetData.value,
})

const leftCheckedSet: ComputedRef<ReadonlySet<TransferDataItem['key']>> = computed(
    (): ReadonlySet<TransferDataItem['key']> => new Set<TransferDataItem['key']>(leftChecked.value),
)
const rightCheckedSet: ComputedRef<ReadonlySet<TransferDataItem['key']>> = computed(
    (): ReadonlySet<TransferDataItem['key']> => new Set<TransferDataItem['key']>(rightChecked.value),
)

const leftHighlightedKey = ref<TransferDataItem['key']>()
const rightHighlightedKey = ref<TransferDataItem['key']>()
const leftFocusVisibleKey = ref<TransferDataItem['key']>()
const rightFocusVisibleKey = ref<TransferDataItem['key']>()
const itemClasses = computed(() => cn(transferItemVariants()))

const leftMovableKeys = computed(() => {
    const movableKeys = new Set(sourceData.value.filter(item => !item.disabled).map(item => item.key))
    return leftChecked.value.filter(key => movableKeys.has(key))
})
const rightMovableKeys = computed(() => {
    const movableKeys = new Set(targetData.value.filter(item => !item.disabled).map(item => item.key))
    return rightChecked.value.filter(key => movableKeys.has(key))
})

// 监视 props.modelValue 或 props.data 发生变化时，清理无效的选中项
watch(
    [() => props.modelValue, () => props.data],
    () => {
        pruneLeftCheckedKeys(sourceData.value)
        pruneRightCheckedKeys(targetData.value)
        removeLeftCheckedKeys(sourceData.value.filter(item => item.disabled).map(item => item.key))
        removeRightCheckedKeys(targetData.value.filter(item => item.disabled).map(item => item.key))
    },
    { deep: true }
)

watch([filteredSourceData, filteredTargetData], ([sourceItems, targetItems]) => {
    if (leftHighlightedKey.value !== undefined && !sourceItems.some(item => item.key === leftHighlightedKey.value)) {
        leftHighlightedKey.value = undefined
    }
    if (rightHighlightedKey.value !== undefined && !targetItems.some(item => item.key === rightHighlightedKey.value)) {
        rightHighlightedKey.value = undefined
    }
    if (leftFocusVisibleKey.value !== undefined && !sourceItems.some(item => item.key === leftFocusVisibleKey.value)) {
        leftFocusVisibleKey.value = undefined
    }
    if (rightFocusVisibleKey.value !== undefined && !targetItems.some(item => item.key === rightFocusVisibleKey.value)) {
        rightFocusVisibleKey.value = undefined
    }
})

// 按钮禁用状态
const leftToRightDisabled = computed(() => leftMovableKeys.value.length === 0)
const rightToLeftDisabled = computed(() => rightMovableKeys.value.length === 0)

// 父级可以分次或合并确认多个请求，只有最后一次操作持有焦点。
const pendingKeys = new Set<TransferDataItem['key']>()
let confirmFocusedMove: ((keys: ReadonlySet<TransferDataItem['key']>) => void) | undefined
watch(() => props.modelValue.slice(), (next, previous) => {
    if (!pendingKeys.size) return
    const before = new Set(previous)
    const after = new Set(next)
    if (before.size === after.size && next.every(key => before.has(key))) {
        pendingKeys.clear()
        confirmFocusedMove = undefined
        return
    }
    const accepted = new Set<TransferDataItem['key']>()
    const counts = [0, 0] as [number, number]
    for (const key of pendingKeys) {
        if (before.has(key) === after.has(key)) continue
        pendingKeys.delete(key)
        if (!dataMap.value.has(key)) continue
        accepted.add(key)
        counts[after.has(key) ? 1 : 0]++
    }
    if (!accepted.size) return
    moveStatus.value = counts.flatMap((count, titleIndex) => count ? [{ titleIndex, count }] : [])
    confirmFocusedMove?.(accepted)
})

function focusMoveTarget(
    direction: 'left' | 'right',
    previousItems: TransferDataItem[],
    movedKeys: ReadonlySet<TransferDataItem['key']>,
    doc: Document,
): HTMLElement | undefined {
    const toTarget = direction === 'right'
    const fromSide = toTarget ? 'left' : 'right'
    const visibleItems = toTarget ? filteredSourceData.value : filteredTargetData.value
    const visibleDestination = toTarget ? filteredTargetData.value : filteredSourceData.value
    const pivot = Math.max(0, previousItems.findIndex(item => movedKeys.has(item.key)))
    const enabledIndices = new Map(visibleItems.flatMap((item, index) => item.disabled ? [] : [[item.key, index] as const]))
    const adjacentItem = previousItems.slice(pivot).find(item => enabledIndices.has(item.key))
        ?? previousItems.slice(0, pivot).reverse().find(item => enabledIndices.has(item.key))
    const adjacentIndex = adjacentItem && enabledIndices.get(adjacentItem.key)
    const destinationIndex = visibleDestination.findIndex(item => !item.disabled && movedKeys.has(item.key))
    const id = adjacentIndex !== undefined
        ? checkboxId(fromSide, adjacentIndex)
        : destinationIndex >= 0
            ? checkboxId(direction, destinationIndex)
            : checkboxId(fromSide, 'all')
    const target = doc.getElementById(id)
    target?.focus()
    return target ?? undefined
}

async function moveItems(direction: 'left' | 'right', event: MouseEvent) {
    const toTarget = direction === 'right'
    const keysToMove = toTarget ? leftMovableKeys.value : rightMovableKeys.value
    if (keysToMove.length === 0) return

    const moveSet = new Set(keysToMove)
    const previousItems = toTarget ? filteredSourceData.value : filteredTargetData.value
    const button = event.currentTarget as HTMLElement
    const doc = button.ownerDocument
    const hadFocus = doc.activeElement === button
    const newValue = toTarget
        ? Array.from(new Set([...props.modelValue, ...keysToMove]))
        : props.modelValue.filter(key => !moveSet.has(key))

    let provisionalFocus: HTMLElement | undefined
    let confirmed = false
    for (const key of moveSet) pendingKeys.add(key)
    confirmFocusedMove = async (accepted) => {
        if (!keysToMove.some(key => accepted.has(key))) return
        confirmFocusedMove = undefined
        confirmed = true
        const anchor = provisionalFocus ?? button
        // 在列表更新前取得焦点归属，项目卸载后 activeElement 可能已变为 body。
        const transferFocus = hadFocus && doc.activeElement === anchor
        await nextTick()
        if (!button.isConnected) return
        if (transferFocus && (doc.activeElement === button || doc.activeElement === doc.body)) {
            focusMoveTarget(direction, previousItems, moveSet, doc)
        }
    }

    moveStatus.value = []
    emit('update:modelValue', newValue)
    emit('change', newValue, direction, keysToMove)
    if (toTarget) removeLeftCheckedKeys(leftChecked.value)
    else removeRightCheckedKeys(rightChecked.value)

    await nextTick()
    if (!confirmed && hadFocus && button.isConnected && (doc.activeElement === button || doc.activeElement === doc.body)) {
        provisionalFocus = focusMoveTarget(direction, previousItems, moveSet, doc)
    }
}

function handleLeftMouseEnter(item: TransferDataItem) {
    leftHighlightedKey.value = item.disabled ? undefined : item.key
}

function handleRightMouseEnter(item: TransferDataItem) {
    rightHighlightedKey.value = item.disabled ? undefined : item.key
}

function handleLeftMouseLeave(item: TransferDataItem) {
    if (leftHighlightedKey.value === item.key) leftHighlightedKey.value = undefined
}

function handleRightMouseLeave(item: TransferDataItem) {
    if (rightHighlightedKey.value === item.key) rightHighlightedKey.value = undefined
}

function isLeftHighlighted(item: TransferDataItem): boolean {
    return !item.disabled
        && (leftHighlightedKey.value === item.key
            || (leftHighlightedKey.value === undefined && leftFocusVisibleKey.value === item.key))
}

function isRightHighlighted(item: TransferDataItem): boolean {
    return !item.disabled
        && (rightHighlightedKey.value === item.key
            || (rightHighlightedKey.value === undefined && rightFocusVisibleKey.value === item.key))
}

function handleLeftFocusIn(item: TransferDataItem, event: FocusEvent) {
    const target = event.target
    if (!item.disabled && target instanceof HTMLElement && target.matches(':focus-visible')) {
        leftFocusVisibleKey.value = item.key
    }
}

function handleRightFocusIn(item: TransferDataItem, event: FocusEvent) {
    const target = event.target
    if (!item.disabled && target instanceof HTMLElement && target.matches(':focus-visible')) {
        rightFocusVisibleKey.value = item.key
    }
}

function handleLeftFocusOut(item: TransferDataItem, event: FocusEvent) {
    if (leftFocusVisibleKey.value !== item.key) return
    const row = event.currentTarget as HTMLElement
    const nextTarget = event.relatedTarget
    if (nextTarget instanceof Node && row.contains(nextTarget)) return
    leftFocusVisibleKey.value = undefined
}

function handleRightFocusOut(item: TransferDataItem, event: FocusEvent) {
    if (rightFocusVisibleKey.value !== item.key) return
    const row = event.currentTarget as HTMLElement
    const nextTarget = event.relatedTarget
    if (nextTarget instanceof Node && row.contains(nextTarget)) return
    rightFocusVisibleKey.value = undefined
}
</script>

<template>
    <div ref="root" :class="rootClasses">
        <span class="sr-only" role="status">
            <span v-for="status in moveStatus" :key="status.titleIndex">
                {{ t('transfer.movedItems', { count: status.count, title: resolvedTitles[status.titleIndex]! }) }}
            </span>
        </span>
        <div class="@container/transfer [contain-intrinsic-inline-size:var(--container-xl)] min-w-0">
            <div class="flex min-w-0 flex-col items-stretch justify-center gap-4 @xl/transfer:flex-row">
                <!-- 源列表面板 -->
                <Card
                    variant="flat"
                    padding="none"
                    class="flex min-w-0 flex-col max-w-full border-3 border-brutal bg-brutal-bg shadow-brutal overflow-hidden rounded-brutal"
                    :style="panelStyle"
                >
                    <!-- 头部 -->
                    <div class="flex items-center justify-between gap-3 px-4 py-3 bg-brutal-muted border-b-3 border-brutal select-none">
                        <div class="flex min-w-0 flex-1 items-center gap-2">
                            <Checkbox
                                :id="checkboxId('left', 'all')"
                                :aria-label="t('transfer.selectAll', { title: resolvedTitles[0]! })"
                                :checked="leftIndeterminate ? 'indeterminate' : leftAllChecked"
                                size="sm"
                                @update:checked="handleLeftAllCheckChange"
                            />
                            <span class="min-w-0 wrap-anywhere font-bold text-sm select-none">{{ resolvedTitles[0] }}</span>
                        </div>
                        <span class="shrink-0 text-xs font-semibold text-brutal-muted-foreground">
                            {{ leftMovableKeys.length }}/{{ sourceData.length }}
                        </span>
                    </div>

                    <!-- 搜索框 -->
                    <div v-if="filterable" class="p-2 border-b-3 border-brutal">
                        <Input
                            v-model="leftQuery"
                            size="sm"
                            :aria-label="t('transfer.searchLabel', { title: resolvedTitles[0] || t('transfer.sourceTitle') })"
                            :placeholder="t('transfer.placeholder')"
                            class="w-full"
                            :prefix-icon="Search"
                            clearable
                            @compositionstart="startSearchComposition"
                            @compositionend="endSearchComposition"
                            @compositioncancel="endSearchComposition"
                            @keydown.enter.exact="handleSearchEnter"
                            @keypress.enter.exact="handleSearchEnter"
                        />
                    </div>

                    <!-- 列表内容 -->
                    <div class="flex-1 overflow-y-auto p-2 space-y-1 bg-brutal-bg">
                        <div
                            v-for="(item, index) in filteredSourceData"
                            :key="item.key"
                            :class="itemClasses"
                            data-slot="transfer-item"
                            :data-highlighted="isLeftHighlighted(item) ? '' : undefined"
                            :data-focus-visible="leftFocusVisibleKey === item.key ? '' : undefined"
                            :data-disabled="item.disabled ? '' : undefined"
                            @mouseenter="handleLeftMouseEnter(item)"
                            @mouseleave="handleLeftMouseLeave(item)"
                            @focusin="handleLeftFocusIn(item, $event)"
                            @focusout="handleLeftFocusOut(item, $event)"
                            @click="toggleLeftChecked(item)"
                        >
                            <Checkbox
                                :id="checkboxId('left', index)"
                                :aria-labelledby="`${checkboxId('left', index)}-label`"
                                :checked="leftCheckedSet.has(item.key)"
                                :disabled="item.disabled"
                                size="sm"
                                @click.stop
                                @update:checked="() => toggleLeftChecked(item)"
                            />
                            <span :id="`${checkboxId('left', index)}-label`" class="min-w-0 break-words text-sm font-medium">{{ item.label }}</span>
                        </div>
                        <div
                            v-if="filteredSourceData.length === 0"
                            class="flex flex-col items-center justify-center h-full text-brutal-muted-foreground text-xs py-8 select-none"
                        >
                            {{ t('transfer.emptyText') }}
                        </div>
                    </div>
                </Card>

                <!-- 中间操作按钮 -->
                <div class="flex shrink-0 flex-wrap justify-center items-center gap-3 px-2 py-1 @xl/transfer:max-w-1/3 @xl/transfer:flex-col @xl/transfer:py-0">
                    <Button
                        type="button"
                        variant="default"
                        size="sm"
                        :disabled="leftToRightDisabled"
                        class="flex h-auto min-h-9 max-w-full items-center justify-center gap-1 border-3 border-brutal min-w-[48px] py-1.5 whitespace-normal wrap-anywhere shadow-brutal-sm"
                        :aria-label="[resolvedButtonTexts[1], t('transfer.moveToTarget')].filter(Boolean).join(' · ')"
                        @click="moveItems('right', $event)"
                    >
                        <span v-if="resolvedButtonTexts[1]" class="text-xs font-bold">{{ resolvedButtonTexts[1] }}</span>
                        <ChevronRight :class="arrowClasses" aria-hidden="true" />
                    </Button>
                    <Button
                        type="button"
                        variant="default"
                        size="sm"
                        :disabled="rightToLeftDisabled"
                        class="flex h-auto min-h-9 max-w-full items-center justify-center gap-1 border-3 border-brutal min-w-[48px] py-1.5 whitespace-normal wrap-anywhere shadow-brutal-sm"
                        :aria-label="[resolvedButtonTexts[0], t('transfer.moveToSource')].filter(Boolean).join(' · ')"
                        @click="moveItems('left', $event)"
                    >
                        <ChevronLeft :class="arrowClasses" aria-hidden="true" />
                        <span v-if="resolvedButtonTexts[0]" class="text-xs font-bold">{{ resolvedButtonTexts[0] }}</span>
                    </Button>
                </div>

                <!-- 目标列表面板 -->
                <Card
                    variant="flat"
                    padding="none"
                    class="flex min-w-0 flex-col max-w-full border-3 border-brutal bg-brutal-bg shadow-brutal overflow-hidden rounded-brutal"
                    :style="panelStyle"
                >
                    <!-- 头部 -->
                    <div class="flex items-center justify-between gap-3 px-4 py-3 bg-brutal-muted border-b-3 border-brutal select-none">
                        <div class="flex min-w-0 flex-1 items-center gap-2">
                            <Checkbox
                                :id="checkboxId('right', 'all')"
                                :aria-label="t('transfer.selectAll', { title: resolvedTitles[1]! })"
                                :checked="rightIndeterminate ? 'indeterminate' : rightAllChecked"
                                size="sm"
                                @update:checked="handleRightAllCheckChange"
                            />
                            <span class="min-w-0 wrap-anywhere font-bold text-sm select-none">{{ resolvedTitles[1] }}</span>
                        </div>
                        <span class="shrink-0 text-xs font-semibold text-brutal-muted-foreground">
                            {{ rightMovableKeys.length }}/{{ targetData.length }}
                        </span>
                    </div>

                    <!-- 搜索框 -->
                    <div v-if="filterable" class="p-2 border-b-3 border-brutal">
                        <Input
                            v-model="rightQuery"
                            size="sm"
                            :aria-label="t('transfer.searchLabel', { title: resolvedTitles[1] || t('transfer.targetTitle') })"
                            :placeholder="t('transfer.placeholder')"
                            class="w-full"
                            :prefix-icon="Search"
                            clearable
                            @compositionstart="startSearchComposition"
                            @compositionend="endSearchComposition"
                            @compositioncancel="endSearchComposition"
                            @keydown.enter.exact="handleSearchEnter"
                            @keypress.enter.exact="handleSearchEnter"
                        />
                    </div>

                    <!-- 列表内容 -->
                    <div class="flex-1 overflow-y-auto p-2 space-y-1 bg-brutal-bg">
                        <div
                            v-for="(item, index) in filteredTargetData"
                            :key="item.key"
                            :class="itemClasses"
                            data-slot="transfer-item"
                            :data-highlighted="isRightHighlighted(item) ? '' : undefined"
                            :data-focus-visible="rightFocusVisibleKey === item.key ? '' : undefined"
                            :data-disabled="item.disabled ? '' : undefined"
                            @mouseenter="handleRightMouseEnter(item)"
                            @mouseleave="handleRightMouseLeave(item)"
                            @focusin="handleRightFocusIn(item, $event)"
                            @focusout="handleRightFocusOut(item, $event)"
                            @click="toggleRightChecked(item)"
                        >
                            <Checkbox
                                :id="checkboxId('right', index)"
                                :aria-labelledby="`${checkboxId('right', index)}-label`"
                                :checked="rightCheckedSet.has(item.key)"
                                :disabled="item.disabled"
                                size="sm"
                                @click.stop
                                @update:checked="() => toggleRightChecked(item)"
                            />
                            <span :id="`${checkboxId('right', index)}-label`" class="min-w-0 break-words text-sm font-medium">{{ item.label }}</span>
                        </div>
                        <div
                            v-if="filteredTargetData.length === 0"
                            class="flex flex-col items-center justify-center h-full text-brutal-muted-foreground text-xs py-8 select-none"
                        >
                            {{ t('transfer.emptyText') }}
                        </div>
                    </div>
                </Card>
            </div>
        </div>
    </div>
</template>
