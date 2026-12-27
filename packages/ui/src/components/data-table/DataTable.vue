<script setup lang="ts" generic="T extends object = Record<string, unknown>">
import { computed, nextTick, onMounted, onUpdated, readonly, ref, shallowRef, watch, watchEffect, markRaw, useId, useSlots, type DeepReadonly, type HTMLAttributes } from 'vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE_OPTIONS, DATA_TABLE_ROW_HEIGHT_FALLBACK_PX } from '@/lib/defaults'
import { useDataTableColumnLayout } from './useDataTableColumnLayout'
import { useElementRtl } from '@/lib/element-direction'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { pageStepAttrs, usePaginationFocus } from '@/lib/pagination-focus'
import { isolateLocalInteraction } from '@/lib/interaction-isolation'
import { useSelectionOpen } from '@/composables/useSelectionOpen'
import { useLocale } from '@/composables/useLocale'
import { useActionHandler } from '@/lib/action-handler'
import { getCellValue } from '@/lib/data-table-utils'
import { useDataTablePipeline } from './useDataTablePipeline'
import { FIRST_BODY_ROW_INDEX, HEADER_ROW_INDEX, useDataTableGridFocus } from './useDataTableGridFocus'
import { useDataTableEditorFocus } from './useDataTableEditorFocus'
import {
    dataTableRootVariants,
    dataTableHeaderVariants,
    dataTableTitleVariants,
    dataTableDescriptionVariants,
    dataTableColumnAlignmentVariants,
    dataTableControlCellVariants,
    dataTableHeadVariants,
    dataTableRowVariants,
    dataTableCellVariants,
    dataTableFixedCellVariants,
    dataTableToolbarVariants,
    dataTablePaginationVariants,
    dataTableEmptyVariants,
    dataTableLoadingVariants,
} from './data-table-variants'
import type { DataTableColumn, DataTableProps, DataTableFilterState } from '@/types/data-table'
import Input from '../input/Input.vue'
import Button from '../button/Button.vue'
import Spinner from '../spinner/Spinner.vue'
import Checkbox from '../checkbox/Checkbox.vue'
import { SelectRoot, SelectValue } from 'reka-ui'
import SelectTrigger from '../select/SelectTrigger.vue'
import SelectContent from '../select/SelectContent.vue'
import SelectItem from '../select/SelectItem.vue'
import {
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Inbox,
    X,
    ChevronDown,
} from '@lucide/vue'
import VirtualScroll from '../virtual-scroll/VirtualScroll.vue'
import DataTableColumnFilter from './DataTableColumnFilter.vue'

defineOptions({ inheritAttrs: false })

const slots = useSlots()
const { t } = useLocale()
const titleId = useId()
const rootRef = ref<HTMLElement | null>(null)
const rtl = useElementRtl(rootRef)
const horizontalIconClasses = computed(() => cn(iconSizeVariants({ size: 'md' }), rtl.value && 'rotate-180'))
const paginationControls = ref<HTMLElement | null>(null)
const horizontalScrollRef = ref<HTMLElement | null>(null)
const stickyHeaderScrollRef = ref<HTMLElement | null>(null)

const props = withDefaults(defineProps<DataTableProps<T>>(), {
    sortable: false,
    filterable: false,
    filterPlaceholder: undefined,
    selectable: false,
    paginated: false,
    defaultPageSize: DEFAULT_PAGE_SIZE,
    pageSizeOptions: () => [...DEFAULT_PAGE_SIZE_OPTIONS],
    loading: false,
    size: 'default',
    dense: false,
    striped: true,
    stickyHeader: false,
    expandable: false,
    rowClickable: false,
    title: undefined,
    description: undefined,
    section: false,
    framed: true,
    expandRowKeys: undefined,
    spanMethod: undefined,
    rowLabel: undefined,
})

const emit = defineEmits<{
    sort: [column: string, direction: 'asc' | 'desc' | null]
    filter: [filters: DataTableFilterState]
    select: [rows: T[]]
    'page-change': [page: number]
    'page-size-change': [size: number]
    'update:pageSize': [size: number]
    'expand-change': [row: T, expanded: boolean]
    'row-click': [row: T]
    export: [format: 'csv' | 'json', selectedRows?: T[]]
}>()

const { open: pageSizeOpen } = useSelectionOpen({ disabled: () => props.loading })
const loadingMask = ref<HTMLElement | null>(null)
watch([rootRef, loadingMask], ([root, mask], _, onCleanup) => {
    if (root && mask) onCleanup(isolateLocalInteraction(root, mask, { interactiveMask: Boolean(slots.loading) }))
}, { flush: 'post' })

const localExpandedRowKeys = shallowRef<Set<string | number>>(new Set())
const expandedRowKeys = computed(() => props.expandRowKeys
    ? new Set(props.expandRowKeys)
    : localExpandedRowKeys.value)

watch(() => props.expandRowKeys !== undefined, (controlled) => {
    if (!controlled) localExpandedRowKeys.value = new Set()
})

function toggleExpandRow(row: T) {
    const key = selection.getRowKey(row)
    const expanded = !expandedRowKeys.value.has(key)
    if (props.expandRowKeys === undefined) {
        const keys = new Set(localExpandedRowKeys.value)
        if (expanded) keys.add(key)
        else keys.delete(key)
        localExpandedRowKeys.value = keys
    }
    emit('expand-change', row, expanded)
}

function isRowExpanded(row: T): boolean {
    return expandedRowKeys.value.has(selection.getRowKey(row))
}

const virtualScrollRef = ref<{ $el: HTMLElement; scrollToIndex: (index: number) => void } | null>(null)
const gridRef = ref<HTMLElement | null>(null)

let synchronizedScrollLeft = 0

function syncStickyHeaderScroll(source?: HTMLElement): void {
    const header = stickyHeaderScrollRef.value
    const body = props.virtualScroll?.enabled ? virtualScrollRef.value?.$el : horizontalScrollRef.value
    if (!header || !body) return

    // 按键和组件更新都可能早于 scroll 事件，以上次同步的位置判定主动滚动的一侧。
    if (source === header || (!source && header.scrollLeft !== synchronizedScrollLeft && body.scrollLeft === synchronizedScrollLeft)) {
        body.scrollLeft = header.scrollLeft
        synchronizedScrollLeft = body.scrollLeft
    } else {
        header.scrollLeft = body.scrollLeft
        synchronizedScrollLeft = header.scrollLeft
    }
}

onMounted(() => nextTick(syncStickyHeaderScroll))
onUpdated(() => syncStickyHeaderScroll())

// 预计算所有单元格的合并结果，避免模板中重复调用 spanMethod
const cellSpanInfo = computed(() => {
    if (!props.spanMethod) return null
    const map = new Map<string, [number, number] | undefined>()
    const rows = displayData.value
    const cols = visibleColumns.value
    for (let r = 0; r < rows.length; r++) {
        for (let c = 0; c < cols.length; c++) {
            map.set(`${r}-${c}`, props.spanMethod({ row: rows[r]!, column: cols[c]!, rowIndex: r, columnIndex: c }) ?? undefined)
        }
    }
    return map
})

function getCellSpan(rowIndex: number, columnIndex: number): [number, number] | undefined {
    return cellSpanInfo.value?.get(`${rowIndex}-${columnIndex}`)
}

function isCellVisible(rowIndex: number, columnIndex: number): boolean {
    const span = getCellSpan(rowIndex, columnIndex)
    return !span || (span[0] !== 0 && span[1] !== 0)
}

const visibleColumns = computed(() =>
    props.columns.filter((col) => !col.hidden),
)
const visibleColumnCount = computed(() =>
    visibleColumns.value.length + Number(props.selectable) + Number(props.expandable),
)

const { columnLayout, getUtilityColumnWidth, getNativeColumnWidthStyle } = useDataTableColumnLayout({
    gridRef, rtl, visibleColumns, props,
})
const fixedColumnWidths = computed(() => columnLayout.value.widths)

const localPageSize = ref(props.defaultPageSize)
const pageSize = computed({
    get: () => props.pageSize ?? localPageSize.value,
    set: (size: number) => {
        if (props.pageSize === undefined) localPageSize.value = size
        emit('update:pageSize', size)
    },
})

const {
    displayData,
    hasActiveFilter,
    filter,
    sort,
    pagination,
    selection,
    activeColumnId,
    applyColumnFilterPatch,
} = useDataTablePipeline<T>({
    data: () => props.data,
    columns: () => props.columns,
    rowKey: computed(() => props.rowKey),
    sortable: () => props.sortable,
    filterable: () => props.filterable,
    selectable: () => props.selectable,
    paginated: () => props.paginated,
    pageSize,
})

usePaginationFocus(paginationControls)

const selectAllLabel = computed(() => {
    if (props.paginated) return t('dataTable.selectPageRows')
    if (hasActiveFilter.value) return t('dataTable.selectFilteredRows')
    return t('dataTable.selectAllRows')
})

const virtualRows = computed(() => {
    if (!props.virtualScroll?.enabled) return undefined

    const dataCount = Math.max(displayData.value.length, 1)
    if (!props.expandable || expandedRowKeys.value.size === 0) {
        return { count: HEADER_ROW_INDEX + dataCount, indexes: undefined }
    }

    let index = HEADER_ROW_INDEX
    const indexes = displayData.value.map((row) => {
        const rowIndex = ++index
        if (isRowExpanded(row)) index++
        return rowIndex
    })
    return { count: Math.max(index, FIRST_BODY_ROW_INDEX), indexes }
})

function getVirtualRowIndex(index: number) {
    return virtualRows.value?.indexes?.[index] ?? FIRST_BODY_ROW_INDEX + index
}

const hasSortableHeader = computed(() => visibleColumns.value.some(column => sort.canSortColumn(column.id)))
const gridCellFocusClasses = cn(FOCUS_RING_CLASSES, 'focus-visible:ring-inset forced-colors:focus-visible:-outline-offset-2')

const stickyHeaderAttrs = { 'data-table-sticky-header': '' }
const stickyScrollAttrs = { 'data-table-sticky-scroll': '' }
const viewportAttrs = { 'data-table-horizontal-scroll': '', 'data-table-width-key': 'viewport' }
const virtualHeaderScrollAttrs = computed(() => ({
    ...stickyScrollAttrs,
    'data-table-width-key': displayData.value.length ? undefined : viewportAttrs['data-table-width-key'],
}))

function gridCellAttrs(column?: DataTableColumn<T>) {
    return {
        tabindex: -1,
        class: gridCellFocusClasses,
        'data-table-column-id': column?.id,
        'data-table-fixed-column': column?.fixed ? column.id : undefined,
    }
}

// 常规表头和虚拟表头参与宽度测量，固定表头副本只跟随测量结果。
function headerAttrs(header: DataTableColumn<T> | 'expand' | 'select', layer: 'measured' | 'sticky' = 'measured') {
    const column = typeof header === 'string' ? undefined : header
    const first = header === 'expand' || (!props.expandable && (header === 'select'
        || (!props.selectable && column?.id === visibleColumns.value[0]?.id)))
    const tabStop = (column && sort.canSortColumn(column.id)) || (first && !hasSortableHeader.value)
    const key = typeof header === 'string' ? header : `column:${header.id}`
    return {
        tabindex: tabStop ? 0 : -1,
        class: gridCellFocusClasses,
        'data-table-width-key': layer === 'measured' ? key : undefined,
        'data-table-fixed-column': column?.fixed ? column.id : undefined,
    }
}

const { moveGridFocus, focusMountedGridRow, revealFocusedGridControl, revealActivatedHeader, resetGridFocus, clearGridPosition } = useDataTableGridFocus({
    gridRef, visibleColumnCount, fixedColumnWidths, virtualRows, virtualScrollRef, syncStickyHeaderScroll,
})
const { preserveEditorFocus, restoreMountedEditor } = useDataTableEditorFocus((index) => {
    if (!virtualScrollRef.value) return false
    virtualScrollRef.value.scrollToIndex(index)
    return true
})

function getFocusRowKey(row: T) {
    const key = selection.getRowKey(row)
    return `${typeof key}:${key}`
}

function handleVirtualRowRef(element: unknown, index: number) {
    focusMountedGridRow(element, getVirtualRowIndex(index))
    if (element instanceof HTMLElement) restoreMountedEditor(element)
}

watch([displayData, visibleColumns, expandedRowKeys], resetGridFocus)
watch(displayData, (rows) => {
    if (gridRef.value) preserveEditorFocus(gridRef.value, key => rows.findIndex(row => getFocusRowKey(row) === key))
})

watch(pagination.currentPageSize, () => pagination.goToPage(1), { flush: 'sync' })

// 表头的事件处理器在视图刷新前也能读取管道中当前生效的筛选状态。
const columnFilterState: DeepReadonly<DataTableFilterState> = {
    get global() { return filter.filterState.value.global },
    get columns() { return filter.filterState.value.columns },
}

function getSortDirection(columnId: string) {
    const activeSort = sort.activeSort.value
    return activeSort?.column.id === columnId ? activeSort.direction : null
}

function getAriaSort(columnId: string) {
    const direction = getSortDirection(columnId)
    if (direction === 'asc') return 'ascending'
    if (direction === 'desc') return 'descending'
    return undefined
}

function getHeaderLabel(column: DataTableColumn<T>): string {
    if (typeof column.header === 'function') {
        return column.header({
            id: column.id,
            sortable: sort.canSortColumn(column.id),
            direction: getSortDirection(column.id),
            accessorKey: column.accessorKey,
            align: column.align,
        })
    }
    return column.header
}

function getRowLabel(row: T): string | number {
    return props.rowLabel?.(row)?.trim() || selection.getRowKey(row)
}

function getExpandLabel(row: T) {
    return t(isRowExpanded(row) ? 'dataTable.collapseRow' : 'dataTable.expandRow', { row: getRowLabel(row) })
}

function handleSort(columnId: string) {
    if (!sort.canSortColumn(columnId)) return
    sort.toggleSort(columnId)
    emit('sort', sort.sortState.value.column, sort.sortState.value.direction)
}

function handleHeaderKeydown(columnId: string, event: KeyboardEvent) {
    if (event.target !== event.currentTarget) return
    if (event.key === ' ') event.preventDefault()
    handleSort(columnId)
}

function handleToggleRow(row: T) {
    selection.toggleRowSelection(row)
    emit('select', selection.getSelectedRows())
}

function handleToggleAll() {
    selection.toggleAllSelection()
    emit('select', selection.getSelectedRows())
}

function handleGoToPage(page: number) {
    if (pagination.goToPage(page)) {
        emit('page-change', pagination.currentPage.value)
    }
}

function handleSetPageSize(size: number) {
    pagination.setPageSize(size)
    emit('page-size-change', size)
}

const exportSelection = useActionHandler('export', (format: 'csv' | 'json') => {
    emit('export', format, selection.getSelectedRows())
})

async function clearSelectedRows(event: MouseEvent) {
    const button = event.currentTarget
    const keyboard = button instanceof HTMLElement && button.matches(':focus-visible')
    selection.clearSelection()
    emit('select', [])
    if (!keyboard) return

    await nextTick()
    const grid = gridRef.value
    if (!grid || grid.ownerDocument.activeElement !== grid.ownerDocument.body) return
    // 当前筛选结果可能为空，此时全选按钮已禁用。
    const next = grid.querySelector<HTMLElement>('[role="columnheader"] [role="checkbox"]:enabled')
        ?? grid.querySelector<HTMLElement>('[role="columnheader"]:not([inert] *)')
    next?.focus()
}

const ROW_CONTROL_SELECTOR = [
    'button', 'input', 'select', 'textarea', 'a', 'label', 'summary', 'details',
    ...['button', 'checkbox', 'combobox', 'link', 'listbox', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'option',
        'radio', 'scrollbar', 'slider', 'spinbutton', 'switch', 'tab', 'textbox', 'tree'].map(role => `[role~="${role}"]`),
].join(', ')

function handleRowClick(row: T, event: Event) {
    if (!props.rowClickable || event.defaultPrevented) return
    for (const target of event.composedPath()) {
        if (target === event.currentTarget) break
        if (target instanceof HTMLElement && target.isContentEditable) return
        if (target instanceof Element && (target.matches(ROW_CONTROL_SELECTOR)
            || (target.hasAttribute('data-orientation') && target.querySelector('[role~="slider"]')))) return
    }
    emit('row-click', row)
}



watch(filter.filterState, (newState) => {
    // filterState 对外为只读视图，emit 的是监听快照，下游只读消费
    emit('filter', newState as DataTableFilterState)
}, { deep: true })

const warnedColumns = new Set<string>()
let warnedSpanMethod = false

watchEffect(() => {
    if (!props.virtualScroll?.enabled) return
    // 清除已移除列的警告记录：列被动态移除再添加后，警告应重新触发，
    // 否则开发者无法察觉配置问题（warnedColumns 只增不减导致警告永久静默）
    const currentIds = new Set(visibleColumns.value.map(c => c.id))
    for (const id of warnedColumns) {
        if (!currentIds.has(id)) warnedColumns.delete(id)
    }
    visibleColumns.value.forEach((col) => {
        if (!col.width && !warnedColumns.has(col.id)) {
            console.warn(`[BrutxUI] Column "${col.id}" must have an explicit width when virtualScroll is enabled.`)
            warnedColumns.add(col.id)
        }
    })
    // 虚拟滚动布局为固定网格，rowspan/colspan 无法生效：提前告警避免静默失效
    if (props.spanMethod && !warnedSpanMethod) {
        warnedSpanMethod = true
        console.warn('[BrutxUI] spanMethod is not supported when virtualScroll is enabled. Cell merging is ignored in virtual scroll mode.')
    }
})

const expandColumnClasses = computed(() => dataTableControlCellVariants({ kind: 'expand', virtual: props.virtualScroll?.enabled }))
const selectColumnClasses = computed(() => dataTableControlCellVariants({ kind: 'select', virtual: props.virtualScroll?.enabled }))

const rootClasses = computed(() =>
    cn(
        dataTableRootVariants({ size: props.size }),
        props.section && 'max-w-5xl mx-auto',
        props.section && (props.stickyHeader ? 'overflow-clip' : 'overflow-hidden'),
        props.framed === false && 'border-0 shadow-none rounded-none',
        props.class,
    ),
)

function getRootAttrs({
    'aria-label': _label,
    'aria-labelledby': _labelledby,
    'aria-describedby': _describedby,
    ...attrs
}: HTMLAttributes) {
    return attrs
}

function getGridName(attrs: HTMLAttributes) {
    const label = attrs['aria-label'] || props.title || t('dataTable.label')
    const titleReference = !attrs['aria-label'] && props.title && !slots.header ? titleId : undefined
    return {
        'aria-label': label,
        'aria-labelledby': attrs['aria-labelledby'] || titleReference,
        'aria-describedby': attrs['aria-describedby'],
    }
}

const minimumRowHeight = computed(() => {
    const height = props.virtualScroll?.rowHeight
    return typeof height === 'number' ? height : undefined
})
const estimatedRowHeight = computed(() => minimumRowHeight.value ?? DATA_TABLE_ROW_HEIGHT_FALLBACK_PX)
const rootStyle = computed(() => props.virtualScroll?.enabled
    ? { '--row-height': `${estimatedRowHeight.value}px` }
    : undefined)
const virtualRowStyle = computed(() => ({
    gridTemplateColumns: columnLayout.value.tracks,
    minWidth: columnLayout.value.tableWidth ? `${columnLayout.value.tableWidth}px` : undefined,
    minHeight: minimumRowHeight.value === undefined ? undefined : 'var(--row-height)',
}))

const toolbarClasses = computed(() => cn(dataTableToolbarVariants()))
const headerClasses = computed(() => cn(dataTableHeaderVariants()))
const titleClasses = computed(() => cn(dataTableTitleVariants()))
const descriptionClasses = computed(() => cn(dataTableDescriptionVariants()))
const stickyHeaderClasses = computed(() => cn(dataTableHeaderVariants(), props.stickyHeader && 'sticky top-0 z-sticky'))
const emptyClasses = computed(() => cn(dataTableEmptyVariants()))
const paginationClasses = computed(() => cn(dataTablePaginationVariants()))
const loadingClasses = computed(() => cn(dataTableLoadingVariants()))

defineExpose({
    sort: {
        toggleSort: sort.toggleSort,
        sortState: sort.sortState,
    },
    filter: {
        filterState: filter.filterState,
        setGlobalFilter: filter.setGlobalFilter,
        setFilterState: filter.setFilterState,
    },
    selection: {
        toggleRow: selection.toggleRowSelection,
        toggleAllRows: selection.toggleAllSelection,
        clearSelection: selection.clearSelection,
        getSelectedRows: selection.getSelectedRows,
        selectedRows: selection.selectedRows,
        isAllSelected: selection.isAllSelected,
    },
    pagination: {
        goToPage: pagination.goToPage,
        nextPage: () => pagination.goToPage(pagination.currentPage.value + 1),
        previousPage: () => pagination.goToPage(pagination.currentPage.value - 1),
        setPageSize: pagination.setPageSize,
        pageIndex: pagination.currentPage,
        pageCount: pagination.totalPages,
    },
    expand: {
        toggleRow: toggleExpandRow,
        isRowExpanded,
        expandedRowKeys: readonly(expandedRowKeys),
    },
})

function getHeadClasses(column: DataTableColumn<T>): string {
    const active = activeColumnId.value === column.id
    return cn(
        dataTableHeadVariants({
            sortable: sort.canSortColumn(column.id),
            align: column.align,
            fixed: Boolean(column.fixed),
            active,
        }),
    )
}

// 虚拟行各自拥有容器，详情行也参与 DOM 排序，条纹需按数据行序号计算。
function isStripedRow(rowIndex: number): boolean {
    return props.striped && rowIndex % 2 === 1
}

function getRowClasses(row: T, rowIndex: number): string {
    const selected = selection.selectedRows.value.has(selection.getRowKey(row))
    return cn(
        dataTableRowVariants({
            selected,
            striped: !selected && isStripedRow(rowIndex) ? 'current' : false,
        }),
        props.rowClickable && 'cursor-pointer',
    )
}

const CellRenderer = markRaw({
    props: ['cellFn', 'row', 'value'],
    setup(props: { cellFn: (ctx: { row: T; value: unknown }) => ReturnType<NonNullable<DataTableColumn<T>['cell']>>; row: T; value: unknown }) {
        return () => props.cellFn({ row: props.row, value: props.value })
    },
})

function getFixedCellClasses(row: T, rowIndex: number, active: boolean): string {
    const selected = selection.selectedRows.value.has(selection.getRowKey(row))
    return cn(dataTableFixedCellVariants({
        active: active && !selected,
        selected,
        striped: !selected && !active && isStripedRow(rowIndex),
    }))
}

function getCellClasses(column: DataTableColumn<T>, row?: T, rowIndex?: number): string {
    const active = activeColumnId.value === column.id
    return cn(
        dataTableCellVariants({
            align: column.align,
            size: props.size,
            dense: props.dense,
            active: active && !column.fixed && (row === undefined || !selection.selectedRows.value.has(selection.getRowKey(row))),
        }),
        dataTableColumnAlignmentVariants({ align: column.align }),
        column.fixed && row !== undefined && rowIndex !== undefined && getFixedCellClasses(row, rowIndex, active),
    )
}
</script>

<template>
    <div v-bind="getRootAttrs($attrs)" ref="rootRef" :class="rootClasses" :style="rootStyle">
        <slot name="header">
            <div v-if="title || description" class="border-b-3 border-brutal px-6 py-4">
                <h2 v-if="title" :id="titleId" :class="titleClasses">
                    {{ title }}
                </h2>
                <p v-if="description" :class="descriptionClasses">
                    {{ description }}
                </p>
            </div>
        </slot>

        <!-- Toolbar -->
        <div v-if="filterable || slots.toolbar" :class="toolbarClasses">
            <div v-if="filterable" class="flex min-w-0 flex-1 basis-48 items-center gap-2">
                <Input
                    :model-value="filter.filterState.value.global"
                    clearable
                    size="sm"
                    :placeholder="filterPlaceholder ?? t('dataTable.filterPlaceholder')"
                    :aria-label="filterPlaceholder ?? t('dataTable.filterPlaceholder')"
                    class="w-full"
                    @update:model-value="filter.setGlobalFilter"
                />
            </div>
            <div v-if="slots.toolbar" class="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                <slot name="toolbar" />
            </div>
        </div>

        <!-- Table / Virtual Scroll -->
        <div
            ref="gridRef"
            class="min-w-0 @container/table-grid"
            role="grid"
            v-bind="getGridName($attrs)"
            :aria-rowcount="virtualRows?.count"
            :aria-colcount="virtualRows ? visibleColumnCount : undefined"
            :aria-multiselectable="selectable || undefined"
            :aria-busy="loading || undefined"
            @keydown="moveGridFocus"
            @focusin="revealFocusedGridControl"
            @click.capture="revealActivatedHeader"
            @focusout="clearGridPosition"
        >
            <!-- 虚拟滚动启用时的布局 -->
            <template v-if="props.virtualScroll?.enabled">
                <div :class="stickyHeaderClasses" v-bind="stickyHeaderAttrs" role="presentation">
                    <div
                        ref="stickyHeaderScrollRef"
                        :class="displayData.length ? 'overflow-hidden' : 'overflow-x-auto'"
                        v-bind="virtualHeaderScrollAttrs"
                        @scroll="syncStickyHeaderScroll()"
                    >
                <div class="w-full min-w-max border-collapse" role="presentation" v-bind="{ 'data-table-width-key': 'virtual-table' }">
                    <!-- Header -->
                    <div role="rowgroup">
                        <div
                            class="grid"
                            :style="{ gridTemplateColumns: columnLayout.tracks }"
                            role="row"
                            :aria-rowindex="HEADER_ROW_INDEX"
                        >
                            <div v-if="expandable" :class="[expandColumnClasses, 'bg-brutal-muted']" role="columnheader" v-bind="headerAttrs('expand')" :style="columnLayout.expandStyle">
                                <span class="sr-only">{{ t('dataTable.expandColumn') }}</span>
                            </div>
                            <div v-if="selectable" :class="[selectColumnClasses, 'bg-brutal-muted']" role="columnheader" v-bind="headerAttrs('select')" :style="columnLayout.selectStyle">
                                <Checkbox
                                    :checked="selection.isIndeterminate.value ? 'indeterminate' : selection.isAllSelected.value"
                                    :aria-label="selectAllLabel"
                                    :disabled="displayData.length === 0"
                                    size="sm"
                                    class="cursor-pointer"
                                    @update:checked="handleToggleAll"
                                />
                            </div>
                            <div
                                v-for="column in visibleColumns"
                                :key="column.id"
                                :class="[getHeadClasses(column), 'flex items-center']"
                                :style="columnLayout.styles.get(column.id)"
                                role="columnheader"
                                v-bind="headerAttrs(column)"
                                :aria-label="getHeaderLabel(column)"
                                :aria-sort="getAriaSort(column.id)"
                                @click="sort.canSortColumn(column.id) ? handleSort(column.id) : undefined"
                                @keydown.enter="sort.canSortColumn(column.id) ? handleHeaderKeydown(column.id, $event) : undefined"
                                @keydown.space="sort.canSortColumn(column.id) ? handleHeaderKeydown(column.id, $event) : undefined"
                            >
                                <div class="flex items-center gap-2 w-full" :class="dataTableColumnAlignmentVariants({ align: column.align })">
                                    <span>{{ getHeaderLabel(column) }}</span>
                                    
                                    <!-- Column Filter UI -->
                                    <DataTableColumnFilter
                                        v-if="props.filterable && column.filterType"
                                        :loading="loading"
                                        :filter-state="columnFilterState"
                                        :column="column"
                                        :header-label="getHeaderLabel(column)"
                                        @update:filter-state="applyColumnFilterPatch"
                                    />
                                    
                                    <span v-if="sort.canSortColumn(column.id)" class="inline-flex text-inherit" aria-hidden="true">
                                        <ArrowUp v-if="getSortDirection(column.id) === 'asc'" class="w-4 h-4" />
                                        <ArrowDown v-else-if="getSortDirection(column.id) === 'desc'" class="w-4 h-4" />
                                        <ArrowUpDown v-else class="w-4 h-4" />
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                    </div>
                    </div>
                </div>

                    <!-- Body with Virtual Scroll -->
                    <VirtualScroll
                        v-if="displayData.length > 0"
                        ref="virtualScrollRef"
                        :items="displayData"
                        :item-key="selection.getRowKey"
                        :item-height="estimatedRowHeight"
                        dynamic-height
                        role="rowgroup"
                        item-role="none"
                        :aria-label="undefined"
                        class="w-full min-w-0 max-h-[400px] overflow-x-auto overflow-y-auto"
                        v-bind="viewportAttrs"
                        @scroll="syncStickyHeaderScroll()"
                    >
                        <template #default="{ index: rowIndex }">
                            <div v-if="displayData[rowIndex]" class="flex w-full flex-col">
                                <div
                                    :ref="element => handleVirtualRowRef(element, rowIndex)"
                                    class="grid"
                                    :style="virtualRowStyle"
                                    :class="getRowClasses(displayData[rowIndex], rowIndex)"
                                    role="row"
                                    v-bind="{ 'data-table-row-key': getFocusRowKey(displayData[rowIndex]) }"
                                    :aria-rowindex="getVirtualRowIndex(rowIndex)"
                                    :tabindex="rowClickable ? 0 : undefined"
                                    :aria-selected="selectable ? selection.selectedRows.value.has(selection.getRowKey(displayData[rowIndex])) : undefined"
                                    @click="handleRowClick(displayData[rowIndex], $event)"
                                    @keydown.enter="handleRowClick(displayData[rowIndex], $event)"
                                >
                                    <div v-if="expandable" :class="[expandColumnClasses, getFixedCellClasses(displayData[rowIndex], rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="columnLayout.expandStyle">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            class="p-1 h-auto w-auto"
                                            :aria-label="getExpandLabel(displayData[rowIndex])"
                                            :aria-expanded="isRowExpanded(displayData[rowIndex])"
                                            @click.stop="toggleExpandRow(displayData[rowIndex])"
                                        >
                                            <ChevronDown
                                                v-if="isRowExpanded(displayData[rowIndex])"
                                                class="w-4 h-4 transition-transform motion-reduce:transition-none"
                                                aria-hidden="true"
                                            />
                                            <ChevronRight
                                                v-else
                                                :class="horizontalIconClasses"
                                                class="transition-transform motion-reduce:transition-none"
                                                aria-hidden="true"
                                            />
                                        </Button>
                                    </div>
                                    <div v-if="selectable" :class="[selectColumnClasses, getFixedCellClasses(displayData[rowIndex], rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="columnLayout.selectStyle">
                                        <Checkbox
                                            :checked="selection.selectedRows.value.has(selection.getRowKey(displayData[rowIndex]))"
                                            :aria-label="t('dataTable.selectRow', { row: getRowLabel(displayData[rowIndex]) })"
                                            size="sm"
                                            class="cursor-pointer"
                                            @update:checked="handleToggleRow(displayData[rowIndex])"
                                        />
                                    </div>
                                    <div
                                        v-for="column in visibleColumns"
                                        :key="column.id"
                                        :class="[getCellClasses(column, displayData[rowIndex], rowIndex), 'flex items-center']"
                                        :style="columnLayout.styles.get(column.id)"
                                        role="gridcell"
                                        v-bind="gridCellAttrs(column)"
                                    >
                                        <template v-if="column.type === 'expand'">
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                class="p-1 h-auto w-auto"
                                                :aria-label="getExpandLabel(displayData[rowIndex])"
                                                :aria-expanded="isRowExpanded(displayData[rowIndex])"
                                                @click.stop="toggleExpandRow(displayData[rowIndex])"
                                            >
                                                <ChevronDown
                                                    v-if="isRowExpanded(displayData[rowIndex])"
                                                    class="w-4 h-4 transition-transform motion-reduce:transition-none"
                                                    aria-hidden="true"
                                                />
                                                <ChevronRight
                                                    v-else
                                                    :class="horizontalIconClasses"
                                                    class="transition-transform motion-reduce:transition-none"
                                                    aria-hidden="true"
                                                />
                                            </Button>
                                        </template>
                                        <template v-else>
                                            <slot :name="`cell-${column.id}`" :row="displayData[rowIndex]" :value="getCellValue(displayData[rowIndex], column)">
                                                <CellRenderer v-if="column.cell" :cell-fn="column.cell" :row="displayData[rowIndex]" :value="getCellValue(displayData[rowIndex], column)" />
                                                <template v-else>
                                                    {{ getCellValue(displayData[rowIndex], column) }}
                                                </template>
                                            </slot>
                                        </template>
                                    </div>
                                </div>
                                <!-- Expanded Row -->
                                <div
                                    v-if="expandable && isRowExpanded(displayData[rowIndex])"
                                    :ref="element => focusMountedGridRow(element, getVirtualRowIndex(rowIndex) + 1)"
                                    class="bg-brutal-muted/30 p-4 border-t border-brutal/20"
                                    role="row"
                                    :aria-rowindex="getVirtualRowIndex(rowIndex) + 1"
                                >
                                    <div :style="{ width: '100%' }" role="gridcell" v-bind="gridCellAttrs()" :aria-colspan="visibleColumnCount">
                                        <slot name="expanded-row" :row="displayData[rowIndex]" :index="rowIndex" />
                                    </div>
                                </div>
                            </div>
                        </template>
                    </VirtualScroll>
            </template>

            <!-- Native Table Layout -->
            <template v-else>
                <div v-if="stickyHeader" :class="stickyHeaderClasses" v-bind="stickyHeaderAttrs" role="presentation">
                    <div ref="stickyHeaderScrollRef" :class="displayData.length ? 'overflow-hidden' : 'overflow-x-auto'" v-bind="stickyScrollAttrs" @scroll="syncStickyHeaderScroll()">
                        <table role="presentation" class="table-fixed border-collapse" :style="columnLayout.tableWidth ? { width: `${columnLayout.tableWidth}px` } : undefined">
                            <colgroup>
                                <col v-if="expandable" :style="{ width: `${getUtilityColumnWidth('expand')}px` }">
                                <col v-if="selectable" :style="{ width: `${getUtilityColumnWidth('select')}px` }">
                                <col v-for="column in visibleColumns" :key="column.id" :style="getNativeColumnWidthStyle(column) ? { width: getNativeColumnWidthStyle(column) } : undefined">
                            </colgroup>
                            <thead role="rowgroup">
                                <tr role="row">
                                    <th v-if="expandable" role="columnheader" v-bind="headerAttrs('expand', 'sticky')" :class="[expandColumnClasses, 'bg-brutal-muted']" :style="columnLayout.expandStyle">
                                        <span class="sr-only">{{ t('dataTable.expandColumn') }}</span>
                                    </th>
                                    <th v-if="selectable" role="columnheader" v-bind="headerAttrs('select', 'sticky')" :class="[selectColumnClasses, 'bg-brutal-muted']" :style="columnLayout.selectStyle">
                                        <Checkbox
                                            :checked="selection.isIndeterminate.value ? 'indeterminate' : selection.isAllSelected.value"
                                            :aria-label="selectAllLabel"
                                            :disabled="displayData.length === 0"
                                            size="sm"
                                            class="cursor-pointer"
                                            @update:checked="handleToggleAll"
                                        />
                                    </th>
                                    <th
                                        v-for="column in visibleColumns"
                                        :key="column.id"
                                        :class="getHeadClasses(column)"
                                        :style="{
                                            width: getNativeColumnWidthStyle(column),
                                            ...columnLayout.styles.get(column.id),
                                        }"
                                        role="columnheader"
                                        v-bind="headerAttrs(column, 'sticky')"
                                        :aria-label="getHeaderLabel(column)"
                                        :aria-sort="getAriaSort(column.id)"
                                        @click="sort.canSortColumn(column.id) ? handleSort(column.id) : undefined"
                                        @keydown.enter="sort.canSortColumn(column.id) ? handleHeaderKeydown(column.id, $event) : undefined"
                                        @keydown.space="sort.canSortColumn(column.id) ? handleHeaderKeydown(column.id, $event) : undefined"
                                    >
                                        <div class="flex items-center gap-2" :class="dataTableColumnAlignmentVariants({ align: column.align })">
                                            <span>{{ getHeaderLabel(column) }}</span>
                                            <DataTableColumnFilter
                                                v-if="props.filterable && column.filterType"
                                                :loading="loading"
                                                :filter-state="columnFilterState"
                                                :column="column"
                                                :header-label="getHeaderLabel(column)"
                                                @update:filter-state="applyColumnFilterPatch"
                                            />
                                            <span v-if="sort.canSortColumn(column.id)" class="inline-flex text-inherit" aria-hidden="true">
                                                <ArrowUp v-if="getSortDirection(column.id) === 'asc'" class="w-4 h-4" />
                                                <ArrowDown v-else-if="getSortDirection(column.id) === 'desc'" class="w-4 h-4" />
                                                <ArrowUpDown v-else class="w-4 h-4" />
                                            </span>
                                        </div>
                                    </th>
                                </tr>
                            </thead>
                        </table>
                    </div>
                </div>

                <div ref="horizontalScrollRef" class="min-w-0 overflow-x-auto" v-bind="viewportAttrs" @scroll="syncStickyHeaderScroll()">
            <table role="presentation" class="w-full border-collapse" v-bind="{ 'data-table-width-key': 'table' }">
                <!-- Header -->
                <thead
                    :class="headerClasses"
                    v-bind="{ 'data-table-original-header': '' }"
                    role="rowgroup"
                    :aria-hidden="stickyHeader ? 'true' : undefined"
                    :inert="stickyHeader || undefined"
                    :style="stickyHeader ? { visibility: 'collapse' } : undefined"
                >
                    <tr role="row">
                        <th v-if="expandable" role="columnheader" v-bind="headerAttrs('expand')" :class="[expandColumnClasses, 'bg-brutal-muted']" :style="columnLayout.expandStyle">
                            <span class="sr-only">{{ t('dataTable.expandColumn') }}</span>
                        </th>
                        <th v-if="selectable" role="columnheader" v-bind="headerAttrs('select')" :class="[selectColumnClasses, 'bg-brutal-muted']" :style="columnLayout.selectStyle">
                            <Checkbox
                                :checked="selection.isIndeterminate.value ? 'indeterminate' : selection.isAllSelected.value"
                                :aria-label="selectAllLabel"
                                :disabled="displayData.length === 0"
                                size="sm"
                                class="cursor-pointer"
                                @update:checked="handleToggleAll"
                            />
                        </th>
                        <th
                            v-for="column in visibleColumns"
                            :key="column.id"
                            :class="getHeadClasses(column)"
                            :style="{
                                width: column.width ? (typeof column.width === 'number' ? `${column.width}px` : column.width) : undefined,
                                minWidth: column.minWidth ? `${column.minWidth}px` : undefined,
                                maxWidth: column.maxWidth ? `${column.maxWidth}px` : undefined,
                                ...columnLayout.styles.get(column.id),
                            }"
                            role="columnheader"
                            v-bind="headerAttrs(column)"
                            :aria-label="getHeaderLabel(column)"
                            :aria-sort="getAriaSort(column.id)"
                            @click="sort.canSortColumn(column.id) ? handleSort(column.id) : undefined"
                            @keydown.enter="sort.canSortColumn(column.id) ? handleHeaderKeydown(column.id, $event) : undefined"
                            @keydown.space="sort.canSortColumn(column.id) ? handleHeaderKeydown(column.id, $event) : undefined"
                        >
                            <div class="flex items-center gap-2" :class="dataTableColumnAlignmentVariants({ align: column.align })">
                                <span>{{ getHeaderLabel(column) }}</span>
                                
                                <!-- Column Filter UI (Native Table) -->
                                <DataTableColumnFilter
                                    v-if="props.filterable && column.filterType"
                                    :loading="loading"
                                    :filter-state="columnFilterState"
                                    :column="column"
                                    :header-label="getHeaderLabel(column)"
                                    @update:filter-state="applyColumnFilterPatch"
                                />

                                <span v-if="sort.canSortColumn(column.id)" class="inline-flex text-inherit" aria-hidden="true">
                                    <ArrowUp v-if="getSortDirection(column.id) === 'asc'" class="w-4 h-4" />
                                    <ArrowDown v-else-if="getSortDirection(column.id) === 'desc'" class="w-4 h-4" />
                                    <ArrowUpDown v-else class="w-4 h-4" />
                                </span>
                            </div>
                        </th>
                    </tr>
                </thead>

                <!-- Body -->
                    <tbody v-if="displayData.length" role="rowgroup">
                        <template
                            v-for="(row, rowIndex) in displayData"
                            :key="selection.getRowKey(row)"
                        >
                            <!-- 主行 -->
                            <tr
                                :class="getRowClasses(row, rowIndex)"
                                role="row"
                                v-bind="{ 'data-table-row-key': getFocusRowKey(row) }"
                                :tabindex="rowClickable ? 0 : undefined"
                                :aria-selected="selectable ? selection.selectedRows.value.has(selection.getRowKey(row)) : undefined"
                                @click="handleRowClick(row, $event)"
                                @keydown.enter="handleRowClick(row, $event)"
                            >
                                <td v-if="expandable" :class="[expandColumnClasses, getFixedCellClasses(row, rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="columnLayout.expandStyle">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        class="p-1 h-auto w-auto"
                                        :aria-label="getExpandLabel(row)"
                                        :aria-expanded="isRowExpanded(row)"
                                        @click.stop="toggleExpandRow(row)"
                                    >
                                        <ChevronDown
                                            v-if="isRowExpanded(row)"
                                            class="w-4 h-4 transition-transform motion-reduce:transition-none"
                                            aria-hidden="true"
                                        />
                                        <ChevronRight
                                            v-else
                                            :class="horizontalIconClasses"
                                            class="transition-transform motion-reduce:transition-none"
                                            aria-hidden="true"
                                        />
                                    </Button>
                                </td>
                                <td v-if="selectable" :class="[selectColumnClasses, getFixedCellClasses(row, rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="columnLayout.selectStyle">
                                    <Checkbox
                                        :checked="selection.selectedRows.value.has(selection.getRowKey(row))"
                                        :aria-label="t('dataTable.selectRow', { row: getRowLabel(row) })"
                                        size="sm"
                                        class="cursor-pointer"
                                        @update:checked="handleToggleRow(row)"
                                    />
                                </td>
                                <td
                                    v-for="(column, columnIndex) in visibleColumns"
                                    v-show="isCellVisible(rowIndex, columnIndex)"
                                    :key="column.id"
                                    :class="getCellClasses(column, row, rowIndex)"
                                    :style="columnLayout.styles.get(column.id)"
                                    :rowspan="getCellSpan(rowIndex, columnIndex)?.[0] || undefined"
                                    :colspan="getCellSpan(rowIndex, columnIndex)?.[1] || undefined"
                                    role="gridcell"
                                    v-bind="gridCellAttrs(column)"
                                >
                                    <template v-if="column.type === 'expand'">
                                        <Button
                                            variant="ghost"
                                            size="sm"
                                            class="p-1 h-auto w-auto"
                                            :aria-label="getExpandLabel(row)"
                                            :aria-expanded="isRowExpanded(row)"
                                            @click.stop="toggleExpandRow(row)"
                                        >
                                            <ChevronDown
                                                v-if="isRowExpanded(row)"
                                                class="w-4 h-4 transition-transform motion-reduce:transition-none"
                                                aria-hidden="true"
                                            />
                                            <ChevronRight
                                                v-else
                                                :class="horizontalIconClasses"
                                                class="transition-transform motion-reduce:transition-none"
                                                aria-hidden="true"
                                            />
                                        </Button>
                                    </template>
                                    <template v-else>
                                        <slot :name="`cell-${column.id}`" :row="row" :value="getCellValue(row, column)">
                                            <CellRenderer v-if="column.cell" :cell-fn="column.cell" :row="row" :value="getCellValue(row, column)" />
                                            <template v-else>
                                                {{ getCellValue(row, column) }}
                                            </template>
                                        </slot>
                                    </template>
                                </td>
                            </tr>
                            <!-- 展开行 -->
                            <tr
                                v-if="expandable && isRowExpanded(row)"
                                class="bg-brutal-muted/30"
                                role="row"
                            >
                                <td
                                    :colspan="visibleColumnCount"
                                    class="px-4 py-3"
                                    role="gridcell"
                                    v-bind="gridCellAttrs()"
                                >
                                    <slot name="expanded-row" :row="row" :index="rowIndex" />
                                </td>
                            </tr>
                        </template>
                    </tbody>
            </table>
                </div>
            </template>
            <div v-if="!displayData.length" :class="emptyClasses" role="rowgroup">
                <div role="row" :aria-rowindex="virtualRows ? getVirtualRowIndex(0) : undefined" class="w-full min-w-0">
                    <div role="gridcell" v-bind="gridCellAttrs()" :aria-colspan="visibleColumnCount" class="w-full text-center wrap-anywhere">
                        <slot v-if="!loading" name="empty">
                            <span class="inline-flex items-center justify-center border-3 border-brutal bg-brutal-bg p-3 shadow-brutal">
                                <Inbox class="h-6 w-6" aria-hidden="true" />
                            </span>
                            <p class="mt-2 font-black" role="status">
                                {{ emptyMessage || t('dataTable.noData') }}
                            </p>
                        </slot>
                    </div>
                </div>
            </div>
        </div>

        <div
            v-if="selectable && selection.selectedRows.value.size"
            class="flex flex-wrap items-center justify-between gap-3 border-t-3 border-brutal bg-brutal-primary px-3 py-2 text-sm font-black text-brutal-primary-foreground"
        >
            <div class="flex min-w-0 flex-auto items-center justify-between gap-2">
                <span class="min-w-0 wrap-anywhere" role="status">
                    {{ t('dataTable.selectedRows', { count: selection.selectedRows.value.size }) }}
                </span>
                <Button
                    size="icon"
                    class="size-8 shrink-0 shadow-brutal-sm"
                    :aria-label="t('dataTable.clearSelection')"
                    :title="t('dataTable.clearSelection')"
                    @click="clearSelectedRows"
                >
                    <X class="size-4" aria-hidden="true" />
                </Button>
            </div>
            <Button
                v-if="exportSelection.available.value"
                size="sm"
                class="h-auto max-w-full whitespace-normal py-1.5 wrap-anywhere"
                @click="exportSelection.trigger('csv')"
            >
                {{ t('dataTable.exportCsv') }}
            </Button>
        </div>

        <!-- Pagination -->
        <nav v-if="paginated" :class="paginationClasses" :aria-label="t('dataTable.pagination')">
            <div class="flex min-w-0 flex-wrap items-center gap-3">
                <span class="min-w-0 text-sm font-medium wrap-anywhere">
                    {{ t('dataTable.pageInfo', { current: pagination.currentPage.value, total: pagination.totalPages.value }) }}
                </span>
                <SelectRoot
                    v-model:open="pageSizeOpen"
                    :model-value="String(pagination.currentPageSize.value)"
                    @update:model-value="handleSetPageSize(Number($event))"
                >
                    <SelectTrigger
                        size="sm"
                        class="w-auto"
                        :aria-label="t('dataTable.perPage')"
                    >
                        <SelectValue>{{ pagination.currentPageSize.value }} {{ t('dataTable.perPage') }}</SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem
                            v-for="sizeOption in pageSizeOptions"
                            :key="sizeOption"
                            :value="String(sizeOption)"
                        >
                            {{ sizeOption }} {{ t('dataTable.perPage') }}
                        </SelectItem>
                    </SelectContent>
                </SelectRoot>
            </div>
            <div ref="paginationControls" class="grid shrink-0 grid-cols-2 gap-2 @3xs/table-pages:grid-cols-4">
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === 1"
                    :aria-label="t('dataTable.firstPage')"
                    @click="handleGoToPage(1)"
                >
                    <ChevronsLeft :class="horizontalIconClasses" aria-hidden="true" />
                </Button>
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === 1"
                    v-bind="pageStepAttrs"
                    :aria-label="t('dataTable.previousPage')"
                    @click="handleGoToPage(pagination.currentPage.value - 1)"
                >
                    <ChevronLeft :class="horizontalIconClasses" aria-hidden="true" />
                </Button>
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === pagination.totalPages.value"
                    v-bind="pageStepAttrs"
                    :aria-label="t('dataTable.nextPage')"
                    @click="handleGoToPage(pagination.currentPage.value + 1)"
                >
                    <ChevronRight :class="horizontalIconClasses" aria-hidden="true" />
                </Button>
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === pagination.totalPages.value"
                    :aria-label="t('dataTable.lastPage')"
                    @click="handleGoToPage(pagination.totalPages.value)"
                >
                    <ChevronsRight :class="horizontalIconClasses" aria-hidden="true" />
                </Button>
            </div>
        </nav>

        <!-- 外层按视口高度居中，内层在较矮的滚动容器中跟随可见区域。 -->
        <div v-if="loading" ref="loadingMask" :class="loadingClasses">
            <div class="sticky inset-y-0 flex h-full max-h-dvh min-w-0 max-w-full items-center justify-center">
                <div class="sticky inset-y-0 flex min-w-0 max-w-full items-center justify-center p-2 wrap-anywhere">
                    <slot name="loading">
                        <div class="inline-flex items-center justify-center border-3 border-brutal bg-brutal-bg p-2 shadow-brutal">
                            <Spinner />
                        </div>
                    </slot>
                </div>
            </div>
        </div>

        <slot name="footer" />
    </div>
</template>
