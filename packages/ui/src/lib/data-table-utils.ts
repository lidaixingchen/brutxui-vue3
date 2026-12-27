import { isDev } from '@/lib/env'
import type { DeepReadonly } from 'vue'
import type { DataTableColumn, DataTableFilterValue } from '@/types/data-table'

/** 单选列可把空字符串作为有效选项，日期区间只需提供一个边界。 */
export function hasDataTableFilterValue(
    value: DeepReadonly<DataTableFilterValue>,
    filterType: DataTableColumn['filterType'],
): boolean {
    if (value === null || value === undefined) return false
    if (value === '') return filterType === 'select'
    if (Array.isArray(value)) return value.length > 0
    if (typeof value === 'object' && 'start' in value) return Boolean(value.start || value.end)
    return true
}

export function isSameDataTableFilterOption(value: unknown, option: string | number): boolean {
    return value === option || Object.is(value, option)
}

/** DEV 下已告警过的列，避免每单元格重复刷屏 */
const warnedColumns = new WeakSet<object>()

function warnColumnMisconfiguration(column: object): void {
    if (warnedColumns.has(column)) return
    warnedColumns.add(column)
    console.warn(
        '[BrutxUI] getCellValue: 列缺少取值配置（accessorFn/accessorKey 缺失或键取值缺失），请检查列配置。',
        column,
    )
}

export function getCellValue<T extends object>(row: T, column: DataTableColumn<T>, missingValue: '' | null = ''): unknown {
    if (row === null || row === undefined || column === null || column === undefined) return missingValue
    if (column.accessorFn) return column.accessorFn(row)
    if (column.accessorKey) {
        const value = row[column.accessorKey]
        // 选项匹配用 null 表示缺失值，避免与实际的空字符串选项相等。
        if (value === undefined) {
            if (isDev()) warnColumnMisconfiguration(column)
            return missingValue
        }
        return value
    }
    // 仅配置 cell 渲染函数的列是合法用法（值由 cell 自行渲染），不告警；
    // 完全缺失取值配置的列才提示，便于早期发现配置错误
    if (column.cell === undefined && isDev()) {
        warnColumnMisconfiguration(column)
    }
    return missingValue
}
