import { describe, expect, it, onTestFinished } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, provide, ref } from 'vue'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import KanbanBoard from './KanbanBoard.vue'
import type { KanbanColumn } from './types'

const card = { id: 'task', title: 'Task' }
const siblingCard = { id: 'sibling', title: 'Sibling' }

function mountBoard(resolveUpdate: (requested: KanbanColumn[]) => KanbanColumn[] | void) {
    const columns = ref<KanbanColumn[]>([
        { id: 'todo', title: 'To Do', cards: [card, siblingCard] },
        { id: 'doing', title: 'Doing', cards: [] },
        { id: 'done', title: 'Done', cards: [] },
    ])
    const board = mount(defineComponent({
        setup() {
            provide(LOCALE_INJECTION_KEY, en)
            return () => h(KanbanBoard, {
                modelValue: columns.value,
                'onUpdate:modelValue': requested => {
                    const resolved = resolveUpdate(requested)
                    if (resolved) columns.value = resolved
                },
            })
        },
    }))
    onTestFinished(board.unmount)

    const cardElement = () => board.element.querySelector<HTMLElement>('[data-card-id="task"]')
    const heading = (columnId: string) => board.element.querySelector(`[data-column-id="${columnId}"]`)
    const cardIds = (columnId: string) => Array.from(
        heading(columnId)!.parentElement!.querySelectorAll<HTMLElement>('[data-card-id]'),
        element => element.dataset.cardId,
    )
    const status = () => board.element.querySelector('[role="status"]')!.textContent!.trim()
    const trustedKeys: string[] = []
    board.element.addEventListener('keydown', event => {
        if (event instanceof KeyboardEvent && event.isTrusted) trustedKeys.push(event.key)
    })

    async function grabAndMove(moveKey: '{ArrowRight}' | '{ArrowDown}') {
        await userEvent.tab()
        expect(document.activeElement).toBe(cardElement())
        await userEvent.keyboard('[Space]')
        await userEvent.keyboard(moveKey)
        expect(trustedKeys).toEqual([' ', moveKey.slice(1, -1)])
    }

    return { grabAndMove, cardElement, heading, cardIds, status }
}

describe('KanbanBoard 键盘移动后的焦点与实时播报', () => {
    it('保留父级拒绝移动时的原卡片焦点和抓取提示', async () => {
        const board = mountBoard(() => {})

        await board.grabAndMove('{ArrowRight}')
        expect(board.cardIds('todo')).toEqual(['task', 'sibling'])
        expect(board.cardIds('doing')).toEqual([])
        expect(document.activeElement).toBe(board.cardElement())
        expect(board.status()).toBe(en.kanban.cardGrabbed)
    })

    it('按父级最终指定的列恢复焦点并播报实际列名', async () => {
        const board = mountBoard(requested => requested.map(column => {
            if (column.id === 'doing') return { ...column, cards: [] }
            if (column.id === 'done') return { ...column, title: 'Reviewed', cards: [card] }
            return column
        }))

        await board.grabAndMove('{ArrowRight}')
        expect(board.cardIds('doing')).toEqual([])
        expect(board.cardIds('done')).toEqual(['task'])
        expect(document.activeElement).toBe(board.cardElement())
        expect(board.status()).toBe('Card moved to Reviewed')
    })

    it('卡片删除时将焦点还给原列标题并保留抓取提示', async () => {
        const board = mountBoard(requested => requested.map(column => ({
            ...column, cards: column.cards.filter(item => item.id !== card.id),
        })))

        await board.grabAndMove('{ArrowRight}')
        expect(board.cardElement()).toBeNull()
        expect(document.activeElement).toBe(board.heading('todo'))
        expect(board.status()).toBe(en.kanban.cardGrabbed)
    })

    it('实际同列换位后让焦点跟随卡片并播报移动', async () => {
        const board = mountBoard(requested => requested)

        await board.grabAndMove('{ArrowDown}')
        expect(board.cardIds('todo')).toEqual(['sibling', 'task'])
        expect(document.activeElement).toBe(board.cardElement())
        expect(board.status().replace('\u200B', '')).toBe(en.kanban.cardMoved)
    })
})
