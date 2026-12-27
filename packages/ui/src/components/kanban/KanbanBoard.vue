<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import { Plus } from '@lucide/vue'
import { getComputedStyle, getDocument } from '@/lib/env'
import { revealHorizontalItem } from '@/lib/horizontal-visibility'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { useActionHandler } from '@/lib/action-handler'
import { useKanban } from '@/composables/useKanban'
import { moveCard, moveCardInColumn, moveCardToAdjacentColumn } from '@/lib/kanban-operations'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { kanbanColumnVariants, kanbanCardVariants, kanbanColumnHeaderVariants } from './kanban-variants'
import Button from '../button/Button.vue'
import type { KanbanCard, KanbanCardMoveChange, KanbanColumn, KanbanMoveResult } from './types'

export type { KanbanCard, KanbanColumn }

defineOptions({ inheritAttrs: false })

interface KanbanBoardProps {
    modelValue: KanbanColumn[]
    class?: string
}

const props = defineProps<KanbanBoardProps>()

const emit = defineEmits<{
    'update:modelValue': [columns: KanbanColumn[]]
    'card-move': [cardId: string, fromColumn: string, toColumn: string]
    'card-click': [card: KanbanCard, columnId: string]
    'column-move': [columnId: string, fromIndex: number, toIndex: number]
    'add-card': [columnId: string]
}>()

const { t } = useLocale()

const kanban = useKanban({
    columns: () => props.modelValue,
    onColumnsChange(nextColumns, change) {
        emit('update:modelValue', nextColumns)
        if (change.kind === 'card-move') {
            emit('card-move', change.cardId, change.fromColumn, change.toColumn)
        } else if (change.kind === 'column-move') {
            emit('column-move', change.columnId, change.fromIndex, change.toIndex)
        }
    },
})

const boardRef = ref<HTMLElement | null>(null)
const columns = computed(() => props.modelValue)
const dragOverColumnHeader = ref<string | null>(null)
const ariaLiveMessage = ref('')

interface KeyboardDrag {
    cardId: string
    sourceColumnId: string
    destination?: KanbanCardMoveChange
}

const keyboardDrag = ref<KeyboardDrag | null>(null)
const displayedColumns = computed(() => {
    const destination = keyboardDrag.value?.destination
    if (!destination) return columns.value
    const preview = moveCard(columns.value, destination.cardId, destination.toColumn, destination.toIndex)
    return preview.status === 'moved' ? preview.nextColumns : columns.value
})

function onDragStart(e: DragEvent, cardId: string, fromColumn: string) {
    if (kanban.draggingColumn.value) return
    kanban.startCardDrag(cardId, fromColumn)
    if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', cardId)
    }
}

function onDragEnd() {
    kanban.endCardDrag()
}

function onDragOver(e: DragEvent, columnId: string) {
    if (kanban.draggingColumn.value) return
    e.preventDefault()
    kanban.setDragOverColumn(columnId)
}

function onDragLeave(e: DragEvent, columnId: string) {
    const el = e.currentTarget
    if (!(el instanceof HTMLElement)) return
    const related = e.relatedTarget
    if (related instanceof Node && el.contains(related)) return
    if (kanban.dragOverColumn.value === columnId) {
        kanban.setDragOverColumn(null)
    }
}

function onCardClick(card: KanbanCard, columnId: string) {
    if (kanban.isDragging.value) return
    if (keyboardDrag.value?.cardId === card.id) columnId = keyboardDrag.value.sourceColumnId
    emit('card-click', card, columnId)
}

function getCardPosition(cardId: string, boardColumns = columns.value) {
    for (const column of boardColumns) {
        const index = column.cards.findIndex(card => card.id === cardId)
        if (index !== -1) {
            return { columnId: column.id, title: column.title, index, cardIds: column.cards.map(card => card.id) }
        }
    }
    return null
}

type CardPosition = NonNullable<ReturnType<typeof getCardPosition>>

function hasChangedOrder(start: CardPosition, current: CardPosition) {
    if (start.index === current.index) return false
    // 卡片的进出也会改变下标。只有与仍在同列的卡片交换先后顺序才算同列换位。
    const currentCards = new Set(current.cardIds)
    const startEarlierCards = new Set(start.cardIds.slice(0, start.index))
    const currentEarlierCards = new Set(current.cardIds.slice(0, current.index))
    return start.cardIds.some(cardId => currentCards.has(cardId)
        && startEarlierCards.has(cardId) !== currentEarlierCards.has(cardId))
}

interface KeyboardMove {
    cardId: string
    start: CardPosition
    request?: KanbanCardMoveChange
    announce: boolean
}

let pendingKeyboardMoves: KeyboardMove[] = []
let keyboardFeedbackScheduled = false
let latestKeyboardAttemptId: string | null = null

function focusCard(cardId: string, fallbackColumnId?: string) {
    const board = boardRef.value
    if (!board) return
    const card = Array.from(board.querySelectorAll<HTMLElement>('[data-card-id]'))
        .find(element => element.dataset.cardId === cardId)
    const target = card ?? Array.from(board.querySelectorAll<HTMLElement>('[data-column-id]'))
        .find(element => element.dataset.columnId === fallbackColumnId)
    if (target && target !== getDocument()?.activeElement) target.focus()
}

function announceMove(message: string) {
    ariaLiveMessage.value = ariaLiveMessage.value === message ? `${message}\u200B` : message
}

function settleKeyboardMoves(moves: KeyboardMove[], latestAttemptId: string | null) {
    const board = boardRef.value
    const latest = moves.at(-1)
    if (!board || !latest) return

    const positions = new Map<string, CardPosition | null>()
    // 同一张卡片的较早请求可能与实际位置吻合，随后提交的提案可能被父级拒绝。
    const committedMoves = new Map<string, { move: KeyboardMove; matchesRequest: boolean; message: string }>()
    for (const move of moves) {
        const { cardId, start, request } = move
        if (!positions.has(cardId)) positions.set(cardId, getCardPosition(cardId))
        const current = positions.get(cardId)
        if (!current) continue

        const changedColumn = current.columnId !== start.columnId
        if (!changedColumn && !hasChangedOrder(start, current)) continue
        const matchesRequest = current.columnId === request?.toColumn
            && (request.fromColumn !== request.toColumn || current.index === request.toIndex)
        if (!matchesRequest && committedMoves.get(cardId)?.matchesRequest) continue

        const message = changedColumn
            ? t('kanban.cardMovedToColumn', { column: current.title })
            : t('kanban.cardMoved')
        committedMoves.set(cardId, { move, matchesRequest, message })
    }

    for (const move of moves.reverse()) {
        const committed = committedMoves.get(move.cardId)
        if (committed?.move !== move || !move.announce) continue
        announceMove(committed.message)
        break
    }

    // 越界请求仍可能来自当前聚焦的卡片。维持该卡片焦点，其余情况由最新有效请求恢复焦点。
    const activeElement = getDocument()?.activeElement
    if (latestAttemptId !== latest.cardId && activeElement instanceof HTMLElement
        && board.contains(activeElement) && activeElement.dataset.cardId === latestAttemptId) return

    focusCard(latest.cardId, latest.start.columnId)
}

async function commitCardMove(cardId: string, operation: () => KanbanMoveResult) {
    latestKeyboardAttemptId = cardId
    const start = getCardPosition(cardId)
    const move: KeyboardMove | null = start && { cardId, start, announce: true }
    if (move) pendingKeyboardMoves.push(move)

    const result = operation()

    if (!move) return
    if (result.status !== 'moved' || result.change.kind !== 'card-move') {
        pendingKeyboardMoves.splice(pendingKeyboardMoves.indexOf(move), 1)
        return
    }

    move.request = result.change
    if (keyboardFeedbackScheduled) return
    keyboardFeedbackScheduled = true
    await nextTick()
    const moves = pendingKeyboardMoves
    const latestAttemptId = latestKeyboardAttemptId
    pendingKeyboardMoves = []
    latestKeyboardAttemptId = null
    keyboardFeedbackScheduled = false
    settleKeyboardMoves(moves, latestAttemptId)
}

function silencePendingMoves() {
    for (const move of pendingKeyboardMoves) move.announce = false
}

function previewKeyboardMove(mode: 'in-column' | 'adjacent', direction: -1 | 1) {
    const current = keyboardDrag.value
    if (!current) return
    const { cardId } = current
    const boardColumns = displayedColumns.value
    const position = getCardPosition(cardId, boardColumns)
    if (!position) return

    const result = mode === 'in-column'
        ? moveCardInColumn(boardColumns, cardId, position.columnId, direction)
        : moveCardToAdjacentColumn(boardColumns, cardId, position.columnId, direction)
    if (result.status !== 'moved' || result.change.kind !== 'card-move') return

    current.destination = result.change
    const target = getCardPosition(cardId, result.nextColumns)
    if (target) {
        announceMove(target.columnId === position.columnId
            ? t('kanban.cardMoved')
            : t('kanban.cardMovedToColumn', { column: target.title }))
    }
    void nextTick(() => {
        if (keyboardDrag.value === current) focusCard(cardId)
    })
}

function finishKeyboardDrag(commit: boolean, restoreFocus = true) {
    const current = keyboardDrag.value
    if (!current) return
    const { cardId, sourceColumnId, destination } = current
    keyboardDrag.value = null
    ariaLiveMessage.value = t('kanban.cardReleased')

    if (commit && destination) {
        void commitCardMove(cardId, () => kanban.moveCard(cardId, destination.toColumn, destination.toIndex))
    }
    if (restoreFocus) {
        void nextTick(() => {
            if (!keyboardDrag.value) focusCard(cardId, sourceColumnId)
        })
    }
}

watch(() => {
    const current = keyboardDrag.value
    if (!current) return true
    return getCardPosition(current.cardId)?.columnId === current.sourceColumnId
        && (!current.destination || columns.value.some(column => column.id === current.destination?.toColumn))
}, (valid) => {
    if (valid) return
    const activeElement = getDocument()?.activeElement
    finishKeyboardDrag(false, activeElement instanceof HTMLElement
        && activeElement.dataset.cardId === keyboardDrag.value?.cardId)
})

function cancelKeyboardDrag(event: KeyboardEvent) {
    if (!keyboardDrag.value) return
    event.preventDefault()
    event.stopPropagation()
    finishKeyboardDrag(false)
}

function revealFocusedColumn(event: FocusEvent) {
    const board = boardRef.value
    const target = event.target
    if (!board || !(target instanceof HTMLElement) || !target.matches(':focus-visible')) return
    const column = target.closest<HTMLElement>('[data-slot="kanban-column"]')
    if (column?.parentElement === board) revealHorizontalItem(board, column)
}

function onBoardFocusOut(event: FocusEvent) {
    const current = keyboardDrag.value
    const from = event.target
    if (!current || !(from instanceof HTMLElement) || from.dataset.cardId !== current.cardId) return

    const { relatedTarget } = event
    if (relatedTarget instanceof HTMLElement) {
        finishKeyboardDrag(false, false)
        // 撤销同列预览可能移动新焦点对应的 DOM 节点。
        if (boardRef.value?.contains(relatedTarget)) {
            void nextTick(() => {
                if (relatedTarget.isConnected && relatedTarget.ownerDocument.activeElement === relatedTarget.ownerDocument.body) {
                    relatedTarget.focus({ preventScroll: true })
                }
            })
        }
        return
    }

    // 跨列渲染会短暂丢失焦点，等预览中的卡片重新接收焦点。
    void nextTick(() => {
        if (keyboardDrag.value !== current) return
        const active = from.ownerDocument.activeElement
        if (active instanceof HTMLElement && boardRef.value?.contains(active) && active.dataset.cardId === current.cardId) return
        finishKeyboardDrag(false, false)
    })
}

function onCardKeydown(e: KeyboardEvent, card: KanbanCard, columnId: string) {
    if (e.key === ' ') {
        e.preventDefault()
        silencePendingMoves()
        if (e.repeat) return
        if (keyboardDrag.value?.cardId === card.id) {
            finishKeyboardDrag(true)
        } else {
            keyboardDrag.value = { cardId: card.id, sourceColumnId: columnId }
            ariaLiveMessage.value = t('kanban.cardGrabbed')
        }
        return
    }
    if (e.key === 'Enter') {
        e.preventDefault()
        onCardClick(card, columnId)
        return
    }

    if (keyboardDrag.value?.cardId !== card.id) return
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        previewKeyboardMove('in-column', e.key === 'ArrowUp' ? -1 : 1)
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const rtl = boardRef.value ? getComputedStyle(boardRef.value)?.direction === 'rtl' : false
        previewKeyboardMove('adjacent', (e.key === 'ArrowRight') !== rtl ? 1 : -1)
    }
}

function onDrop(e: DragEvent, toColumnId: string) {
    kanban.onDrop(e, toColumnId)
}

function onColumnDragStart(e: DragEvent, columnId: string) {
    if (kanban.draggingCard.value) {
        e.preventDefault()
        return
    }
    kanban.startColumnDrag(columnId)
    if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move'
        e.dataTransfer.setData('text/plain', columnId)
    }
}

function onColumnDragEnd() {
    kanban.endColumnDrag()
    dragOverColumnHeader.value = null
}

function onColumnDragOver(e: DragEvent, columnId: string) {
    if (!kanban.draggingColumn.value) return
    e.preventDefault()
    e.stopPropagation()
    if (dragOverColumnHeader.value !== columnId) {
        dragOverColumnHeader.value = columnId
    }
}

function onColumnDrop(e: DragEvent, toColumnId: string) {
    if (!kanban.draggingColumn.value) return
    e.preventDefault()
    e.stopPropagation()
    const fromId = kanban.draggingColumn.value
    dragOverColumnHeader.value = null
    kanban.endColumnDrag()

    if (fromId === toColumnId) return

    kanban.moveColumn(fromId, toColumnId)
}

const addCardAction = useActionHandler('add-card', (columnId: string) => emit('add-card', columnId))

const boardClass = computed(() => cn('flex min-w-0 gap-4 overflow-x-auto pr-[var(--brutal-shadow-offset-x,4px)] pb-4', props.class))

const columnClassesMap = computed(() => {
    const map = new Map<string, string>()
    columns.value.forEach((col) => {
        map.set(col.id, cn(kanbanColumnVariants({ dragOver: kanban.dragOverColumn.value === col.id })))
    })
    return map
})

const cardClassesMap = computed(() => {
    const map = new Map<string, string>()
    columns.value.forEach((col) => {
        col.cards.forEach((card) => {
            map.set(card.id, cn(kanbanCardVariants({ dragging: kanban.draggingCard.value?.cardId === card.id })))
        })
    })
    return map
})

const columnHeaderClassesMap = computed(() => {
    const map = new Map<string, string>()
    columns.value.forEach((col) => {
        map.set(col.id, cn(kanbanColumnHeaderVariants({
            dragging: kanban.draggingColumn.value === col.id,
            dragOver: dragOverColumnHeader.value === col.id && kanban.draggingColumn.value !== col.id,
        })))
    })
    return map
})

const addIconClasses = computed(() => iconSizeVariants({ size: 'sm' }))

defineExpose({
    moveCard: (cardId: string, columnId: string, direction: number, mode: 'in-column' | 'adjacent' = 'adjacent') => {
        const step = direction === 1 ? 1 : -1
        void commitCardMove(cardId, () => mode === 'in-column'
            ? kanban.moveCardInColumn(cardId, columnId, step)
            : kanban.moveCardToAdjacentColumn(cardId, columnId, step))
    },
    moveColumn: (fromId: string, toId: string) => {
        kanban.moveColumn(fromId, toId)
    },
    addCard: (columnId: string) => { addCardAction.trigger(columnId) },
    getColumn: (columnId: string) => columns.value.find(c => c.id === columnId),
    getAllColumns: () => columns.value,
})
</script>

<template>
    <div ref="boardRef" v-bind="$attrs" :class="boardClass" @keydown.esc="cancelKeyboardDrag" @focusin="revealFocusedColumn" @focusout="onBoardFocusOut">
        <div
            v-for="col in displayedColumns"
            :key="col.id"
            :class="columnClassesMap.get(col.id)"
            data-slot="kanban-column"
            role="group"
            :aria-label="col.title"
            @dragover="onDragOver($event, col.id)"
            @dragleave="onDragLeave($event, col.id)"
            @drop="onDrop($event, col.id)"
        >
            <!-- Column Header (draggable for column sorting) -->
            <div
                data-slot="kanban-column-header"
                :data-column-id="col.id"
                tabindex="-1"
                :class="columnHeaderClassesMap.get(col.id)"
                :draggable="!keyboardDrag"
                @dragstart="onColumnDragStart($event, col.id)"
                @dragend="onColumnDragEnd"
                @dragover="onColumnDragOver($event, col.id)"
                @drop="onColumnDrop($event, col.id)"
            >
                <div class="flex min-w-0 items-center gap-2">
                    <span
                        v-if="col.color"
                        data-slot="kanban-column-color"
                        aria-hidden="true"
                        class="inline-block size-3 shrink-0 rounded-brutal border-3 border-brutal"
                        :style="{ background: col.color }"
                    />
                    <h3 class="min-w-0 wrap-anywhere font-black text-sm tracking-wide uppercase text-brutal-fg cursor-grab active:cursor-grabbing">
                        {{ col.title }}
                    </h3>
                </div>
                <span class="shrink-0 text-xs font-bold border-3 border-brutal px-1.5 py-0.5 rounded-brutal bg-brutal-bg shadow-brutal">
                    {{ col.cards.length }}
                </span>
            </div>

            <!-- Cards -->
            <div class="flex flex-col gap-2 min-h-[120px]">
                <div
                    v-for="card in col.cards"
                    :key="card.id"
                    :data-card-id="card.id"
                    :class="cardClassesMap.get(card.id)"
                    :tabindex="0"
                    role="button"
                    :aria-label="card.title"
                    :aria-grabbed="keyboardDrag?.cardId === card.id ? 'true' : undefined"
                    :draggable="!keyboardDrag"
                    @dragstart="onDragStart($event, card.id, col.id)"
                    @dragend="onDragEnd"
                    @click="onCardClick(card, col.id)"
                    @keydown="onCardKeydown($event, card, col.id)"
                >
                    <p class="min-w-0 wrap-anywhere font-bold text-sm">
                        {{ card.title }}
                    </p>
                    <p v-if="card.description" class="min-w-0 wrap-anywhere text-xs mt-1">
                        {{ card.description }}
                    </p>
                    <div v-if="card.tags && card.tags.length" class="flex flex-wrap gap-1 mt-2">
                        <span
                            v-for="tag in card.tags"
                            :key="tag"
                            class="min-w-0 break-words text-xs font-bold px-1.5 py-0.5 border-3 border-brutal rounded-brutal bg-brutal-accent text-brutal-accent-foreground"
                        >
                            {{ tag }}
                        </span>
                    </div>
                </div>

                <!-- Empty State -->
                <div
                    v-if="col.cards.length === 0"
                    class="flex items-center justify-center h-16 border-3 border-dashed border-brutal-muted-foreground rounded-brutal text-xs font-medium text-brutal-muted-foreground"
                >
                    {{ t('kanban.dropCardsHere') }}
                </div>
            </div>

            <slot :name="`add-${col.id}`" :column-id="col.id">
                <Button
                    v-if="addCardAction.available.value"
                    variant="outline"
                    size="sm"
                    class="w-full"
                    :aria-label="[t('kanban.addCard'), col.title].filter(Boolean).join(' · ')"
                    @click="addCardAction.trigger(col.id)"
                >
                    <Plus :class="addIconClasses" />
                    {{ t('kanban.addCard') }}
                </Button>
            </slot>
        </div>
    </div>
    <!-- 无障碍：实时播报卡片移动结果 -->
    <div class="sr-only" aria-live="polite" role="status">
        {{ ariaLiveMessage }}
    </div>
</template>
