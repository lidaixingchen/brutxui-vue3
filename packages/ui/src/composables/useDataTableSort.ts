import { readonly, ref, computed, toValue, type DeepReadonly, type MaybeRefOrGetter, type Ref } from 'vue'
import type { DataTableColumn, DataTableSortState } from '@/types/data-table'
import { getCellValue } from '@/lib/data-table-utils'

export interface UseDataTableSortOptions<T extends object> {
    columns: MaybeRefOrGetter<DataTableColumn<T>[]>
    sortable: MaybeRefOrGetter<boolean | undefined>
}

export interface UseDataTableSortReturn<T> {
    /** 只读视图：修改请经 toggleSort */
    sortState: DeepReadonly<Ref<DataTableSortState>>
    toggleSort: (columnId: string) => void
    sortedData: (data: T[]) => T[]
}

type SortKey = number | string | null

function toComparableNumber(value: unknown): number | null {
    if (typeof value === 'number' && !Number.isNaN(value)) return value
    if (value instanceof Date) {
        const time = value.getTime()
        return Number.isNaN(time) ? null : time
    }
    return null
}

function parseStringToNumber(text: string): number | null {
    const trimmed = text.trim()
    if (!trimmed) return null
    const num = Number(trimmed)
    if (!Number.isNaN(num)) return num
    const time = Date.parse(trimmed)
    return Number.isNaN(time) ? null : time
}

function getSortKey(value: unknown, comparableNumber: number | null, parseStrings: boolean): SortKey {
    if (comparableNumber !== null) return comparableNumber
    if (value === null || value === undefined || Number.isNaN(value)) return null
    if (parseStrings && typeof value === 'string') return parseStringToNumber(value) ?? value
    return String(value)
}

function compareSortKeys(a: SortKey, b: SortKey, direction: 'asc' | 'desc'): number {
    if (a === b) return 0
    if (a === null) return 1
    if (b === null) return -1

    let comparison: number
    if (typeof a === 'number') {
        if (typeof b !== 'number') return -1
        comparison = a - b
    } else {
        if (typeof b === 'number') return 1
        comparison = a.localeCompare(b, undefined, { numeric: true })
    }
    return direction === 'asc' ? comparison : -comparison
}

export function useDataTableSort<T extends object>(
    options: UseDataTableSortOptions<T>,
): UseDataTableSortReturn<T> {
    const { sortState, toggleSort, sortedData } = useDataTableSortModel(options)
    return { sortState, toggleSort, sortedData }
}

export function useDataTableSortModel<T extends object>(options: UseDataTableSortOptions<T>) {
    const sortState = ref<DataTableSortState>({ column: '', direction: null })
    const sortableColumns = computed(() => {
        const columns = new Map<string, DataTableColumn<T>>()
        if (toValue(options.sortable) === true) {
            for (const column of toValue(options.columns)) {
                if (!column.hidden && column.sortable !== false) columns.set(column.id, column)
            }
        }
        return columns
    })

    function canSortColumn(columnId: string): boolean {
        return sortableColumns.value.has(columnId)
    }

    const activeSort = computed(() => {
        const { column, direction } = sortState.value
        if (!column || !direction) return null
        const definition = sortableColumns.value.get(column)
        return definition ? { column: definition, direction } : null
    })

    function toggleSort(columnId: string) {
        if (!canSortColumn(columnId)) return

        if (sortState.value.column === columnId) {
            if (sortState.value.direction === 'asc') {
                sortState.value = { column: columnId, direction: 'desc' }
            } else if (sortState.value.direction === 'desc') {
                sortState.value = { column: '', direction: null }
            } else {
                sortState.value = { column: columnId, direction: 'asc' }
            }
        } else {
            sortState.value = { column: columnId, direction: 'asc' }
        }
    }

    function sortedData(data: T[]): T[] {
        if (!activeSort.value) return data
        const { column, direction } = activeSort.value
        const rows = data.map((row) => {
            const value = getCellValue(row, column)
            return { row, value, comparableNumber: toComparableNumber(value) }
        })

        // 整列使用统一的比较规则，纯文本列保留自然顺序。
        const parseStrings = rows.some(({ comparableNumber }) => comparableNumber !== null)
        return rows
            .map(({ row, value, comparableNumber }) => ({ row, key: getSortKey(value, comparableNumber, parseStrings) }))
            .sort((a, b) => compareSortKeys(a.key, b.key, direction))
            .map(({ row }) => row)
    }

    return { sortState: readonly(sortState), toggleSort, sortedData, canSortColumn, activeSort: readonly(activeSort) }
}
