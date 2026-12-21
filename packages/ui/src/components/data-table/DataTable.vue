<script setup lang="ts" generic="T extends object = Record<string, unknown>">
import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, readonly, ref, shallowRef, watch, watchEffect, markRaw, useId, useSlots, type DeepReadonly, type HTMLAttributes } from 'vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE_OPTIONS, DATA_TABLE_COLUMN_WIDTH_FALLBACK_PX, DATA_TABLE_EXPAND_COLUMN_WIDTH_PX, DATA_TABLE_SELECT_COLUMN_WIDTH_PX, DATA_TABLE_ROW_HEIGHT_FALLBACK_PX, DATA_TABLE_FIXED_COLUMN_Z_INDEX } from '@/lib/defaults'
import { getResizeObserverCtor } from '@/lib/env'
import { useElementRtl } from '@/lib/element-direction'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { usePaginationFocus } from '@/lib/pagination-focus'
import { useLocale } from '@/composables/useLocale'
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
import Checkbox from '../checkbox/Checkbox.vue'
import { SelectRoot, SelectValue } from 'reka-ui'
import SelectTrigger from '../select/SelectTrigger.vue'
import SelectContent from '../select/SelectContent.vue'
import SelectItem from '../select/SelectItem.vue'
import {
    Loader2,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    Inbox,
    ChevronDown,
} from '@lucide/vue'
import VirtualScroll from '../virtual-scroll/VirtualScroll.vue'
import DataTableColumnFilter from './DataTableColumnFilter.vue'

defineOptions({ inheritAttrs: false })

const slots = useSlots()
const { t } = useLocale()
const titleId = useId()
const DATA_TABLE_WIDTH_MEASUREMENT_TOLERANCE_PX = 0.5
const rootRef = ref<HTMLElement | null>(null)
const rtl = useElementRtl(rootRef)
const horizontalIconClasses = computed(() => cn(iconSizeVariants({ size: 'md' }), rtl.value && 'rotate-180'))
const paginationControls = ref<HTMLElement | null>(null)
const horizontalScrollRef = ref<HTMLElement | null>(null)
const stickyHeaderScrollRef = ref<HTMLElement | null>(null)
const measuredWidths = shallowRef<Record<string, number>>({})
let fixedWidthObserver: ResizeObserver | null = null
const observedWidthElements = new Set<HTMLElement>()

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

function resolveDeclaredWidth(column: DataTableColumn<T>): number {
    if (typeof column.width === 'number') return column.width
    const match = typeof column.width === 'string' ? /^(\d+(?:\.\d+)?)px$/.exec(column.width) : null
    return match ? Number(match[1]) : DATA_TABLE_COLUMN_WIDTH_FALLBACK_PX
}

function getMeasuredWidth(key: string, fallback: number): number {
    return measuredWidths.value[key] ?? fallback
}

function getColumnWidth(column: DataTableColumn<T>): number {
    return getMeasuredWidth(`column:${column.id}`, resolveDeclaredWidth(column))
}

function getUtilityColumnOffset(kind: 'expand' | 'select'): number {
    if (kind === 'expand') return 0
    return props.expandable ? getMeasuredWidth('expand', DATA_TABLE_EXPAND_COLUMN_WIDTH_PX) : 0
}

function getUtilityColumnWidth(kind: 'expand' | 'select'): number {
    return getMeasuredWidth(kind, kind === 'expand' ? DATA_TABLE_EXPAND_COLUMN_WIDTH_PX : DATA_TABLE_SELECT_COLUMN_WIDTH_PX)
}

// 固定列偏移使用表头的实际轨道宽度，与浏览器表格布局保持一致。
function getFixedColumnOffset(column: DataTableColumn<T>, side: 'left' | 'right'): number {
    const cols = visibleColumns.value.filter(c => c.fixed === side)
    const index = cols.findIndex(c => c.id === column.id)
    if (index === -1) return 0

    let offset = 0
    if (side === 'left') {
        if (props.expandable) offset += getUtilityColumnWidth('expand')
        if (props.selectable) offset += getUtilityColumnWidth('select')
        for (let i = 0; i < index; i++) offset += getColumnWidth(cols[i]!)
    } else {
        for (let i = index + 1; i < cols.length; i++) offset += getColumnWidth(cols[i]!)
    }
    return offset
}

const fixedColumnWidths = computed(() => {
    let left = (props.expandable ? getUtilityColumnWidth('expand') : 0)
        + (props.selectable ? getUtilityColumnWidth('select') : 0)
    let right = 0
    for (const column of visibleColumns.value) {
        if (column.fixed === 'left') left += getColumnWidth(column)
        if (column.fixed === 'right') right += getColumnWidth(column)
    }
    return { left, right }
})

const nativeStickyTableWidth = computed(() => {
    const observedTableWidth = measuredWidths.value.table
    if (observedTableWidth) return observedTableWidth

    const columnWidths = [
        ...(props.expandable ? [getUtilityColumnWidth('expand')] : []),
        ...(props.selectable ? [getUtilityColumnWidth('select')] : []),
        ...visibleColumns.value.map(getColumnWidth),
    ]
    return columnWidths.every(width => width > 0) ? columnWidths.reduce((total, width) => total + width, 0) : undefined
})

const virtualTableWidth = computed(() => {
    const observedWidth = measuredWidths.value['virtual-table']
    if (observedWidth) return observedWidth

    const columnWidths = [
        ...(props.expandable ? [getUtilityColumnWidth('expand')] : []),
        ...(props.selectable ? [getUtilityColumnWidth('select')] : []),
        ...visibleColumns.value.map(getColumnWidth),
    ]
    return columnWidths.every(width => width > 0) ? columnWidths.reduce((total, width) => total + width, 0) : undefined
})

function getNativeColumnWidthStyle(column: DataTableColumn<T>): string | undefined {
    const width = measuredWidths.value[`column:${column.id}`]
    if (width) return `${width}px`
    if (typeof column.width === 'number') return `${column.width}px`
    return typeof column.width === 'string' && /^\d+(?:\.\d+)?px$/.test(column.width) ? column.width : undefined
}

let mirroredStickyScrollLeft = 0

function syncStickyHeaderScroll(): void {
    const horizontalScrollElement = props.virtualScroll?.enabled
        ? virtualScrollRef.value?.$el
        : horizontalScrollRef.value
    if (!stickyHeaderScrollRef.value || !horizontalScrollElement) return
    stickyHeaderScrollRef.value.scrollLeft = horizontalScrollElement.scrollLeft
    mirroredStickyScrollLeft = stickyHeaderScrollRef.value.scrollLeft
}

function handleHorizontalScroll(): void {
    syncStickyHeaderScroll()
}

function handleStickyHeaderScroll(): void {
    const horizontalScrollElement = props.virtualScroll?.enabled
        ? virtualScrollRef.value?.$el
        : horizontalScrollRef.value
    if (!stickyHeaderScrollRef.value || !horizontalScrollElement) return
    const scrollLeft = stickyHeaderScrollRef.value.scrollLeft
    // 镜像滚动也会异步发出 scroll，表体可能已接收了更新的位置。
    if (scrollLeft !== mirroredStickyScrollLeft) horizontalScrollElement.scrollLeft = scrollLeft
}

function handleFixedWidthResize(entries: ResizeObserverEntry[]): void {
    const nextWidths = { ...measuredWidths.value }
    let changed = false

    for (const entry of entries) {
        const target = entry.target as HTMLElement
        const key = target.dataset.tableWidthKey
        if (!key) continue
        const borderBox = Array.isArray(entry.borderBoxSize) ? entry.borderBoxSize[0] : entry.borderBoxSize
        const width = target.getBoundingClientRect().width || borderBox?.inlineSize || entry.contentRect.width
        if (width <= 0 || Math.abs((nextWidths[key] ?? 0) - width) < DATA_TABLE_WIDTH_MEASUREMENT_TOLERANCE_PX) continue
        nextWidths[key] = width
        changed = true
    }

    if (changed) measuredWidths.value = nextWidths
}

function syncFixedWidthObservers(): void {
    const ResizeObserverCtor = getResizeObserverCtor()
    if (!ResizeObserverCtor || !rootRef.value) return
    if (!fixedWidthObserver) fixedWidthObserver = new ResizeObserverCtor(handleFixedWidthResize)

    const elements = Array.from(rootRef.value.querySelectorAll<HTMLElement>('[data-table-width-key]'))
    const currentElements = new Set(elements)
    for (const element of observedWidthElements) {
        if (currentElements.has(element)) continue
        fixedWidthObserver.unobserve(element)
        observedWidthElements.delete(element)
    }

    const currentKeys = new Set(elements.map(element => element.dataset.tableWidthKey).filter((key): key is string => Boolean(key)))
    const retainedWidths = Object.fromEntries(Object.entries(measuredWidths.value).filter(([key]) => currentKeys.has(key)))
    if (Object.keys(retainedWidths).length !== Object.keys(measuredWidths.value).length) measuredWidths.value = retainedWidths

    for (const element of elements) {
        if (observedWidthElements.has(element)) continue
        fixedWidthObserver.observe(element)
        observedWidthElements.add(element)
    }
}

onMounted(async () => {
    await nextTick()
    syncFixedWidthObservers()
    syncStickyHeaderScroll()
})

onUpdated(() => {
    syncFixedWidthObservers()
    syncStickyHeaderScroll()
})

onBeforeUnmount(() => {
    fixedWidthObserver?.disconnect()
    fixedWidthObserver = null
    observedWidthElements.clear()
})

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

usePaginationFocus(paginationControls, pagination.currentPage, pagination.totalPages)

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

function gridCellAttrs(tabStop = false) {
    return { tabindex: tabStop ? 0 : -1, class: gridCellFocusClasses }
}

function getHeaderFocusAttrs(first: boolean, sortable = false) {
    return gridCellAttrs(sortable || (first && !hasSortableHeader.value))
}

const { moveGridFocus, focusMountedGridRow, revealFocusedGridControl, resetGridFocus, clearGridPosition } = useDataTableGridFocus({
    visibleColumnCount, fixedColumnWidths, virtualRows, virtualScrollRef,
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

function exportData(format: 'csv' | 'json') {
    const selectedData = selection.getSelectedRows()
    emit('export', format, selectedData)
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

const gridTemplateColumns = computed(() => {
    const parts: string[] = []
    if (props.expandable) parts.push(`${DATA_TABLE_EXPAND_COLUMN_WIDTH_PX}px`)
    if (props.selectable) parts.push(`${DATA_TABLE_SELECT_COLUMN_WIDTH_PX}px`)

    visibleColumns.value.forEach((col) => {
        if (!col.width) {
            parts.push('1fr')
        } else if (typeof col.width === 'number') {
            parts.push(`${col.width}px`)
        } else if (col.width === 'auto') {
            parts.push('1fr')
        } else {
            parts.push(col.width)
        }
    })
    return parts.join(' ')
})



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

const rootStyle = computed(() => {
    if (!props.virtualScroll?.enabled) return undefined
    return {
        '--row-height': `${props.virtualScroll.rowHeight ?? DATA_TABLE_ROW_HEIGHT_FALLBACK_PX}px`,
    }
})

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

function getRowClasses(row: T): string {
    const selected = selection.selectedRows.value.has(selection.getRowKey(row))
    return cn(
        dataTableRowVariants({
            selected,
            // 选中行不叠加条纹：even:bg-* 伪类特异性高于 bg-brutal-primary，
            // 偶数行选中时条纹灰会覆盖选中态背景，导致选中行外观不一致
            striped: props.striped && !selected,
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
        striped: props.striped && !selected && !active && rowIndex % 2 === 1,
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
            <div v-if="filterable" class="flex min-w-0 items-center gap-2">
                <Input
                    :model-value="filter.filterState.value.global"
                    size="sm"
                    :placeholder="filterPlaceholder ?? t('dataTable.filterPlaceholder')"
                    :aria-label="filterPlaceholder ?? t('dataTable.filterPlaceholder')"
                    class="w-full sm:w-auto"
                    @update:model-value="filter.setGlobalFilter"
                />
            </div>
            <div class="flex flex-wrap items-center gap-2">
                <slot name="toolbar" />
                <Button
                    v-if="selectable && selection.selectedRows.value.size > 0"
                    variant="primary"
                    size="sm"
                    @click="exportData('csv')"
                >
                    {{ t('dataTable.exportCsv') }}
                </Button>
            </div>
        </div>

        <!-- Table / Virtual Scroll -->
        <div
            ref="gridRef"
            class="min-w-0"
            role="grid"
            v-bind="getGridName($attrs)"
            :aria-rowcount="virtualRows?.count"
            :aria-colcount="virtualRows ? visibleColumnCount : undefined"
            :aria-multiselectable="selectable || undefined"
            @keydown="moveGridFocus"
            @focusin="revealFocusedGridControl"
            @focusout="clearGridPosition"
        >
            <!-- 虚拟滚动启用时的布局 -->
            <template v-if="props.virtualScroll?.enabled">
                <div :class="stickyHeaderClasses" data-table-sticky-header role="presentation">
                    <div ref="stickyHeaderScrollRef" class="overflow-hidden" data-table-sticky-scroll @scroll="handleStickyHeaderScroll">
                <div class="w-full min-w-max border-collapse" role="presentation" data-table-width-key="virtual-table">
                    <!-- Header -->
                    <div :class="headerClasses" role="rowgroup">
                        <div
                            class="grid border-b-3 border-brutal"
                            :style="{ gridTemplateColumns }"
                            role="row"
                            :aria-rowindex="HEADER_ROW_INDEX"
                        >
                            <div v-if="expandable" class="w-10 bg-brutal-muted px-2 py-3 text-center flex items-center justify-center font-bold" role="columnheader" v-bind="getHeaderFocusAttrs(true)" data-table-width-key="expand" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('expand')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
                                <span class="sr-only">{{ t('dataTable.expandColumn') }}</span>
                            </div>
                            <div v-if="selectable" class="w-12 bg-brutal-muted px-4 py-3 text-center flex items-center justify-center" role="columnheader" v-bind="getHeaderFocusAttrs(!expandable)" data-table-width-key="select" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('select')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
                                <Checkbox
                                    :checked="selection.isIndeterminate.value ? 'indeterminate' : selection.isAllSelected.value"
                                    :aria-label="selectAllLabel"
                                    size="sm"
                                    class="cursor-pointer"
                                    @update:checked="handleToggleAll"
                                />
                            </div>
                            <div
                                v-for="column in visibleColumns"
                                :key="column.id"
                                :class="[getHeadClasses(column), 'flex items-center']"
                                :style="{
                                    position: column.fixed ? 'sticky' : undefined,
                                    left: column.fixed === 'left' ? `${getFixedColumnOffset(column, 'left')}px` : undefined,
                                    right: column.fixed === 'right' ? `${getFixedColumnOffset(column, 'right')}px` : undefined,
                                    zIndex: column.fixed ? DATA_TABLE_FIXED_COLUMN_Z_INDEX : undefined,
                                }"
                                role="columnheader"
                                :data-table-width-key="`column:${column.id}`"
                                :data-table-fixed-column="column.fixed ? column.id : undefined"
                                v-bind="getHeaderFocusAttrs(!expandable && !selectable && column.id === visibleColumns[0]?.id, sort.canSortColumn(column.id))"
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
                                        :filter-state="columnFilterState"
                                        :column="column"
                                        :header-label="getHeaderLabel(column)"
                                        @update:filter-state="applyColumnFilterPatch"
                                    />
                                    
                                    <span v-if="sort.canSortColumn(column.id)" class="inline-flex text-inherit">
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
                        :item-height="props.virtualScroll.rowHeight === 'auto' ? DATA_TABLE_ROW_HEIGHT_FALLBACK_PX : props.virtualScroll.rowHeight"
                        :dynamic-height="props.virtualScroll.rowHeight === 'auto' || props.expandable"
                        role="rowgroup"
                        item-role="none"
                        :aria-label="undefined"
                        class="w-full min-w-0 max-h-[400px] overflow-x-auto overflow-y-auto border-3 border-t-0 border-brutal"
                        data-table-horizontal-scroll
                        @scroll="handleHorizontalScroll"
                    >
                        <template #default="{ index: rowIndex }">
                            <div v-if="displayData[rowIndex]" class="flex flex-col w-full border-b border-brutal/30 last:border-b-0">
                                <div
                                    :ref="element => handleVirtualRowRef(element, rowIndex)"
                                    class="grid"
                                    :style="{ gridTemplateColumns, minWidth: virtualTableWidth ? `${virtualTableWidth}px` : undefined }"
                                    :class="getRowClasses(displayData[rowIndex])"
                                    role="row"
                                    :data-table-row-key="getFocusRowKey(displayData[rowIndex])"
                                    :aria-rowindex="getVirtualRowIndex(rowIndex)"
                                    :tabindex="rowClickable ? 0 : undefined"
                                    :aria-selected="selectable ? selection.selectedRows.value.has(selection.getRowKey(displayData[rowIndex])) : undefined"
                                    :aria-expanded="expandable ? isRowExpanded(displayData[rowIndex]) : undefined"
                                    @click="handleRowClick(displayData[rowIndex], $event)"
                                    @keydown.enter="handleRowClick(displayData[rowIndex], $event)"
                                >
                                    <div v-if="expandable" :class="['w-10 px-2 py-3 text-center flex items-center justify-center', getFixedCellClasses(displayData[rowIndex], rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('expand')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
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
                                            />
                                            <ChevronRight
                                                v-else
                                                :class="horizontalIconClasses"
                                                class="transition-transform motion-reduce:transition-none"
                                            />
                                        </Button>
                                    </div>
                                    <div v-if="selectable" :class="['w-12 px-4 py-3 text-center flex items-center justify-center', getFixedCellClasses(displayData[rowIndex], rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('select')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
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
                                        :style="{
                                            position: column.fixed ? 'sticky' : undefined,
                                            left: column.fixed === 'left' ? `${getFixedColumnOffset(column, 'left')}px` : undefined,
                                            right: column.fixed === 'right' ? `${getFixedColumnOffset(column, 'right')}px` : undefined,
                                            zIndex: column.fixed ? DATA_TABLE_FIXED_COLUMN_Z_INDEX : undefined,
                                        }"
                                        role="gridcell"
                                        v-bind="gridCellAttrs()"
                                        :data-table-column-id="column.id"
                                        :data-table-fixed-column="column.fixed ? column.id : undefined"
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
                                                />
                                                <ChevronRight
                                                    v-else
                                                    :class="horizontalIconClasses"
                                                    class="transition-transform motion-reduce:transition-none"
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
                    
                    <!-- Empty State for Virtual Scroll -->
                    <div v-else :class="emptyClasses" role="rowgroup">
                        <div role="row" :aria-rowindex="getVirtualRowIndex(0)">
                            <div role="gridcell" v-bind="gridCellAttrs()" :aria-colspan="visibleColumnCount" class="w-full text-center py-8">
                                <slot name="empty">
                                    <span class="inline-flex items-center justify-center border-3 border-brutal shadow-brutal p-3 bg-brutal-bg">
                                        <Inbox class="w-6 h-6" />
                                    </span>
                                    <p class="font-black mt-2">
                                        {{ emptyMessage || t('dataTable.noData') }}
                                    </p>
                                </slot>
                            </div>
                        </div>
                    </div>
            </template>

            <!-- Native Table Layout -->
            <template v-else>
                <div v-if="stickyHeader" :class="stickyHeaderClasses" data-table-sticky-header role="presentation">
                    <div ref="stickyHeaderScrollRef" class="overflow-hidden" data-table-sticky-scroll @scroll="handleStickyHeaderScroll">
                        <table role="presentation" class="table-fixed border-collapse" :style="nativeStickyTableWidth ? { width: `${nativeStickyTableWidth}px` } : undefined">
                            <colgroup>
                                <col v-if="expandable" :style="{ width: `${getUtilityColumnWidth('expand')}px` }">
                                <col v-if="selectable" :style="{ width: `${getUtilityColumnWidth('select')}px` }">
                                <col v-for="column in visibleColumns" :key="column.id" :style="getNativeColumnWidthStyle(column) ? { width: getNativeColumnWidthStyle(column) } : undefined">
                            </colgroup>
                            <thead role="rowgroup">
                                <tr role="row">
                                    <th v-if="expandable" role="columnheader" v-bind="getHeaderFocusAttrs(true)" class="w-10 bg-brutal-muted px-2 py-3 text-center" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('expand')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
                                        <span class="sr-only">{{ t('dataTable.expandColumn') }}</span>
                                    </th>
                                    <th v-if="selectable" role="columnheader" v-bind="getHeaderFocusAttrs(!expandable)" class="w-12 bg-brutal-muted px-4 py-3 text-center" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('select')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
                                        <Checkbox
                                            :checked="selection.isIndeterminate.value ? 'indeterminate' : selection.isAllSelected.value"
                                            :aria-label="selectAllLabel"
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
                                            position: column.fixed ? 'sticky' : undefined,
                                            left: column.fixed === 'left' ? `${getFixedColumnOffset(column, 'left')}px` : undefined,
                                            right: column.fixed === 'right' ? `${getFixedColumnOffset(column, 'right')}px` : undefined,
                                            zIndex: column.fixed ? DATA_TABLE_FIXED_COLUMN_Z_INDEX : undefined,
                                        }"
                                        :data-table-fixed-column="column.fixed ? column.id : undefined"
                                        role="columnheader"
                                        v-bind="getHeaderFocusAttrs(!expandable && !selectable && column.id === visibleColumns[0]?.id, sort.canSortColumn(column.id))"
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
                                                :filter-state="columnFilterState"
                                                :column="column"
                                                :header-label="getHeaderLabel(column)"
                                                @update:filter-state="applyColumnFilterPatch"
                                            />
                                            <span v-if="sort.canSortColumn(column.id)" class="inline-flex text-inherit">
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

                <div ref="horizontalScrollRef" class="min-w-0 overflow-x-auto" data-table-horizontal-scroll @scroll="handleHorizontalScroll">
            <table role="presentation" class="w-full border-collapse" data-table-width-key="table">
                <colgroup>
                    <col v-if="expandable" data-table-width-key="expand">
                    <col v-if="selectable" data-table-width-key="select">
                    <col v-for="column in visibleColumns" :key="column.id" :data-table-width-key="`column:${column.id}`">
                </colgroup>
                <!-- Header -->
                <thead
                    :class="headerClasses"
                    data-table-original-header
                    role="rowgroup"
                    :aria-hidden="stickyHeader ? 'true' : undefined"
                    :inert="stickyHeader || undefined"
                    :style="stickyHeader ? { visibility: 'collapse' } : undefined"
                >
                    <tr role="row">
                        <th v-if="expandable" role="columnheader" v-bind="getHeaderFocusAttrs(true)" class="w-10 bg-brutal-muted px-2 py-3 text-center" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('expand')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
                            <span class="sr-only">{{ t('dataTable.expandColumn') }}</span>
                        </th>
                        <th v-if="selectable" role="columnheader" v-bind="getHeaderFocusAttrs(!expandable)" class="w-12 bg-brutal-muted px-4 py-3 text-center" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('select')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
                            <Checkbox
                                :checked="selection.isIndeterminate.value ? 'indeterminate' : selection.isAllSelected.value"
                                :aria-label="selectAllLabel"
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
                                position: column.fixed ? 'sticky' : undefined,
                                left: column.fixed === 'left' ? `${getFixedColumnOffset(column, 'left')}px` : undefined,
                                right: column.fixed === 'right' ? `${getFixedColumnOffset(column, 'right')}px` : undefined,
                                zIndex: column.fixed ? DATA_TABLE_FIXED_COLUMN_Z_INDEX : undefined,
                            }"
                            role="columnheader"
                            :data-table-fixed-column="column.fixed ? column.id : undefined"
                            v-bind="getHeaderFocusAttrs(!expandable && !selectable && column.id === visibleColumns[0]?.id, sort.canSortColumn(column.id))"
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
                                    :filter-state="columnFilterState"
                                    :column="column"
                                    :header-label="getHeaderLabel(column)"
                                    @update:filter-state="applyColumnFilterPatch"
                                />

                                <span v-if="sort.canSortColumn(column.id)" class="inline-flex text-inherit">
                                    <ArrowUp v-if="getSortDirection(column.id) === 'asc'" class="w-4 h-4" />
                                    <ArrowDown v-else-if="getSortDirection(column.id) === 'desc'" class="w-4 h-4" />
                                    <ArrowUpDown v-else class="w-4 h-4" />
                                </span>
                            </div>
                        </th>
                    </tr>
                </thead>

                <!-- Body -->
                <tbody role="rowgroup">
                    <template v-if="displayData.length > 0">
                        <template
                            v-for="(row, rowIndex) in displayData"
                            :key="selection.getRowKey(row)"
                        >
                            <!-- 主行 -->
                            <tr
                                :class="getRowClasses(row)"
                                role="row"
                                :data-table-row-key="getFocusRowKey(row)"
                                :tabindex="rowClickable ? 0 : undefined"
                                :aria-selected="selectable ? selection.selectedRows.value.has(selection.getRowKey(row)) : undefined"
                                :aria-expanded="expandable ? isRowExpanded(row) : undefined"
                                @click="handleRowClick(row, $event)"
                                @keydown.enter="handleRowClick(row, $event)"
                            >
                                <td v-if="expandable" :class="['w-10 px-2 py-3 text-center', getFixedCellClasses(row, rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('expand')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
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
                                        />
                                        <ChevronRight
                                            v-else
                                            :class="horizontalIconClasses"
                                            class="transition-transform motion-reduce:transition-none"
                                        />
                                    </Button>
                                </td>
                                <td v-if="selectable" :class="['w-12 px-4 py-3 text-center', getFixedCellClasses(row, rowIndex, false)]" role="gridcell" v-bind="gridCellAttrs()" :style="{ position: 'sticky', left: `${getUtilityColumnOffset('select')}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }">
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
                                    :data-table-column-id="column.id"
                                    :style="{
                                        position: column.fixed ? 'sticky' : undefined,
                                        left: column.fixed === 'left' ? `${getFixedColumnOffset(column, 'left')}px` : undefined,
                                        right: column.fixed === 'right' ? `${getFixedColumnOffset(column, 'right')}px` : undefined,
                                        zIndex: column.fixed ? DATA_TABLE_FIXED_COLUMN_Z_INDEX : undefined,
                                    }"
                                    :data-table-fixed-column="column.fixed ? column.id : undefined"
                                    :rowspan="getCellSpan(rowIndex, columnIndex)?.[0] || undefined"
                                    :colspan="getCellSpan(rowIndex, columnIndex)?.[1] || undefined"
                                    role="gridcell"
                                    v-bind="gridCellAttrs()"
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
                                            />
                                            <ChevronRight
                                                v-else
                                                :class="horizontalIconClasses"
                                                class="transition-transform motion-reduce:transition-none"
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
                    </template>
                    <template v-else>
                        <tr role="row">
                            <td
                                :colspan="visibleColumnCount"
                                :class="emptyClasses"
                                role="gridcell"
                                v-bind="gridCellAttrs()"
                            >
                                <slot name="empty">
                                    <span class="inline-flex items-center justify-center border-3 border-brutal shadow-brutal p-3">
                                        <Inbox class="w-6 h-6" />
                                    </span>
                                    <p class="font-black">
                                        {{ emptyMessage || t('dataTable.noData') }}
                                    </p>
                                </slot>
                            </td>
                        </tr>
                    </template>
                </tbody>
            </table>
                </div>
            </template>
        </div>

        <!-- Pagination -->
        <nav v-if="paginated" :class="paginationClasses" :aria-label="t('dataTable.pagination')">
            <div class="flex min-w-0 flex-wrap items-center gap-4">
                <span class="shrink-0 whitespace-nowrap text-sm font-medium">
                    {{ t('dataTable.pageInfo', { current: pagination.currentPage.value, total: pagination.totalPages.value }) }}
                </span>
                <SelectRoot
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
            <div ref="paginationControls" class="flex flex-wrap items-center gap-1">
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === 1"
                    :aria-label="t('dataTable.firstPage')"
                    @click="handleGoToPage(1)"
                >
                    <ChevronsLeft :class="horizontalIconClasses" />
                </Button>
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === 1"
                    data-page-step
                    :aria-label="t('dataTable.previousPage')"
                    @click="handleGoToPage(pagination.currentPage.value - 1)"
                >
                    <ChevronLeft :class="horizontalIconClasses" />
                </Button>
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === pagination.totalPages.value"
                    data-page-step
                    :aria-label="t('dataTable.nextPage')"
                    @click="handleGoToPage(pagination.currentPage.value + 1)"
                >
                    <ChevronRight :class="horizontalIconClasses" />
                </Button>
                <Button
                    variant="default"
                    size="icon"
                    :disabled="pagination.currentPage.value === pagination.totalPages.value"
                    :aria-label="t('dataTable.lastPage')"
                    @click="handleGoToPage(pagination.totalPages.value)"
                >
                    <ChevronsRight :class="horizontalIconClasses" />
                </Button>
            </div>
        </nav>

        <!-- Loading Overlay -->
        <div v-if="loading" :class="loadingClasses">
            <slot name="loading">
                <span class="inline-flex items-center justify-center border-3 border-brutal bg-brutal-bg p-2 shadow-brutal">
                    <Loader2 class="w-8 h-8 animate-spin text-brutal-fg motion-reduce:animate-none" />
                </span>
            </slot>
        </div>

        <!-- Selection Info -->
        <div
            v-if="selectable && selection.selectedRows.value.size > 0"
            class="sticky bottom-0 px-4 py-2 border-t-3 border-brutal bg-brutal-primary text-brutal-primary-foreground text-sm font-black"
        >
            {{ t('dataTable.selectedRows', { count: selection.selectedRows.value.size }) }}
        </div>

        <slot name="footer" />
    </div>
</template>
