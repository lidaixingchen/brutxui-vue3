import { ref, readonly, computed, toValue, watch, type DeepReadonly, type MaybeRefOrGetter, type Ref } from 'vue'
import type { DataTableColumn, DataTableFilterState, DataTableFilterValue } from '@/types/data-table'
import { getCellValue, isSameDataTableFilterOption } from '@/lib/data-table-utils'
import { parseFormattedDate } from '@/lib/date'

export interface UseDataTableFilterOptions<T extends object> {
    columns: MaybeRefOrGetter<DataTableColumn<T>[]>
    filterable: MaybeRefOrGetter<boolean | undefined>
}

export interface UseDataTableFilterReturn<T> {
    /** 只读视图：修改请经 setGlobalFilter / setColumnFilter / setFilterState / clearFilters */
    filterState: DeepReadonly<Ref<DataTableFilterState>>
    setGlobalFilter: (value: string) => void
    setColumnFilter: (columnId: string, value: DataTableFilterValue) => void
    setFilterState: (state: DataTableFilterState) => void
    clearFilters: () => void
    filteredData: (data: T[]) => T[]
}

// 把绝对时刻归一化为本地时区"当天 00:00"（endOfDay 时取 23:59:59.999），
// 与 parseFormattedDate('YYYY-MM-DD') 按本地时区解析的边界保持一致，
// 避免非零 UTC 偏移（尤其负偏移）环境下同一日历日被换算成不同绝对时刻导致边界日误排除
function toLocalDayBoundary(ms: number, endOfDay: boolean): number {
    const d = new Date(ms)
    return endOfDay
        ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999).getTime()
        : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime()
}

function parseDateValue(value: string | number | Date, endOfDay = false): number | null {
    // Date/时间戳单元格：归一化为本地当天起点/终点，与字符串边界统一比较
    if (value instanceof Date || typeof value === 'number') {
        const time = value instanceof Date ? value.getTime() : new Date(value).getTime()
        if (Number.isNaN(time)) return null
        return toLocalDayBoundary(time, endOfDay)
    }

    if (typeof value !== 'string') return null

    const text = value.trim()
    if (!text) return null

    const localDate = parseFormattedDate(text, 'YYYY-MM-DD')
    if (localDate) {
        if (endOfDay) {
            localDate.setHours(23, 59, 59, 999)
        }
        return localDate.getTime()
    }

    // 带时间的字符串（如 2026-01-02T12:00:00）：同样归一化为本地当天，保证同日判定一致
    const time = new Date(text).getTime()
    if (Number.isNaN(time)) return null
    return toLocalDayBoundary(time, endOfDay)
}

function isSameFilterValue(left: DataTableFilterValue, right: DataTableFilterValue): boolean {
    if (left === right || Object.is(left, right)) return true
    if (Array.isArray(left) || Array.isArray(right)) {
        return Array.isArray(left) && Array.isArray(right) && left.length === right.length
            && left.every((option, index) => isSameDataTableFilterOption(right[index], option))
    }
    if (left instanceof Date || right instanceof Date) {
        return left instanceof Date && right instanceof Date && Object.is(left.getTime(), right.getTime())
    }
    return left !== null && right !== null && typeof left === 'object' && typeof right === 'object'
        && isSameFilterValue(left.start, right.start) && isSameFilterValue(left.end, right.end)
}

type FilterDateBoundary = Extract<DataTableFilterValue, { start: unknown }>['start']

function copyFilterDate(value: FilterDateBoundary): FilterDateBoundary {
    return value instanceof Date ? new Date(value) : value
}

function copyFilterValue(value: DataTableFilterValue): DataTableFilterValue {
    if (Array.isArray(value)) return [...value]
    if (value instanceof Date) return new Date(value)
    if (value !== null && typeof value === 'object') {
        return { start: copyFilterDate(value.start), end: copyFilterDate(value.end) }
    }
    return value
}

function readOnlyFilterColumns(values: DataTableFilterState['columns']): DeepReadonly<DataTableFilterState['columns']> {
    const columns: DataTableFilterState['columns'] = {}
    for (const [columnId, value] of Object.entries(values)) {
        // Vue 的 readonly 无法阻止 Date 的 set* 方法，所以每次读取日期时返回一个独立值。
        let getValue = () => value
        if (Array.isArray(value)) {
            const selectedOptions = [...value]
            getValue = () => selectedOptions
        } else if (value instanceof Date) {
            getValue = () => new Date(value)
        } else if (value !== null && typeof value === 'object') {
            const range = {
                get start() { return copyFilterDate(value.start) },
                get end() { return copyFilterDate(value.end) },
            }
            getValue = () => range
        }
        Object.defineProperty(columns, columnId, { configurable: true, enumerable: true, get: getValue })
    }
    return readonly(columns)
}

export function useDataTableFilter<T extends object>(
    options: UseDataTableFilterOptions<T>,
): UseDataTableFilterReturn<T> {
    const filterState = ref<DataTableFilterState>({ global: '', columns: {} })
    const activeColumns = computed(() => filterState.value.columns)
    const displayColumns = computed(() => readOnlyFilterColumns(activeColumns.value))
    const snapshot = computed(() => readonly({ global: filterState.value.global, columns: displayColumns.value }))
    const visibleColumns = computed(() =>
        toValue(options.columns).filter((col) => !col.hidden),
    )
    const visibleColumnIds = computed(() => new Set(visibleColumns.value.map((column) => column.id)))
    const isFilterable = computed(() => toValue(options.filterable) === true)

    watch(visibleColumnIds, (ids) => {
        const entries = Object.entries(filterState.value.columns)
        const retained = entries.filter(([columnId]) => ids.has(columnId))
        if (retained.length !== entries.length) {
            filterState.value = { ...filterState.value, columns: Object.fromEntries(retained) }
        }
    })

    function setGlobalFilter(value: string): void {
        if (filterState.value.global === value) return
        filterState.value = { ...filterState.value, global: value }
    }

    function setColumnFilter(columnId: string, value: DataTableFilterValue): void {
        if (!visibleColumnIds.value.has(columnId)) return
        const columns = filterState.value.columns
        if (Object.prototype.hasOwnProperty.call(columns, columnId) && isSameFilterValue(columns[columnId], value)) return
        filterState.value = { ...filterState.value, columns: { ...columns, [columnId]: copyFilterValue(value) } }
    }

    function setFilterState(state: DataTableFilterState): void {
        const entries = Object.entries(state.columns ?? {}).filter(([columnId]) => visibleColumnIds.value.has(columnId))
        const global = state.global ?? ''
        const current = filterState.value
        if (current.global === global && Object.keys(current.columns).length === entries.length
            && entries.every(([id, value]) =>
                Object.prototype.hasOwnProperty.call(current.columns, id) && isSameFilterValue(current.columns[id], value),
            )) return

        filterState.value = { global, columns: Object.fromEntries(entries.map(([id, value]) => [id, copyFilterValue(value)])) }
    }

    function clearFilters(): void {
        setFilterState({ columns: {} })
    }

    /**
     * 对数据应用全局与列级过滤。
     * 内部不做结果缓存：调用方应通过 computed 包裹复用（如 DataTable.vue），
     * 避免在模板或事件处理器中直接调用造成大数据集下的重复计算。
     */
    function filteredData(data: T[]): T[] {
        if (!isFilterable.value) return data

        let result = [...data]

        // 全局搜索先 trim：纯空白不是有效搜索词，首尾空格也不应导致无法命中
        const global = filterState.value.global?.trim() ?? ''
        if (global) {
            const search = global.toLowerCase()
            result = result.filter((row) =>
                visibleColumns.value.some((col) =>
                    String(getCellValue(row, col)).toLowerCase().includes(search),
                ),
            )
        }

        Object.entries(filterState.value.columns).forEach(([columnId, filterValue]) => {
            if (filterValue === undefined || filterValue === null) return
            if (Array.isArray(filterValue) && filterValue.length === 0) return

            const col = visibleColumns.value.find((c) => c.id === columnId)
            if (!col || (filterValue === '' && col.filterType !== 'select')) return

            if (col.filterType === 'select' || col.filterType === 'multi-select') {
                let options: (string | number)[]
                if (col.filterType === 'select') {
                    if (typeof filterValue !== 'string' && typeof filterValue !== 'number') return
                    options = [filterValue]
                } else {
                    if (!Array.isArray(filterValue)) return
                    options = filterValue
                }

                result = result.filter((row) => {
                    const value = getCellValue(row, col, null)
                    const cellValues = Array.isArray(value) ? value : [value]
                    return cellValues.some((cell) =>
                        options.some((option) => isSameDataTableFilterOption(cell, option)),
                    )
                })
            } else if (col.filterType === 'date-range') {
                result = result.filter((row) => {
                    let start: number | null = null
                    let end: number | null = null

                    if (typeof filterValue === 'object' && !Array.isArray(filterValue) && !(filterValue instanceof Date)) {
                        start = filterValue.start ? parseDateValue(filterValue.start) : null
                        end = filterValue.end ? parseDateValue(filterValue.end, true) : null
                    }

                    // start/end 均为空（如用户清空两个日期输入）时空过滤条件直接放行，
                    // 避免"空的过滤条件"反而排除无日期单元格的行
                    if (start === null && end === null) return true

                    const val = getCellValue(row, col)
                    const cellDate = parseDateValue(val as string | number | Date)
                    if (cellDate === null) return false

                    if (start !== null && cellDate < start) return false
                    if (end !== null && cellDate > end) return false
                    return true
                })
            } else {
                result = result.filter((row) =>
                    String(getCellValue(row, col)).toLowerCase().includes(String(filterValue).toLowerCase()),
                )
            }
        })

        return result
    }

    return {
        filterState: snapshot,
        setGlobalFilter,
        setColumnFilter,
        setFilterState,
        clearFilters,
        filteredData,
    }
}
