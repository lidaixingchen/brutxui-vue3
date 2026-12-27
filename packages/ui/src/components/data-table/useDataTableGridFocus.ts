import { nextTick, watch, type ComputedRef, type Ref } from 'vue'
import { getComputedStyle } from '@/lib/env'

export const HEADER_ROW_INDEX = 1
export const FIRST_BODY_ROW_INDEX = HEADER_ROW_INDEX + 1

interface GridFocusOptions {
    gridRef: Readonly<Ref<HTMLElement | null>>
    visibleColumnCount: ComputedRef<number>
    fixedColumnWidths: ComputedRef<{ left: number; right: number }>
    syncStickyHeaderScroll: (source: HTMLElement) => void
    virtualRows: ComputedRef<{ count: number; indexes?: number[] } | undefined>
    virtualScrollRef: Readonly<Ref<{ scrollToIndex: (index: number) => void } | null>>
}

interface PendingGridFocus {
    grid: HTMLElement
    source: HTMLElement
    row: number
    column: number
}

const GRID_ROW = '[role="row"]'
const GRID_CELL = '[role="columnheader"], [role="gridcell"]'
const GRID_ROOT = '[role="grid"]'
const GRID_KEYBOARD_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'])

function getGridCells(row: HTMLElement) {
    return Array.from(row.children).filter((cell): cell is HTMLElement =>
        cell instanceof HTMLElement && cell.matches(GRID_CELL),
    )
}

function isOwnGridRow(row: HTMLElement, grid: HTMLElement) {
    return row.closest(GRID_ROOT) === grid
        && row.parentElement?.closest(GRID_CELL)?.closest(GRID_ROOT) !== grid
}

function gridColumnSpan(cell: HTMLElement) {
    return cell instanceof HTMLTableCellElement ? cell.colSpan : Number(cell.getAttribute('aria-colspan')) || 1
}

function getGridCellAt(row: HTMLElement, column: number) {
    // 被合并的位置仍有隐藏占位。先在本行查找，再向上追溯覆盖此列的跨行单元格。
    let candidate: Element | null = row
    let distance = 0
    while (candidate instanceof HTMLElement) {
        const match = getGridCells(candidate).find((cell, index) =>
            cell.style.display !== 'none' && index <= column && column < index + gridColumnSpan(cell)
            && (!distance || (cell instanceof HTMLTableCellElement && cell.rowSpan > distance)),
        )
        if (match || !(row instanceof HTMLTableRowElement)) return match
        candidate = candidate.previousElementSibling
        distance++
    }
    return undefined
}

export function useDataTableGridFocus({ gridRef, visibleColumnCount, fixedColumnWidths, virtualRows, virtualScrollRef, syncStickyHeaderScroll }: GridFocusOptions) {
    let pendingGridFocus: PendingGridFocus | undefined

    let gridPosition: { cell: HTMLElement; row: HTMLElement; column: number } | undefined

    function focusGridCell(cell: HTMLElement, row: HTMLElement, column: number) {
        cell.focus({ preventScroll: true })
        gridPosition = { cell, row, column }
        cell.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
        revealGridCell(cell)
    }

    function revealGridCell(cell: HTMLElement, target = cell, includeHeader = false) {
        if (cell.style.position === 'sticky' || gridColumnSpan(cell) === visibleColumnCount.value) return
        const scroller = cell.closest<HTMLElement>('[data-table-sticky-scroll], [data-table-horizontal-scroll]')
        if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return
        const start = scroller.getBoundingClientRect().left + scroller.clientLeft
        const left = start + fixedColumnWidths.value.left
        const right = start + scroller.clientWidth - fixedColumnWidths.value.right
        const header = includeHeader && cell !== target && cell.getAttribute('role') === 'columnheader'
        const bounds = (header ? cell : target).getBoundingClientRect()
        if (bounds.width > right - left) {
            // 宽列按文字起始侧对齐。筛选控件所在的列还需让按钮两端都在可见范围内。
            const align = getComputedStyle(cell)?.direction === 'rtl' ? bounds.right - right : bounds.left - left
            if (header) {
                const button = target.getBoundingClientRect()
                scroller.scrollLeft += Math.min(button.left - left, Math.max(align, button.right - right))
            } else {
                scroller.scrollLeft += align
            }
        } else if (bounds.left < left) {
            scroller.scrollLeft += bounds.left - left
        } else if (bounds.right > right) {
            scroller.scrollLeft += bounds.right - right
        }
        syncStickyHeaderScroll(scroller)
    }

    function revealFocusedGridControl() {
        const grid = gridRef.value
        const target = grid?.ownerDocument.activeElement
        if (!(target instanceof HTMLElement) || target.closest(GRID_ROOT) !== grid) return
        const cell = target.closest<HTMLElement>(GRID_CELL)
        const keyboard = target.matches(':focus-visible')
        if (cell && (cell !== target || keyboard)) revealGridCell(cell, target, keyboard)
    }

    // 指针按下时移动表头会让按钮离开点击位置，等点击成立后再把列名一起滚入视口。
    function revealActivatedHeader(event: MouseEvent) {
        const trigger = event.target instanceof Element ? event.target.closest('button') : null
        if (!trigger || trigger.closest(GRID_ROOT) !== gridRef.value) return
        const cell = trigger.closest<HTMLElement>('[role="columnheader"]')
        if (cell) revealGridCell(cell, trigger, true)
    }

    // 列宽或固定范围改变时，浏览器会保留原来的滚动位置。
    watch(fixedColumnWidths, revealFocusedGridControl, { flush: 'post' })

    function clearGridPosition() {
        gridPosition = undefined
    }

    function resetGridFocus() {
        pendingGridFocus = undefined
        clearGridPosition()
    }

    function focusMountedGridRow(element: unknown, index: number) {
        const request = pendingGridFocus
        if (request?.row !== index || !(element instanceof HTMLElement)) return
        void nextTick(() => {
            // 实测行高可能在同一轮更新中先卸载预估位置的行，再挂载目标行。
            if (pendingGridFocus !== request || !element.isConnected) return
            pendingGridFocus = undefined

            const active = request.grid.ownerDocument.activeElement
            // 滚动会卸载原焦点行。焦点已被用户移到其他控件时结束本次移动。
            if (active !== request.source && (request.source.isConnected || active !== request.grid.ownerDocument.body)) return
            const cell = getGridCellAt(element, request.column)
            if (cell) focusGridCell(cell, element, request.column)
        })
    }

    function scrollToGridRow(request: PendingGridFocus) {
        if (!virtualScrollRef.value) return
        const indexes = virtualRows.value?.indexes
        const followingItem = indexes?.findIndex(index => index > request.row) ?? -1
        const itemIndex = indexes
            ? (followingItem < 0 ? indexes.length : followingItem) - 1
            : request.row - FIRST_BODY_ROW_INDEX
        pendingGridFocus = request
        virtualScrollRef.value.scrollToIndex(itemIndex)
    }

    function moveGridFocus(event: KeyboardEvent) {
        const grid = event.currentTarget
        const source = event.target
        if (!(grid instanceof HTMLElement) || !(source instanceof HTMLElement) || event.defaultPrevented
            || event.isComposing || event.altKey || event.shiftKey || !GRID_KEYBOARD_KEYS.has(event.key)) return

        const row = source.closest<HTMLElement>(GRID_ROW)
        if (!row || !isOwnGridRow(row, grid)
            || (source !== row && (source.parentElement !== row || !source.matches(GRID_CELL)))) return
        const edgeKey = event.key === 'Home' || event.key === 'End'
        const wholeGrid = event.ctrlKey || event.metaKey
        if (wholeGrid && !edgeKey) return

        event.preventDefault()
        const pending = pendingGridFocus?.source === source ? pendingGridFocus : undefined
        const position = gridPosition?.cell === source ? gridPosition : undefined
        const column = getGridCells(row).indexOf(source)
        const lastColumn = visibleColumnCount.value - 1
        const horizontalRow = position?.row ?? row
        const edgeColumn = event.key === 'Home' ? 0 : lastColumn
        // 虚拟行挂载前焦点仍在原单元格，连续按键应在目标行上接续。
        if (pending && edgeKey && !wholeGrid) {
            pending.column = edgeColumn
            return
        }
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            const rtl = getComputedStyle(row)?.direction === 'rtl'
            const forward = (event.key === 'ArrowRight') !== rtl
            if (pending) {
                pending.column = Math.max(0, Math.min(lastColumn, pending.column + (forward ? 1 : -1)))
                return
            }
            const target = forward ? column + gridColumnSpan(source) : column - 1
            if (target < 0 || target > lastColumn) return
            const next = getGridCellAt(horizontalRow, target)
            if (next) focusGridCell(next, horizontalRow, forward ? target : column - gridColumnSpan(next))
            return
        }

        if (edgeKey && !wholeGrid) {
            const cell = getGridCellAt(horizontalRow, edgeColumn)
            if (cell) focusGridCell(cell, horizontalRow, edgeColumn)
            return
        }

        const rows = Array.from(grid.querySelectorAll<HTMLElement>(GRID_ROW)).filter(
            candidate => isOwnGridRow(candidate, grid) && !candidate.closest('[inert]'),
        )
        const virtual = virtualRows.value
        const rowCount = virtual?.count ?? rows.length
        const currentIndex = pending?.row ?? (virtual ? Number(row.getAttribute('aria-rowindex')) : rows.indexOf(row) + 1)
        const rowSpan = source instanceof HTMLTableCellElement ? source.rowSpan : 1
        const forward = event.key === 'ArrowDown' || event.key === 'End'
        const step = forward ? 1 : -1
        const targetColumn = edgeKey ? edgeColumn : pending?.column ?? position?.column ?? Math.max(0, column)
        const start = edgeKey ? (forward ? rowCount : HEADER_ROW_INDEX) : currentIndex + (forward ? rowSpan : step)
        const stride = edgeKey ? -step : step
        for (let index = start; index >= HEADER_ROW_INDEX && index <= rowCount; index += stride) {
            const targetRow = virtual
                ? rows.find(candidate => Number(candidate.getAttribute('aria-rowindex')) === index)
                : rows[index - 1]
            if (virtual && !targetRow) {
                scrollToGridRow({ grid, source, row: index, column: targetColumn })
                return
            }
            const cell = targetRow && getGridCellAt(targetRow, targetColumn)
            if (targetRow && cell) {
                pendingGridFocus = undefined
                if (virtual && edgeKey && !forward) virtualScrollRef.value?.scrollToIndex(0)
                focusGridCell(cell, targetRow, targetColumn)
                return
            }
        }
    }

    return { moveGridFocus, focusMountedGridRow, revealFocusedGridControl, revealActivatedHeader, resetGridFocus, clearGridPosition }
}
