import { computed, nextTick, onBeforeUnmount, onMounted, onUpdated, readonly, shallowRef, type CSSProperties, type DeepReadonly, type Ref } from 'vue'
import {
    DATA_TABLE_COLUMN_WIDTH_FALLBACK_PX, DATA_TABLE_EXPAND_COLUMN_WIDTH_PX,
    DATA_TABLE_SELECT_COLUMN_WIDTH_PX, DATA_TABLE_FIXED_COLUMN_Z_INDEX,
} from '@/lib/defaults'
import { getResizeObserverCtor } from '@/lib/env'
import type { DataTableColumn, DataTableProps } from '@/types/data-table'

const DATA_TABLE_WIDTH_MEASUREMENT_TOLERANCE_PX = 0.5

interface ColumnLayoutOptions<T extends object> {
    gridRef: Readonly<Ref<HTMLElement | null>>
    rtl: Readonly<Ref<boolean>>
    visibleColumns: Readonly<Ref<DataTableColumn<T>[]>>
    props: Pick<DataTableProps<T>, 'expandable' | 'selectable' | 'virtualScroll'>
}

interface ColumnLayout {
    widths: { left: number; right: number }
    expandStyle?: CSSProperties
    selectStyle?: CSSProperties
    styles: Map<string, CSSProperties>
    tableWidth?: number
    tracks: string
}

interface ColumnLayoutResult<T extends object> {
    columnLayout: DeepReadonly<Ref<ColumnLayout>>
    getUtilityColumnWidth: (kind: 'expand' | 'select') => number
    getNativeColumnWidthStyle: (column: DataTableColumn<T>) => string | undefined
}

function stickyColumnStyle(edge: 'left' | 'right' | 'insetInlineStart', offset: number): CSSProperties {
    return { position: 'sticky', [edge]: `${offset}px`, zIndex: DATA_TABLE_FIXED_COLUMN_Z_INDEX }
}

export function useDataTableColumnLayout<T extends object>({ gridRef, rtl, visibleColumns, props }: ColumnLayoutOptions<T>): ColumnLayoutResult<T> {
    const measuredWidths = shallowRef<Record<string, number>>({})
    let fixedWidthObserver: ResizeObserver | null = null
    const observedWidthElements = new Set<HTMLElement>()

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

    function getUtilityColumnWidth(kind: 'expand' | 'select'): number {
        return getMeasuredWidth(kind, kind === 'expand' ? DATA_TABLE_EXPAND_COLUMN_WIDTH_PX : DATA_TABLE_SELECT_COLUMN_WIDTH_PX)
    }

    function getNativeColumnWidthStyle(column: DataTableColumn<T>): string | undefined {
        const width = measuredWidths.value[`column:${column.id}`]
        if (width) return `${width}px`
        if (typeof column.width === 'number') return `${column.width}px`
        return typeof column.width === 'string' && /^\d+(?:\.\d+)?px$/.test(column.width) ? column.width : undefined
    }

    const layout = computed<ColumnLayout>(() => {
        const columns = visibleColumns.value
        const start = rtl.value ? 'right' : 'left'
        const widths = { left: 0, right: 0 }
        const expand = props.expandable ? getUtilityColumnWidth('expand') : 0
        const select = props.selectable ? getUtilityColumnWidth('select') : 0
        const controls = expand + select
        const styles = new Map<string, CSSProperties>()
        const observedWidth = measuredWidths.value[props.virtualScroll?.enabled ? 'virtual-table' : 'table']
        const tableWidth = observedWidth ?? columns.reduce((sum, column) => sum + getColumnWidth(column), controls)
        const viewport = measuredWidths.value.viewport
        // 固定区域外至少保留一个操作列的宽度。先释放业务列，再按需释放行首控件。
        const reserve = Math.max(expand, select, DATA_TABLE_SELECT_COLUMN_WIDTH_PX)
        const room = viewport === undefined ? Infinity : viewport - reserve
        const pinControls = controls <= room
        const fixedWidth = columns.reduce((sum, column) => column.fixed ? sum + getColumnWidth(column) : sum, controls)
        if (pinControls) widths[start] = controls
        if (fixedWidth <= room) {
            for (const side of ['left', 'right'] as const) {
                const pinned = columns.filter(column => column.fixed === side)
                if (side !== start) pinned.reverse()
                for (const column of pinned) {
                    styles.set(column.id, stickyColumnStyle(side, widths[side]))
                    widths[side] += getColumnWidth(column)
                }
            }
        }

        // 操作列由控件与 rem 内边距共同决定，虚拟行和表头按同一组轨道对齐。
        const tracks = [
            ...(props.expandable ? ['max-content'] : []),
            ...(props.selectable ? ['max-content'] : []),
            ...columns.map(column => typeof column.width === 'number' ? `${column.width}px` : '1fr'),
        ].join(' ')
        return {
            widths, styles, tracks, tableWidth: tableWidth || undefined,
            expandStyle: pinControls ? stickyColumnStyle('insetInlineStart', 0) : undefined,
            selectStyle: pinControls ? stickyColumnStyle('insetInlineStart', expand) : undefined,
        }
    })

    function handleFixedWidthResize(entries: ResizeObserverEntry[]): void {
        const nextWidths = { ...measuredWidths.value }
        let changed = false

        for (const entry of entries) {
            const target = entry.target as HTMLElement
            const key = target.dataset.tableWidthKey
            if (!key) continue
            const borderBox = Array.isArray(entry.borderBoxSize) ? entry.borderBoxSize[0] : entry.borderBoxSize
            const width = key === 'viewport'
                ? target.clientWidth
                : target.getBoundingClientRect().width || borderBox?.inlineSize || entry.contentRect.width
            if (width <= 0 || Math.abs((nextWidths[key] ?? 0) - width) < DATA_TABLE_WIDTH_MEASUREMENT_TOLERANCE_PX) continue
            nextWidths[key] = width
            changed = true
        }

        if (changed) measuredWidths.value = nextWidths
    }

    function syncFixedWidthObservers(): void {
        const ResizeObserverCtor = getResizeObserverCtor()
        const grid = gridRef.value
        if (!ResizeObserverCtor || !grid) return
        if (!fixedWidthObserver) fixedWidthObserver = new ResizeObserverCtor(handleFixedWidthResize)

        const elements = Array.from(grid.querySelectorAll<HTMLElement>('[data-table-width-key]'))
            .filter(element => element.closest('[role="grid"]') === grid)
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

    onMounted(() => nextTick(syncFixedWidthObservers))
    onUpdated(syncFixedWidthObservers)
    onBeforeUnmount(() => {
        fixedWidthObserver?.disconnect()
        observedWidthElements.clear()
    })

    return { columnLayout: readonly(layout), getUtilityColumnWidth, getNativeColumnWidthStyle }
}
