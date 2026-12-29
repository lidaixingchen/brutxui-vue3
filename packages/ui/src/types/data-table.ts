import type { VNode } from 'vue'
import type { ElementLabelAttributes } from '@/lib/field-attributes'

/**
 * header 回调的上下文类型（不含 T，打破递归逆变）
 */
export interface DataTableColumnHeaderContext {
    /** 当前列的 ID */
    id: string
    /** 当前列是否可排序 */
    sortable?: boolean
    /** 当前列的排序方向（null 表示未排序） */
    direction?: 'asc' | 'desc' | null
    /** 当前列的 accessorKey（如果有） */
    accessorKey?: string
    /** 当前列的对齐方式 */
    align?: 'left' | 'center' | 'right'
}

export interface DataTableVirtualScroll {
    enabled?: boolean
    rowHeight?: number | 'auto'
}

export interface DataTableColumn<T extends object = Record<string, unknown>> {
    id: string
    /** 函数签名已更新：回调参数从 DataTableColumn<T> 改为 DataTableColumnHeaderContext */
    header: string | ((ctx: DataTableColumnHeaderContext) => string)
    accessorKey?: keyof T & string
    accessorFn?: (row: T) => unknown
    cell?: (props: { row: T; value: unknown }) => VNode | string
    sortable?: boolean
    hidden?: boolean
    width?: number | 'auto'
    minWidth?: number
    maxWidth?: number
    align?: 'left' | 'center' | 'right'
    /** 固定列方向 */
    fixed?: 'left' | 'right'
    /** 列类型 */
    type?: 'default' | 'expand'
    /** 过滤器类型 */
    filterType?: 'text' | 'select' | 'multi-select' | 'date-range'
    /** 过滤可选项 */
    filterOptions?: Array<{ label: string; value: string | number }>
}

export interface DataTableSpanMethodParams<T extends object = Record<string, unknown>> {
    row: T
    column: DataTableColumn<T>
    rowIndex: number
    columnIndex: number
}

export interface DataTableProps<T extends object> extends /* @vue-ignore */ ElementLabelAttributes {
    data: T[]
    columns: DataTableColumn<T>[]
    sortable?: boolean
    filterable?: boolean
    filterPlaceholder?: string
    selectable?: boolean
    paginated?: boolean
    /** 受控的每页条数 */
    pageSize?: number
    /** 内部分页的初始每页条数 */
    defaultPageSize?: number
    pageSizeOptions?: number[]
    loading?: boolean
    emptyMessage?: string
    rowKey: keyof T | ((row: T) => string | number)
    /** 行操作使用的业务名称，省略时使用行标识 */
    rowLabel?: (row: T) => string | undefined
    rowClickable?: boolean
    title?: string
    description?: string
    section?: boolean
    framed?: boolean
    virtualScroll?: DataTableVirtualScroll
    size?: 'sm' | 'default' | 'lg'
    dense?: boolean
    striped?: boolean
    stickyHeader?: boolean
    /** 是否启用展开行 */
    expandable?: boolean
    /**
     * 控制展开的行。元素须与 rowKey 解析结果一致：
     * 标量字段直接取值，非标量字段（对象等）经 JSON.stringify 兜底序列化为 `json:` 前缀字符串
     */
    expandRowKeys?: Set<string | number>
    /** 合并单元格方法 */
    spanMethod?: (params: DataTableSpanMethodParams<T>) => [number, number] | void
    class?: string
}

export interface DataTableSortState {
    column: string
    direction: 'asc' | 'desc' | null
}

export type DataTableFilterValue =
    | string
    | number
    | Array<string | number>
    | Date
    | { start: string | Date | null; end: string | Date | null }
    | null
    | undefined

export interface DataTableFilterState {
    global?: string
    columns: Record<string, DataTableFilterValue>
}

export interface DataTablePaginationState {
    page: number
    pageSize: number
    total: number
}
