import { computed, watch, toValue, type ComputedRef, type DeepReadonly, type MaybeRefOrGetter } from 'vue'
import type { DataTableColumn, DataTableFilterState, DataTableFilterValue } from '@/types/data-table'
import { useDataTableFilter, type UseDataTableFilterReturn } from '@/composables/useDataTableFilter'
import { useDataTableSortModel } from '@/composables/useDataTableSort'
import { useDataTablePagination, type UseDataTablePaginationReturn } from '@/composables/useDataTablePagination'
import { useDataTableSelection, type UseDataTableSelectionOptions, type UseDataTableSelectionReturn } from '@/composables/useDataTableSelection'

export interface UseDataTablePipelineOptions<T extends object> {
    data: MaybeRefOrGetter<T[]>
    columns: MaybeRefOrGetter<DataTableColumn<T>[]>
    rowKey: UseDataTableSelectionOptions<T>['rowKey']
    sortable?: MaybeRefOrGetter<boolean | undefined>
    filterable?: MaybeRefOrGetter<boolean | undefined>
    selectable?: MaybeRefOrGetter<boolean | undefined>
    paginated?: MaybeRefOrGetter<boolean | undefined>
    pageSize?: MaybeRefOrGetter<number | undefined>
}

export interface UseDataTablePipelineReturn<T extends object> {
    displayData: ComputedRef<T[]>
    filteredData: ComputedRef<T[]>
    sortedData: ComputedRef<T[]>
    totalFilteredItems: ComputedRef<number>
    hasActiveFilter: ComputedRef<boolean>
    activeColumnId: ComputedRef<string | null>
    filter: UseDataTableFilterReturn<T>
    sort: ReturnType<typeof useDataTableSortModel<T>>
    pagination: UseDataTablePaginationReturn
    selection: UseDataTableSelectionReturn<T>
    applyColumnFilterPatch: (patch: DataTableFilterState) => void
}

interface RowKeySnapshot {
    count: number
    keys: ReadonlySet<string | number>
}

function isFilterValueEmpty(value: DeepReadonly<DataTableFilterValue>, filterType: DataTableColumn['filterType']): boolean {
    if (value === null || value === undefined) return true
    if (value === '') return filterType !== 'select'
    if (Array.isArray(value)) return value.length === 0
    if (typeof value === 'object' && 'start' in value) return !value.start && !value.end
    return false
}

export function useDataTablePipeline<T extends object>(
    options: UseDataTablePipelineOptions<T>,
): UseDataTablePipelineReturn<T> {
    const rawData = computed(() => toValue(options.data) ?? [])

    const filter = useDataTableFilter<T>({
        columns: () => toValue(options.columns),
        filterable: () => toValue(options.filterable),
    })

    const filteredData = computed(() => filter.filteredData(rawData.value))
    const totalFilteredItems = computed(() => filteredData.value.length)
    const hasActiveFilter = computed(() => {
        if (!toValue(options.filterable)) return false
        const { global, columns } = filter.filterState.value
        return Boolean(global?.trim()) || toValue(options.columns).some(
            column => !column.hidden && !isFilterValueEmpty(columns[column.id], column.filterType),
        )
    })

    const sort = useDataTableSortModel<T>({
        columns: () => toValue(options.columns),
        sortable: () => toValue(options.sortable),
    })

    const sortedData = computed(() => sort.sortedData(filteredData.value))

    const pagination = useDataTablePagination({
        paginated: () => toValue(options.paginated),
        pageSize: options.pageSize,
        totalItems: () => totalFilteredItems.value,
    })

    const displayData = computed(() => pagination.paginatedData(sortedData.value))

    const selection = useDataTableSelection<T>({
        selectable: () => toValue(options.selectable),
        rowKey: options.rowKey,
        displayData: () => displayData.value,
        data: () => rawData.value,
    })

    const activeColumnId = computed(() => sort.activeSort.value?.column.id ?? null)

    function applyColumnFilterPatch(patch: DataTableFilterState) {
        const currentGlobal = patch.global !== undefined ? patch.global : filter.filterState.value.global
        const nextColumns = { ...filter.filterState.value.columns } as Record<string, DataTableFilterValue>
        if (patch.columns) {
            for (const [columnId, value] of Object.entries(patch.columns)) {
                const column = toValue(options.columns).find(({ id }) => id === columnId)
                if (isFilterValueEmpty(value, column?.filterType)) {
                    delete nextColumns[columnId]
                } else {
                    nextColumns[columnId] = value
                }
            }
        }
        filter.setFilterState({
            global: currentGlobal,
            columns: nextColumns,
        })
    }

    watch(
        (): RowKeySnapshot => {
            const rows: T[] = rawData.value
            return {
                count: rows.length,
                keys: new Set<string | number>(rows.map((row: T): string | number => selection.getRowKey(row))),
            }
        },
        (newSnapshot: RowKeySnapshot, oldSnapshot: RowKeySnapshot): void => {
            const newKeys: ReadonlySet<string | number> = newSnapshot.keys
            const oldKeys: ReadonlySet<string | number> = oldSnapshot.keys
            if (
                newSnapshot.count !== oldSnapshot.count
                || newKeys.size !== oldKeys.size
                || [...newKeys].some((key: string | number): boolean => !oldKeys.has(key))
            ) {
                selection.clearSelection()
                pagination.goToPage(1)
            }
        },
    )

    return {
        displayData,
        filteredData,
        sortedData,
        totalFilteredItems,
        hasActiveFilter,
        activeColumnId,
        filter,
        sort,
        pagination,
        selection,
        applyColumnFilterPatch,
    }
}
