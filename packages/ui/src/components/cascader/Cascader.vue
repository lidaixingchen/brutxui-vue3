<script setup lang="ts">
import { computed, nextTick, ref, useId, watch, type ComputedRef } from 'vue'
import { ChevronsUpDown, ChevronRight, Check } from '@lucide/vue'
import SelectionControl from '../button/SelectionControl.vue'
import { PopoverRoot } from 'reka-ui'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import PopoverContent from '../popover/PopoverContent.vue'
import Checkbox from '../checkbox/Checkbox.vue'
import { cn } from '@/lib/utils'
import { selectionClearSlotClasses, clearableTextClasses } from '@/lib/clearable-trigger-variants'
import { floatingContentSideOffsets, selectionMessageClasses } from '@/lib/floating-content-variants'
import { enabledOptionSelector, firstVisibleIndex, isOptionOutsideViewport, pageSelectionMessage, scrollOptionPage } from '@/lib/option-viewport'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { isStationaryPointer, observePointerPosition } from '@/lib/pointer-position'
import { observeViewportResize } from '@/lib/overlay-layer'
import { useElementRtl } from '@/lib/element-direction'
import { getTreeNavigationKey } from '@/lib/tree-focus'
import { useSelectionPanelName } from '@/lib/selection-panel-name'
import { useLocale } from '@/composables/useLocale'
import { useClearableSelection } from '@/composables/useClearableSelection'
import { useSelectionOpen } from '@/composables/useSelectionOpen'
import { useSelectableTrigger } from '@/composables/useSelectableTrigger'
import { useSelectionDisplayText } from '@/composables/useSelectionDisplayText'
import {
    cascaderControlVariants,
    cascaderControlTriggerVariants,
    cascaderTriggerVariants,
    cascaderItemVariants,
    cascaderContentVariants,
    cascaderSelectionIndicatorVariants,
    cascaderPathIndicatorVariants,
} from './cascader-variants'
import type { CascaderOption, CascaderValue } from './cascader-types'

interface CascaderProps {
    /** Nested options list */
    options: CascaderOption[]
    /** Selected value paths (Single: CascaderValue[], Multiple: CascaderValue[][]) */
    modelValue?: CascaderValue[] | CascaderValue[][]
    /** Popover open state */
    open?: boolean
    /** Whether multiple values can be selected */
    multiple?: boolean
    /** Whether clear button is displayed */
    clearable?: boolean
    /** Whether parent nodes can be selected individually */
    checkStrictly?: boolean
    /** Separator character for path display */
    separator?: string
    /** Maximum number of paths to display in multiple select before collapsing */
    maxDisplay?: number
    /** Size of the trigger button */
    size?: 'sm' | 'default' | 'lg'
    /** Placeholder text */
    placeholder?: string
    /** Whether component is disabled */
    disabled?: boolean
    /** Custom class for dropdown wrapper */
    dropdownClass?: string
    /** Custom class for trigger button */
    class?: string
    /** ARIA Label for accessibility */
    ariaLabel?: string
    /** 触发器 ID，用于关联可见 Label。 */
    id?: string
    /** 关联名称元素的 ID，优先于 ariaLabel。 */
    ariaLabelledby?: string
}

const props = withDefaults(defineProps<CascaderProps>(), {
    modelValue: () => [],
    open: undefined,
    multiple: false,
    clearable: false,
    checkStrictly: false,
    separator: ' / ',
    maxDisplay: 2,
    size: 'default',
    placeholder: undefined,
    disabled: false,
    dropdownClass: undefined,
    class: undefined,
    ariaLabel: undefined,
    id: undefined,
    ariaLabelledby: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: CascaderValue[] | CascaderValue[][]]
    'update:open': [value: boolean]
    'change': [value: CascaderValue[] | CascaderValue[][]]
    'open-change': [open: boolean]
}>()

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('cascader.placeholder'))
const resolvedEmptyText = computed(() => t('cascader.emptyText'))
const resolvedAriaLabelledby = computed(() => props.ariaLabelledby?.trim() || undefined)
const resolvedAriaLabel = computed(() => resolvedAriaLabelledby.value
    ? undefined
    : props.ariaLabel?.trim() || undefined
)

const { open } = useSelectionOpen({
    openProp: () => props.open,
    disabled: () => props.disabled,
    emitUpdateOpen: value => emit('update:open', value),
})

// Current path of options hovered or navigated to
const activePath = ref<CascaderValue[]>([])
// Currently active column index receiving keyboard focus
const activeColumnIndex = ref(0)
// Focused item index inside the active column
const activeItemIndex = ref(-1)
let browsing = false
const triggerFocusVisible = ref(false)
const focusVisibleOptionPath = ref<CascaderValue[]>()
const triggerRef = ref<HTMLButtonElement | null>(null)
const panelName = useSelectionPanelName(triggerRef, open, () => t('cascader.placeholder'))
const columnsRef = ref<HTMLDivElement | null>(null)
const rtl = useElementRtl(columnsRef)

const uid = useId()
const contentId = `${uid}-content`
const emptyRef = ref<HTMLElement | null>(null)
const emptyId = computed(() => open.value && !props.options.length ? `${contentId}-empty` : undefined)

function focusTrigger(): void {
    triggerRef.value?.focus({ preventScroll: true })
}

function getOptionId(colIdx: number, itemIdx: number): string {
    return `${uid}-col-${colIdx}-item-${itemIdx}`
}

function getOptionLabelId(colIdx: number, itemIdx: number): string {
    return `${getOptionId(colIdx, itemIdx)}-label`
}

const activeDescendantId = computed(() => {
    if (!open.value || activeItemIndex.value < 0) return undefined
    const activeOption = columns.value[activeColumnIndex.value]?.[activeItemIndex.value]
    if (!activeOption || activeOption.disabled) return undefined
    return getOptionId(activeColumnIndex.value, activeItemIndex.value)
})

const itemClasses = computed(() => cn(cascaderItemVariants()))
const selectionIndicatorClasses = computed(() => cn(cascaderSelectionIndicatorVariants()))
const pathIndicatorClasses = computed(() => cn(cascaderPathIndicatorVariants({ rtl: rtl.value })))

// 同级路径共享索引，响应式数组或选项值发生变化时只重算对应这一层。
const optionIndices = new WeakMap<CascaderOption[], ComputedRef<Map<CascaderValue, number>>>()

function findOptionIndex(options: CascaderOption[], value: CascaderValue | undefined): number {
    if (value === undefined || options.length === 0) return -1
    let indices = optionIndices.get(options)
    if (!indices) {
        indices = computed(() => {
            const byValue = new Map<CascaderValue, number>()
            options.forEach((option, index) => {
                const value = option.value
                if (!Number.isNaN(value) && !byValue.has(value)) byValue.set(value, index)
            })
            return byValue
        })
        optionIndices.set(options, indices)
    }
    return indices.value.get(value) ?? -1
}

// Compute dynamically displayed columns based on activePath
const visibleColumns = computed(() => {
    const cols: { options: CascaderOption[]; parentLabel?: string }[] = [{ options: props.options }]
    let currentOptions = props.options
    for (let i = 0; i < activePath.value.length; i++) {
        const val = activePath.value[i]
        const option = currentOptions[findOptionIndex(currentOptions, val)]
        if (option && option.children && option.children.length > 0) {
            cols.push({ options: option.children, parentLabel: option.label })
            currentOptions = option.children
        } else {
            break
        }
    }
    return cols
})
const columns = computed(() => visibleColumns.value.map(column => column.options))

function getColumnName(columnIndex: number, parentLabel?: string) {
    if (columnIndex === 0) return panelName.value
    return { 'aria-label': t('cascader.childOptions', { level: columnIndex + 1, parent: parentLabel ?? '' }) }
}

// Get full option path up to a column and including the option value
function getOptionPath(option: CascaderOption, colIdx: number): CascaderValue[] {
    return [...activePath.value.slice(0, colIdx), option.value]
}

function isActivePath(option: CascaderOption, colIdx: number): boolean {
    return activePath.value[colIdx] === option.value
}

function isCurrentOption(option: CascaderOption, colIdx: number, itemIdx: number): boolean {
    return !option.disabled
        && activeColumnIndex.value === colIdx
        && activeItemIndex.value === itemIdx
}

function isOptionFocusVisible(option: CascaderOption, colIdx: number, itemIdx: number): boolean {
    const optionPath = getOptionPath(option, colIdx)
    return (focusVisibleOptionPath.value !== undefined
        && isPathEqual(focusVisibleOptionPath.value, optionPath))
        || (triggerFocusVisible.value && isCurrentOption(option, colIdx, itemIdx))
}

function handleTriggerFocus(event: FocusEvent) {
    triggerFocusVisible.value = (event.currentTarget as HTMLElement).matches(':focus-visible')
}

function handleTriggerBlur() {
    triggerFocusVisible.value = false
}

function handleTriggerKeyDown(event: KeyboardEvent) {
    if (!canHandleSelectionKey(event, open.value ? 'panel' : 'trigger')) return
    triggerFocusVisible.value = (event.currentTarget as HTMLElement).matches(':focus-visible')
    handleKeyDown(event)
    const movesOption = event.key.startsWith('Arrow') || event.key === 'Home' || event.key === 'End'
    if (!event.defaultPrevented || !movesOption) return

    const column = activeColumnIndex.value
    const option = activeDescendantId.value
    void nextTick(() => {
        if (column === activeColumnIndex.value && option === activeDescendantId.value) {
            revealActiveOption(column, option)
        }
    })
}

function handleOptionFocusIn(optionPath: CascaderValue[], event: FocusEvent) {
    const target = event.target
    if (target instanceof HTMLElement && target.matches(':focus-visible')) {
        focusVisibleOptionPath.value = [...optionPath]
    }
}

function handleOptionFocusOut(optionPath: CascaderValue[], event: FocusEvent) {
    if (!focusVisibleOptionPath.value || !isPathEqual(focusVisibleOptionPath.value, optionPath)) return
    const row = event.currentTarget as HTMLElement
    const nextTarget = event.relatedTarget
    if (nextTarget instanceof Node && row.contains(nextTarget)) return
    focusVisibleOptionPath.value = undefined
}

function isOptionPathVisible(path: CascaderValue[]): boolean {
    return columns.value.some((column, colIdx) =>
        column.some(option => isPathEqual(getOptionPath(option, colIdx), path))
    )
}

// 子树叶子路径缓存：同一 option 的叶子集合只依赖其子树，渲染期间稳定。
// 缓存避免每个可见选项每次渲染都递归整棵子树（activePath 变化触发
// 全列重渲染时接近 O(n²)）。缓存值只存「相对路径」（option 自身到叶子的
// 值序列，不含祖先前缀），调用方读取时再拼接当前父路径：同一 option 引用
// 挂在多个父节点（共享子树）时，各父路径下都能得到正确的完整叶子路径。
const leafPathsCache = new Map<CascaderOption, CascaderValue[][]>()

function findNearestEnabledIndex(options: CascaderOption[], preferredIndex: number): number {
    if (options.length === 0) return -1
    const startIndex = Math.min(Math.max(preferredIndex, 0), options.length - 1)
    for (let index = startIndex; index < options.length; index++) {
        if (!options[index]?.disabled) return index
    }
    for (let index = startIndex - 1; index >= 0; index--) {
        if (!options[index]?.disabled) return index
    }
    return -1
}

function reconcileActiveItem() {
    if (!open.value) return
    // 浏览中的列仍存在时，异步追加选项应保留浏览位置和空高亮。
    if (browsing && columns.value[activeColumnIndex.value]?.length) return
    browsing = false
    if (activePath.value.length === 0) {
        restoreActiveSelection()
        return
    }
    const previousColumnIndex = activeColumnIndex.value
    const visibleColumns = columns.value
    const targetColumnIndex = Math.min(previousColumnIndex, Math.max(visibleColumns.length - 1, 0))
    const targetOptions = visibleColumns[targetColumnIndex] || []
    const pathValue = activePath.value[targetColumnIndex]
    const pathIndex = findOptionIndex(targetOptions, pathValue)
    const activeIndex = pathIndex >= 0
        ? pathIndex
        : targetColumnIndex === previousColumnIndex
            ? activeItemIndex.value
            : -1
    const activeOption = activeIndex >= 0 ? targetOptions[activeIndex] : undefined

    if (activeOption && !activeOption.disabled) {
        activeColumnIndex.value = targetColumnIndex
        activeItemIndex.value = activeIndex
        if (targetColumnIndex !== previousColumnIndex) {
            activePath.value = activePath.value.slice(0, targetColumnIndex + 1)
        }
        return
    }

    activeColumnIndex.value = targetColumnIndex
    if (activeOption?.disabled && activeOption.children && activeOption.children.length > 0) {
        activeItemIndex.value = -1
        return
    }

    const nextIndex = findNearestEnabledIndex(targetOptions, activeIndex)
    activeItemIndex.value = nextIndex
    activePath.value = nextIndex >= 0
        ? [...activePath.value.slice(0, targetColumnIndex), targetOptions[nextIndex]!.value]
        : activePath.value.slice(0, targetColumnIndex)
}

// 原地变更（push/splice、修改 children、切换 disabled）不改变 options 引用，
// 必须深度监听才能让叶子缓存失效。代价是每次嵌套变更会全量遍历一次树，
// 数据量极大且高频变更时需评估，必要时可改为由调用方以数据版本号主动失效。
watch(() => props.options, () => {
    leafPathsCache.clear()
    reconcileActiveItem()
    if (focusVisibleOptionPath.value && !isOptionPathVisible(focusVisibleOptionPath.value)) {
        focusVisibleOptionPath.value = undefined
    }
}, { deep: true })

// 递归计算 option 到其全部叶子后代的相对路径（不含祖先前缀），并在每个 option 上都写缓存：
// 相对路径与父路径无关，可安全按 option 缓存。这样首次多列渲染时，子列的 getLeafPaths 命中
// 父列递归时已写入的缓存，避免「getLeafPaths(A) 已遍历 B/C 子树、渲染子列又各自重算一遍」的
// 重复递归（首渲染递归总量从 深度×节点数 收敛回 O(节点数)）。
// disabled 节点不可被勾选：跳过该节点及其整个子树（含其可选后代叶子），
// 与 handleItemClick/toggleCheckbox 对 option.disabled 的拦截语义保持一致
function getRelativeLeafPaths(option: CascaderOption): CascaderValue[][] {
    const cached = leafPathsCache.get(option)
    if (cached) return cached
    let paths: CascaderValue[][]
    if (option.disabled) {
        paths = []
    } else if (!option.children || option.children.length === 0) {
        paths = [[option.value]]
    } else {
        paths = []
        for (const child of option.children) {
            for (const leaf of getRelativeLeafPaths(child)) {
                paths.push([option.value, ...leaf])
            }
        }
    }
    leafPathsCache.set(option, paths)
    return paths
}

// 返回 option 在指定父路径下的完整叶子路径（父路径 + option 自身到叶子的相对路径）
function getLeafPaths(option: CascaderOption, parentPath: CascaderValue[]): CascaderValue[][] {
    // disabled 节点不可被勾选：跳过该节点及其整个子树
    if (option.disabled) return []
    return getRelativeLeafPaths(option).map(leaf => [...parentPath, ...leaf])
}

const modelPaths = computed<CascaderValue[][]>(() => {
    const value = props.modelValue
    if (!Array.isArray(value) || value.length === 0) return []
    if (props.multiple) return value.filter(Array.isArray)
    return Array.isArray(value[0]) ? [] : [value as CascaderValue[]]
})

interface ResolvedSelection {
    path: CascaderValue[]
    options: CascaderOption[]
    optionIndex: number
}

const resolvedSelections = computed(() => {
    const selections: ResolvedSelection[] = []
    for (const path of modelPaths.value) {
        const selection = resolveSelection(path)
        if (selection) selections.push(selection)
    }
    return selections
})

function resolveSelection(path: CascaderValue[]): ResolvedSelection | undefined {
    const options: CascaderOption[] = []
    let siblings = props.options
    let optionIndex = -1
    for (const value of path) {
        optionIndex = findOptionIndex(siblings, value)
        const option = siblings[optionIndex]
        if (!option) return
        options.push(option)
        siblings = option.children ?? []
    }
    if (optionIndex < 0 || (!props.checkStrictly && siblings.length > 0)) return
    return { path, options, optionIndex }
}

interface PathIndex {
    children: Map<CascaderValue, PathIndex>
    selected: boolean
}

function addIndexedPath(root: PathIndex, path: CascaderValue[]): boolean {
    let node = root
    for (const value of path) {
        let child = node.children.get(value)
        if (!child) {
            child = { children: new Map(), selected: false }
            node.children.set(value, child)
        }
        node = child
    }
    if (node.selected) return false
    node.selected = true
    return true
}

function indexPaths(paths: CascaderValue[][]): PathIndex {
    const root: PathIndex = { children: new Map(), selected: false }
    for (const path of paths) addIndexedPath(root, path)
    return root
}

function findIndexedPath(root: PathIndex, path: CascaderValue[]): PathIndex | undefined {
    let node: PathIndex | undefined = root
    for (const value of path) node = node?.children.get(value)
    return node
}

const selectedPaths = computed(() => indexPaths(resolvedSelections.value.map(selection => selection.path)))

function isPathSelected(path: CascaderValue[]): boolean {
    return findIndexedPath(selectedPaths.value, path)?.selected === true
}

function isPathEqual(p1: CascaderValue[], p2: CascaderValue[]): boolean {
    if (p1.length !== p2.length) return false
    return p1.every((v, i) => v === p2[i])
}

function isOnSelectedTrail(option: CascaderOption, colIdx: number): boolean {
    const optionPath = getOptionPath(option, colIdx)
    return Boolean(findIndexedPath(selectedPaths.value, optionPath)?.children.size)
}

// Checkbox selection state for an option node
function getOptionCheckState(option: CascaderOption, colIdx: number): 'checked' | 'unchecked' | 'indeterminate' {
    const optionPath = getOptionPath(option, colIdx)
    if (props.checkStrictly) {
        return isPathSelected(optionPath) ? 'checked' : 'unchecked'
    }
    const leaves = getLeafPaths(option, activePath.value.slice(0, colIdx))
    if (leaves.length === 0) return 'unchecked'

    let selectedCount = 0
    for (const leaf of leaves) {
        if (isPathSelected(leaf)) selectedCount++
    }
    if (selectedCount === 0) return 'unchecked'
    if (selectedCount === leaves.length) return 'checked'
    return 'indeterminate'
}

function getCheckboxChecked(option: CascaderOption, colIdx: number): boolean | 'indeterminate' {
    const state = getOptionCheckState(option, colIdx)
    if (state === 'checked') return true
    if (state === 'indeterminate') return 'indeterminate'
    return false
}

// Handle checkbox clicking in multi-select mode
function toggleCheckbox(option: CascaderOption, colIdx: number, checked?: boolean | 'indeterminate') {
    if (option.disabled) return
    let next = [...modelPaths.value]

    if (props.checkStrictly) {
        const optionPath = getOptionPath(option, colIdx)
        const index = next.findIndex(path => isPathEqual(path, optionPath))
        const shouldSelect = checked === undefined ? index < 0 : checked !== false
        if (shouldSelect) {
            if (index < 0) next.push(optionPath)
        } else if (index >= 0) {
            next.splice(index, 1)
        }
    } else {
        const leaves = getLeafPaths(option, activePath.value.slice(0, colIdx))
        const shouldDeselect = checked === undefined
            ? leaves.length > 0 && leaves.every(isPathSelected)
            : checked === false
        if (shouldDeselect) {
            const leafIndex = indexPaths(leaves)
            next = next.filter(path => !findIndexedPath(leafIndex, path)?.selected)
        } else {
            const currentIndex = indexPaths(next)
            for (const leaf of leaves) {
                if (addIndexedPath(currentIndex, leaf)) next.push(leaf)
            }
        }
    }
    emit('update:modelValue', next)
    emit('change', next)
}

const { triggerClasses } = useSelectableTrigger({
    hasValue: () => resolvedSelections.value.length > 0,
    baseClass: () => cn(cascaderTriggerVariants({ size: props.size }), cascaderControlTriggerVariants({ disabled: props.disabled })),
    class: () => props.class,
})
const triggerIdAttrs = computed(() => props.id?.trim() ? { id: props.id.trim() } : {})
const controlClasses = computed(() => cn(cascaderControlVariants({ disabled: props.disabled })))

const contentClasses = computed(() =>
    cn(
        cascaderContentVariants(),
        'p-0 max-w-[var(--reka-popover-content-available-width,100vw)]',
        props.options.length ? 'w-auto' : 'w-(--reka-popover-trigger-width)',
        props.dropdownClass,
    )
)

function revealColumn(index: number) {
    const rail = columnsRef.value
    if (!rail || rail.scrollWidth <= rail.clientWidth) return
    const column = rail.children.item(index) as HTMLDivElement | null
    if (!column) return

    // 滚动坐标与列的布局坐标共用定位容器，弹层入场时的缩放只影响绘制。
    const left = column.offsetLeft
    const right = left + column.offsetWidth
    if (left < rail.scrollLeft) {
        rail.scrollLeft = left
    } else if (right > rail.scrollLeft + rail.clientWidth) {
        rail.scrollLeft = right - rail.clientWidth
    }
}

function revealActiveOption(index: number, optionId: string | undefined) {
    const rail = columnsRef.value
    const column = rail?.children.item(index)
    const option = optionId && rail?.ownerDocument.getElementById(optionId)
    if (!column || !option || !column.contains(option)) return

    const top = option.offsetTop
    const bottom = top + option.offsetHeight
    const visibleBottom = column.scrollTop + column.clientHeight
    if (top < column.scrollTop) {
        column.scrollTop = top
    } else if (bottom > visibleBottom) {
        column.scrollTop = bottom - column.clientHeight
    }
}

watch([columnsRef, activeColumnIndex, rtl], ([, index]) => revealColumn(index), { flush: 'post' })
let revealFrame: number | undefined
watch([columnsRef, open], ([rail, isOpen], _, onCleanup) => {
    const view = rail?.ownerDocument.defaultView
    if (!isOpen || !rail || !view) return
    // 等浮层写入可用宽度后再定位，长名称换行会同时改变活动项的纵向位置。
    const scheduleReveal = () => {
        if (revealFrame !== undefined) return
        const option = activeDescendantId.value
        revealFrame = view.requestAnimationFrame(() => {
            revealFrame = undefined
            revealColumn(activeColumnIndex.value)
            if (option === activeDescendantId.value) revealActiveOption(activeColumnIndex.value, option)
        })
    }
    if (activeDescendantId.value) scheduleReveal()
    const stop = observeViewportResize(rail, scheduleReveal)
    const releasePointer = observePointerPosition(rail.ownerDocument)
    onCleanup(() => {
        releasePointer()
        stop()
        if (revealFrame !== undefined) view.cancelAnimationFrame(revealFrame)
        revealFrame = undefined
    })
}, { flush: 'post' })

const displayText = useSelectionDisplayText({
    selectedItems: resolvedSelections,
    placeholder: resolvedPlaceholder,
    multiple: () => props.multiple,
    maxDisplay: () => props.maxDisplay,
    getLabel: selection => selection.options.map(option => option.label).join(props.separator),
    formatList: (labels) => labels.join(', '),
    formatCount: (count) => t('cascader.selectedCount', { count }),
})

function setActiveItem(option: CascaderOption, colIdx: number, expand = true) {
    browsing = false
    activeColumnIndex.value = colIdx
    const currentColumnOptions = columns.value[colIdx] || []
    activeItemIndex.value = findOptionIndex(currentColumnOptions, option.value)
    if (activePath.value[colIdx] === option.value) return
    const path = activePath.value.slice(0, colIdx)
    if (expand) path.push(option.value)
    activePath.value = path
}

function hasPreviewSpace(colIdx: number) {
    const rail = columnsRef.value
    const panel = rail?.parentElement
    const column = rail?.children.item(colIdx)
    if (!panel || !column || column.nextElementSibling) return true

    // 在视口边缘新增一列会让整个弹层横移，等点击确认后再展开，保持指针下的目标。
    const bounds = panel.getBoundingClientRect()
    const space = rtl.value ? bounds.left : panel.ownerDocument.documentElement.clientWidth - bounds.right
    return space >= column.getBoundingClientRect().width + floatingContentSideOffsets.popover
}

function handlePointerMove(event: PointerEvent, option: CascaderOption, colIdx: number, itemIdx: number) {
    if (event.pointerType === 'touch' || event.buttons || isStationaryPointer(event)) return
    if (option.disabled || isCurrentOption(option, colIdx, itemIdx)) return
    setActiveItem(option, colIdx, !option.children?.length || hasPreviewSpace(colIdx))
}

function handleItemClick(option: CascaderOption, colIdx: number) {
    if (option.disabled) return

    setActiveItem(option, colIdx)

    const hasChildren = option.children && option.children.length > 0
    
    if (props.multiple) {
        toggleCheckbox(option, colIdx)
    } else {
        if (!hasChildren || props.checkStrictly) {
            const newPath = [...activePath.value.slice(0, colIdx), option.value]
            emit('update:modelValue', newPath)
            emit('change', newPath)
            if (!hasChildren) {
                open.value = false
            }
        }
    }
}

async function handlePointerItemClick(option: CascaderOption, colIdx: number, action: 'select' | 'expand' = 'select') {
    if (option.disabled) return
    focusTrigger()
    if (action === 'expand') setActiveItem(option, colIdx)
    else handleItemClick(option, colIdx)
    if (!option.children?.length) return

    await nextTick()
    revealColumn(colIdx + 1)
}

const { showClear, handleClear } = useClearableSelection<CascaderValue[] | CascaderValue[][]>({
    modelValue: () => props.modelValue,
    clearable: () => props.clearable,
    focusTrigger,
    disabled: () => props.disabled,
    // 清空值形状与模式契约一致：多选为 CascaderValue[][]，单选为 CascaderValue[]
    emptyValue: () => props.multiple ? [] as CascaderValue[][] : [] as CascaderValue[],
    onClear: (emptyValue) => {
        emit('update:modelValue', emptyValue)
        emit('change', emptyValue)
    },
})

function restoreActiveSelection() {
    browsing = false
    const selection = resolvedSelections.value[0]
    activePath.value = selection ? [...selection.path] : []
    activeColumnIndex.value = selection ? selection.path.length - 1 : 0
    activeItemIndex.value = selection?.optionIndex ?? -1
}

if (open.value) restoreActiveSelection()

// Synchronize keyboard focus state on popover open state transition
watch(open, (isOpen) => {
    focusVisibleOptionPath.value = undefined
    emit('open-change', isOpen)
    if (isOpen) {
        restoreActiveSelection()
    } else {
        activePath.value = []
        activeColumnIndex.value = 0
        activeItemIndex.value = -1
    }
})

function handleColumnScroll(event: Event, columnIndex: number) {
    // 窗口变化引起的换行与滚动由同一帧内的活动项定位处理。
    if (columnIndex !== activeColumnIndex.value || revealFrame !== undefined) return
    const column = event.currentTarget as HTMLElement
    const current = activeItemIndex.value >= 0 && column.children.item(activeItemIndex.value)
    if (current && !isOptionOutsideViewport(column, current)) return
    browseColumn()
}

function browseColumn() {
    // 保留展开路径和其他列的位置，滚出视野的选项不再响应回车。
    activeItemIndex.value = -1
    browsing = true
}

function moveInColumn(options: CascaderOption[], column: Element | null | undefined, down: boolean) {
    if (browsing && column) {
        const rows = Array.from(column.children)
        const enabled = rows.filter(row => row.matches(enabledOptionSelector))
        if (!down) enabled.reverse()
        const next = enabled[firstVisibleIndex(column, enabled, down)]
        return next ? rows.indexOf(next) : -1
    }
    const direction = down ? 1 : -1
    const start = activeItemIndex.value < 0 ? (down ? -1 : options.length) : activeItemIndex.value
    for (let step = 1; step <= options.length; step++) {
        const index = (start + direction * step + options.length) % options.length
        if (!options[index]!.disabled) return index
    }
    return -1
}

function handleKeyDown(e: KeyboardEvent) {
    if (props.disabled) return
    
    if (!open.value) {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
            e.preventDefault()
            open.value = true
        }
        return
    }
    
    const currentColumnOptions = columns.value[activeColumnIndex.value] || []
    if (currentColumnOptions.length === 0) return pageSelectionMessage(e, emptyRef.value)

    const column = columnsRef.value?.children.item(activeColumnIndex.value)
    const key = getTreeNavigationKey(e.key, rtl.value)
    switch (key) {
        case 'PageUp':
        case 'PageDown': {
            e.preventDefault()
            if (column && scrollOptionPage(column, key)) browseColumn()
            break
        }
        case 'Home':
        case 'End':
        case 'ArrowDown':
        case 'ArrowUp': {
            e.preventDefault()
            const jump = e.key === 'Home' || e.key === 'End'
            const down = e.key === 'ArrowDown' || e.key === 'Home'
            const index = jump
                ? findNearestEnabledIndex(currentColumnOptions, down ? 0 : currentColumnOptions.length - 1)
                : moveInColumn(currentColumnOptions, column, down)
            const next = currentColumnOptions[index]
            if (next) {
                setActiveItem(next, activeColumnIndex.value)
            } else {
                activeItemIndex.value = -1
                if (jump && column) column.scrollTop = down ? 0 : column.scrollHeight
            }
            break
        }
        case 'expand': {
            e.preventDefault()
            if (browsing) return
            const activePathValue = activePath.value[activeColumnIndex.value]
            const currentOpt = currentColumnOptions[activeItemIndex.value]
                ?? currentColumnOptions[findOptionIndex(currentColumnOptions, activePathValue)]
            if (currentOpt && currentOpt.children && currentOpt.children.length > 0) {
                const parentColumnIndex = activeColumnIndex.value
                const childIndex = findNearestEnabledIndex(currentOpt.children, 0)
                activeColumnIndex.value = parentColumnIndex + 1
                activeItemIndex.value = childIndex
                activePath.value = childIndex >= 0
                    ? [...activePath.value.slice(0, parentColumnIndex), currentOpt.value, currentOpt.children[childIndex]!.value]
                    : [...activePath.value.slice(0, parentColumnIndex), currentOpt.value]
            }
            break
        }
        case 'collapse': {
            e.preventDefault()
            if (activeColumnIndex.value > 0) {
                const parentColumnIndex = activeColumnIndex.value - 1
                const parentVal = activePath.value[parentColumnIndex]
                const parentColumnOptions = columns.value[parentColumnIndex] || []
                const parentIndex = findOptionIndex(parentColumnOptions, parentVal)
                const nextIndex = findNearestEnabledIndex(parentColumnOptions, parentIndex)
                browsing = false
                activeColumnIndex.value = parentColumnIndex
                activeItemIndex.value = nextIndex
                activePath.value = nextIndex >= 0
                    ? [...activePath.value.slice(0, parentColumnIndex), parentColumnOptions[nextIndex]!.value]
                    : activePath.value.slice(0, parentColumnIndex)
            }
            break
        }
        case 'Enter':
        case ' ': {
            e.preventDefault()
            const currentOpt = currentColumnOptions[activeItemIndex.value]
            if (currentOpt) {
                handleItemClick(currentOpt, activeColumnIndex.value)
            }
            break
        }
        case 'Escape': {
            e.preventDefault()
            open.value = false
            break
        }
    }
}

</script>

<template>
    <PopoverRoot v-model:open="open">
        <SelectionControl
            :class="controlClasses"
            :data-open="open ? '' : undefined"
            :show-clear="showClear"
            :clear-label="t('cascader.clear')"
            @clear="handleClear"
        >
            <PopoverTrigger :id="id" as-child>
                <button
                    v-bind="triggerIdAttrs"
                    ref="triggerRef"
                    type="button"
                    role="combobox"
                    :aria-expanded="open"
                    :title="resolvedAriaLabelledby || resolvedAriaLabel ? undefined : resolvedPlaceholder"
                    :aria-labelledby="resolvedAriaLabelledby"
                    :aria-label="resolvedAriaLabel"
                    :tabindex="disabled ? -1 : undefined"
                    :disabled="disabled"
                    :aria-disabled="disabled ? 'true' : undefined"
                    :aria-controls="open ? contentId : undefined"
                    :aria-describedby="emptyId"
                    :aria-activedescendant="activeDescendantId"
                    :class="triggerClasses"
                    @click="focusTrigger"
                    @focus="handleTriggerFocus"
                    @blur="handleTriggerBlur"
                    @keydown="handleTriggerKeyDown"
                >
                    <span :class="clearableTextClasses">{{ displayText }}</span>
                    <span v-if="showClear" data-clear-slot :class="selectionClearSlotClasses" aria-hidden="true" />
                    <ChevronsUpDown class="size-4 shrink-0 opacity-50 stroke-3" aria-hidden="true" />
                </button>
            </PopoverTrigger>
        </SelectionControl>
        <PopoverContent v-bind="panelName" :class="contentClasses" align="start" as-child @open-auto-focus.prevent>
            <div :id="contentId">
                <p v-if="!options.length" :id="emptyId" ref="emptyRef" role="status" :class="selectionMessageClasses" class="p-3">
                    {{ resolvedEmptyText }}
                </p>
                <div
                    v-else
                    ref="columnsRef"
                    class="relative grid min-h-0 max-h-64 w-max max-w-full grid-flow-col grid-rows-1 auto-cols-[min(11.25rem,calc(var(--reka-popover-content-available-width,100vw)/2_-_var(--brutal-border-width,3px)))] divide-x-3 divide-brutal overflow-x-auto overflow-y-hidden bg-brutal-bg text-brutal-fg"
                >
                    <div
                        v-for="(column, colIdx) in visibleColumns"
                        :key="colIdx"
                        role="listbox"
                        v-bind="getColumnName(colIdx, column.parentLabel)"
                        :aria-multiselectable="multiple || undefined"
                        class="@container/cascader-column relative overflow-y-auto p-1 flex flex-col gap-1 max-h-full"
                        @scroll="handleColumnScroll($event, colIdx)"
                    >
                        <div
                            v-for="(option, optIdx) in column.options"
                            :id="getOptionId(colIdx, optIdx)"
                            :key="option.value"
                            role="option"
                            :aria-selected="isPathSelected(getOptionPath(option, colIdx))"
                            :aria-disabled="option.disabled ? 'true' : undefined"
                            :data-highlighted="isCurrentOption(option, colIdx, optIdx) ? '' : undefined"
                            :data-focus-visible="isOptionFocusVisible(option, colIdx, optIdx) ? '' : undefined"
                            :data-disabled="option.disabled ? '' : undefined"
                            :data-active-path="isActivePath(option, colIdx) ? '' : undefined"
                            :data-selected-trail="isOnSelectedTrail(option, colIdx) ? '' : undefined"
                            :class="itemClasses"
                            @pointermove="handlePointerMove($event, option, colIdx, optIdx)"
                            @click="handlePointerItemClick(option, colIdx)"
                            @focusin="handleOptionFocusIn(getOptionPath(option, colIdx), $event)"
                            @focusout="handleOptionFocusOut(getOptionPath(option, colIdx), $event)"
                        >
                            <Checkbox
                                v-if="multiple"
                                :checked="getCheckboxChecked(option, colIdx)"
                                :disabled="option.disabled"
                                :aria-labelledby="getOptionLabelId(colIdx, optIdx)"
                                size="sm"
                                @update:checked="(checked) => toggleCheckbox(option, colIdx, checked)"
                                @click.stop
                            />
                            <span
                                :id="multiple ? getOptionLabelId(colIdx, optIdx) : undefined"
                                data-slot="cascader-option-label"
                                class="min-w-0 flex-1 text-start whitespace-normal wrap-anywhere"
                            >
                                {{ option.label }}
                            </span>
                            <span v-if="!multiple" :class="selectionIndicatorClasses">
                                <Check
                                    v-if="isPathSelected(getOptionPath(option, colIdx))"
                                    class="h-4 w-4 stroke-3"
                                    aria-hidden="true"
                                />
                            </span>
                            <span
                                v-if="option.children?.length"
                                data-slot="cascader-expand"
                                class="-mx-1 -my-2 inline-flex min-h-6 w-6 shrink-0 items-center justify-center self-stretch rounded-brutal hover:outline-2 hover:-outline-offset-2 active:bg-brutal-fg active:text-brutal-bg"
                                aria-hidden="true"
                                @click.stop="handlePointerItemClick(option, colIdx, 'expand')"
                            >
                                <ChevronRight
                                    :class="pathIndicatorClasses"
                                    :data-active-path="isActivePath(option, colIdx) ? '' : undefined"
                                    :data-selected-trail="isOnSelectedTrail(option, colIdx) ? '' : undefined"
                                    aria-hidden="true"
                                />
                            </span>
                        </div>
                    </div>
                </div>
            </div>
        </PopoverContent>
    </PopoverRoot>
</template>
