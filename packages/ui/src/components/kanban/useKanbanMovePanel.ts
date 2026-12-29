import { nextTick, shallowRef, useId, watch, type Ref } from 'vue'
import { revealHorizontalItem } from '@/lib/horizontal-visibility'
import type { KanbanColumn } from './types'

export const KANBAN_COLUMN_SLOT = 'kanban-column'
export const KANBAN_MOVES_SLOT = 'kanban-moves'

interface MovePanel {
    columnId: string
    cardId?: string
    trigger: HTMLElement
}

export function useKanbanMovePanel(boardRef: Ref<HTMLElement | null>, columns: Readonly<Ref<KanbanColumn[]>>) {
    const movePanelId = useId()
    const panel = shallowRef<MovePanel | null>(null)

    function canMoveCard(column: KanbanColumn) {
        return columns.value.length > 1 || column.cards.length > 1
    }

    function panelIsOpen(columnId: string, cardId?: string) {
        return panel.value?.columnId === columnId && panel.value.cardId === cardId
    }

    function toggleMovePanel(event: Event, columnId: string, cardId?: string) {
        const trigger = event.currentTarget
        if (!(trigger instanceof HTMLElement)) return
        panel.value = panelIsOpen(columnId, cardId) ? null : { columnId, cardId, trigger }
    }

    function takeMovePanel() {
        const current = panel.value
        panel.value = null
        return current
    }

    function revealColumn(target: HTMLElement) {
        const board = boardRef.value
        const column = target.closest<HTMLElement>(`[data-slot="${KANBAN_COLUMN_SLOT}"]`)
        if (board && column?.parentElement === board) revealHorizontalItem(board, column)
    }

    function revealFocusedColumn(event: FocusEvent) {
        const target = event.target
        if (!(target instanceof HTMLElement)) return
        if (target.matches(':focus-visible') || target.closest(`[data-slot="${KANBAN_MOVES_SLOT}"]`)) revealColumn(target)
    }

    function restoreBoardFocus(columnId: string, cardId?: string, trigger?: HTMLElement) {
        const board = boardRef.value
        if (!board) return
        let target = trigger && board.contains(trigger) ? trigger : undefined
        if (!target && cardId !== undefined) {
            target = Array.from(board.querySelectorAll<HTMLElement>('[data-card-id]'))
                .find(element => element.dataset.cardId === cardId)
        }
        if (!target) {
            const headers = Array.from(board.querySelectorAll<HTMLElement>('[data-column-id]'))
            target = headers.find(element => element.dataset.columnId === columnId) ?? headers[0]
        }
        if (!target) return
        if (target !== board.ownerDocument.activeElement) target.focus()
        revealColumn(target)
    }

    function dismissMovePanel() {
        const current = takeMovePanel()
        if (!current) return false
        void nextTick(() => {
            const active = current.trigger.ownerDocument.activeElement
            // 父级可能已把焦点交给对话框或别的操作入口。
            if (active && active !== current.trigger.ownerDocument.body && active !== current.trigger) return
            restoreBoardFocus(current.columnId, current.cardId, current.trigger)
        })
        return true
    }

    function insidePanel(current: MovePanel, target: EventTarget | null) {
        return target instanceof Node && (current.trigger.contains(target)
            || current.trigger.ownerDocument.getElementById(movePanelId)?.contains(target))
    }

    watch(panel, (current, _, onCleanup) => {
        if (!current) return
        const doc = current.trigger.ownerDocument
        // 点击时再收起，避免按下与松开之间下方的卡片因布局变化移出指针。
        const closeOutside = (event: MouseEvent) => {
            if (current === panel.value && !insidePanel(current, event.target)) takeMovePanel()
        }
        const closeOnFocus = (event: FocusEvent) => {
            const target = event.target
            if (current === panel.value && target instanceof HTMLElement
                && target.matches(':focus-visible') && !insidePanel(current, target)) takeMovePanel()
        }
        doc.addEventListener('click', closeOutside, true)
        doc.addEventListener('focusin', closeOnFocus, true)
        onCleanup(() => {
            doc.removeEventListener('click', closeOutside, true)
            doc.removeEventListener('focusin', closeOnFocus, true)
        })
    })

    watch(() => {
        const current = panel.value
        if (!current) return true
        const column = columns.value.find(item => item.id === current.columnId)
        if (!column) return false
        if (current.cardId === undefined) return columns.value.length > 1
        return canMoveCard(column) && column.cards.some(card => card.id === current.cardId)
    }, valid => {
        if (!valid) dismissMovePanel()
    })

    return {
        movePanelId, canMoveCard, panelIsOpen, toggleMovePanel, takeMovePanel,
        dismissMovePanel, restoreBoardFocus, revealFocusedColumn,
    }
}
