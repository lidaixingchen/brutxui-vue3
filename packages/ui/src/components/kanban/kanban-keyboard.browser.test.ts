import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, provide, ref } from 'vue'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import KanbanBoard from './KanbanBoard.vue'
import type { KanbanColumn } from './types'
import '../../../dist/styles.css'

const card = { id: 'task', title: 'Task' }
const siblingCard = { id: 'sibling', title: 'Sibling' }
const NARROW_BOARD_WIDTH = 300
const COMPACT_BOARD_WIDTH = 220
const LAYOUT_TOLERANCE_PX = 1

function mountBoard(resolveUpdate: (requested: KanbanColumn[]) => KanbanColumn[] | void, onCardClick?: () => void) {
    const columns = ref<KanbanColumn[]>([
        { id: 'todo', title: 'To Do', cards: [card, siblingCard] },
        { id: 'doing', title: 'Doing', cards: [] },
        { id: 'done', title: 'Done', cards: [] },
    ])
    const cardMove = vi.fn()
    const board = mount(defineComponent({
        setup() {
            provide(LOCALE_INJECTION_KEY, en)
            return () => h(KanbanBoard, {
                modelValue: columns.value,
                'onUpdate:modelValue': requested => {
                    const resolved = resolveUpdate(requested)
                    if (resolved) columns.value = resolved
                },
                onCardMove: cardMove,
                onCardClick,
                onAddCard: vi.fn(),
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
        expect(document.activeElement).toHaveAccessibleName('Move column To Do (2)')
        await userEvent.tab()
        expect(document.activeElement).toBe(cardElement())
        await userEvent.keyboard('[Space]')
        await userEvent.keyboard(moveKey)
        expect(trustedKeys).toEqual(['Tab', ' ', moveKey.slice(1, -1)])
    }

    const panel = () => board.element.querySelector<HTMLElement>('[data-slot="kanban-moves"]')
    return { grabAndMove, cardElement, heading, cardIds, status, columns, cardMove, panel }
}

it('卡片回车显示可用方向，取消后回到卡片，确认后聚焦实际位置', async () => {
    const board = mountBoard(requested => requested)
    const task = board.cardElement()!
    task.focus()
    await userEvent.keyboard('{Enter}')
    expect(task.getAttribute('aria-controls')).toBe(board.panel()?.id)
    expect(board.panel()).toHaveAccessibleName('Move Task')
    expect(task).toHaveAttribute('aria-expanded', 'true')
    expect(document.activeElement).toHaveAccessibleName('Move down')
    await userEvent.keyboard('{Escape}')
    expect(task).toHaveFocus()
    expect(task).toHaveAttribute('aria-expanded', 'false')
    expect(board.panel()).toBeNull()
    await userEvent.keyboard('{Enter}{Enter}')
    expect(board.cardIds('todo')).toEqual(['sibling', 'task'])
    expect(board.cardElement()).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toHaveAccessibleName('Move up')
    await userEvent.tab()
    expect(document.activeElement).toHaveAccessibleName('Move to Doing')
    await userEvent.keyboard('{Enter}')
    expect(board.cardIds('doing')).toEqual(['task'])
    expect(board.cardElement()).toHaveFocus()
    expect(board.status()).toBe('Card moved to Doing')
})

it('列排序确认后回到列按钮，父级拒绝排序时保留原位与播报', async () => {
    let accept = true
    const board = mountBoard(requested => accept ? requested : undefined)
    const trigger = board.heading('todo')!.querySelector('button')!
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    expect(trigger.getAttribute('aria-controls')).toBe(board.panel()?.id)
    expect(board.panel()).toHaveAccessibleName('Move column To Do (2)')
    expect(document.activeElement).toHaveAccessibleName('Move after Doing')
    await userEvent.keyboard('[Space]')
    expect(board.columns.value.map(col => col.id)).toEqual(['doing', 'todo', 'done'])
    expect(trigger).toHaveFocus()
    expect(board.status()).toBe('Moved To Do to position 2')
    accept = false
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toHaveAccessibleName('Move before Doing')
    await userEvent.keyboard('{Enter}')
    expect(trigger).toHaveFocus()
    expect(board.status()).toBe('Moved To Do to position 2')
    expect(board.columns.value.map(col => col.id)).toEqual(['doing', 'todo', 'done'])
})

it('打开详情与移动卡片使用独立入口，父级删除时焦点回到列', async () => {
    const open = vi.fn()
    const board = mountBoard(requested => requested, open)
    board.cardElement()!.focus()
    await userEvent.keyboard('{Enter}')
    expect(open).toHaveBeenCalledExactlyOnceWith(card, 'todo')
    expect(board.panel()).toBeNull()
    await userEvent.tab()
    const trigger = document.activeElement!
    expect(trigger).toHaveAccessibleName('Move Task')
    expect(board.cardElement()!.contains(trigger)).toBe(false)
    await userEvent.keyboard('{Enter}{Escape}')
    expect(trigger).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    board.columns.value[0]!.cards = [siblingCard]
    await expect.poll(() => document.activeElement).toBe(board.heading('todo'))
    expect(board.panel()).toBeNull()
    expect(open).toHaveBeenCalledTimes(1)
    expect(board.cardMove).not.toHaveBeenCalled()
})

it('Tab 离开操作组后保留下一个控件的焦点', async () => {
    const board = mountBoard(requested => requested)
    board.cardElement()!.focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement).toHaveAccessibleName('Sibling')
    expect(board.panel()).toBeNull()
    expect(board.cardMove).not.toHaveBeenCalled()
})

it('窄栏长列名保留颜色方块与计数间距', async () => {
    const board = mountBoard(requested => requested)
    Object.assign(board.columns.value[0]!, { title: 'QuarterlyProjectPlanningMeeting', color: 'green' })
    await nextTick()
    const header = board.heading('todo')!
    header.parentElement!.parentElement!.style.width = `${COMPACT_BOARD_WIDTH}px`
    const marker = header.querySelector('[data-slot="kanban-column-color"]')!.getBoundingClientRect()
    const title = header.querySelector('h3')!
    expect(marker.width).toBeCloseTo(marker.height)
    expect(title.scrollWidth).toBeLessThanOrEqual(title.clientWidth)
    expect(title.getBoundingClientRect().right).toBeLessThan(header.lastElementChild!.getBoundingClientRect().left)
})

it.each(['rtl', 'ltr'])('%s 下窄栏聚焦时露出整列，抓取卡片按屏幕方向预览、撤销和确认', async dir => {
    const board = mountBoard(requested => requested)
    const viewport = board.heading('todo')!.parentElement!.parentElement!
    viewport.dir = dir
    viewport.style.width = `${NARROW_BOARD_WIDTH}px`
    const visible = (id: string) => {
        const column = board.heading(id)!.parentElement!.getBoundingClientRect()
        const area = viewport.getBoundingClientRect()
        return column.left >= area.left - LAYOUT_TOLERANCE_PX && column.right <= area.right + LAYOUT_TOLERANCE_PX
    }
    viewport.tabIndex = -1
    viewport.focus()
    await userEvent.tab()
    expect(document.activeElement).toHaveAccessibleName('Move column To Do (2)')
    await userEvent.tab()
    expect(board.cardElement()).toHaveFocus()
    const forward = dir === 'rtl' ? '{ArrowLeft}' : '{ArrowRight}'
    const background = () => getComputedStyle(board.cardElement()!).backgroundColor
    const idleColor = background()
    await userEvent.keyboard('[Space]')
    await expect.poll(background).not.toBe(idleColor)
    await userEvent.keyboard(forward)
    await expect.poll(() => board.cardIds('doing')).toEqual([card.id])
    await expect.poll(() => visible('doing')).toBe(true)
    expect(board.cardElement()).toHaveFocus()
    await userEvent.keyboard('{Escape}')
    await expect.poll(() => visible('todo')).toBe(true)
    expect(board.cardElement()).toHaveFocus()
    await expect.poll(background).toBe(idleColor)
    expect(board.cardMove).not.toHaveBeenCalled()

    viewport.style.width = `${COMPACT_BOARD_WIDTH}px`
    await userEvent.keyboard(`[Space]${forward}[Space]`)
    await expect.poll(() => visible('doing')).toBe(true)
    expect(board.cardMove).toHaveBeenCalledExactlyOnceWith(card.id, 'todo', 'doing')
    expect(board.cardElement()).toHaveFocus()
    await userEvent.tab()
    await userEvent.tab()
    expect(board.heading('done')!.querySelector('button')).toHaveFocus()
    expect(document.activeElement).toHaveAccessibleName('Move column Done (0)')
    await userEvent.tab()
    expect(document.activeElement).toHaveAccessibleName('Add card · Done')
    await expect.poll(() => visible('done')).toBe(true)
})

it.each(['rtl', 'ltr'])('%s 点击部分可见的列按钮后显示整列和移动选项', async dir => {
    const board = mountBoard(requested => requested)
    const header = board.heading('doing')!
    const column = header.parentElement!
    const viewport = column.parentElement!
    viewport.dir = dir
    viewport.style.width = `${NARROW_BOARD_WIDTH}px`
    const trigger = header.querySelector('button')!
    trigger.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    await userEvent.click(trigger)
    await expect.poll(() => board.panel()?.contains(document.activeElement)).toBe(true)
    const area = viewport.getBoundingClientRect()
    const bounds = column.getBoundingClientRect()
    expect(bounds.left).toBeGreaterThanOrEqual(area.left - LAYOUT_TOLERANCE_PX)
    expect(bounds.right).toBeLessThanOrEqual(area.right + LAYOUT_TOLERANCE_PX)
})

describe('KanbanBoard 键盘移动后的焦点与实时播报', () => {
    it('父级拒绝放下时将焦点还给原卡片', async () => {
        const board = mountBoard(() => {})

        await board.grabAndMove('{ArrowRight}')
        await userEvent.keyboard('[Space]')
        expect(board.cardIds('todo')).toEqual(['task', 'sibling'])
        expect(board.cardIds('doing')).toEqual([])
        expect(document.activeElement).toBe(board.cardElement())
        expect(board.status()).toBe(en.kanban.cardReleased)
    })

    it('按父级最终指定的列恢复焦点并播报实际列名', async () => {
        const board = mountBoard(requested => requested.map(column => {
            if (column.id === 'doing') return { ...column, cards: [] }
            if (column.id === 'done') return { ...column, title: 'Reviewed', cards: [card] }
            return column
        }))

        await board.grabAndMove('{ArrowRight}')
        await userEvent.keyboard('[Space]')
        expect(board.cardIds('doing')).toEqual([])
        expect(board.cardIds('done')).toEqual(['task'])
        expect(document.activeElement).toBe(board.cardElement())
        expect(board.status()).toBe('Card moved to Reviewed')
    })

    it('父级删除放下的卡片时将焦点还给原列标题', async () => {
        const board = mountBoard(requested => requested.map(column => ({
            ...column, cards: column.cards.filter(item => item.id !== card.id),
        })))

        await board.grabAndMove('{ArrowRight}')
        await userEvent.keyboard('[Space]')
        expect(board.cardElement()).toBeNull()
        expect(document.activeElement).toBe(board.heading('todo'))
        expect(board.status()).toBe(en.kanban.cardReleased)
    })

    it('实际同列换位后让焦点跟随卡片并播报移动', async () => {
        const board = mountBoard(requested => requested)

        await board.grabAndMove('{ArrowDown}')
        await userEvent.keyboard('[Space]')
        expect(board.cardIds('todo')).toEqual(['sibling', 'task'])
        expect(document.activeElement).toBe(board.cardElement())
        expect(board.status().replace('\u200B', '')).toBe(en.kanban.cardMoved)
    })
})

it.each([false, true])('同批接受甲卡并拒绝丙卡时播报实际移动（预先聚焦丙卡 %s）', async (focusLastCard) => {
    const columns = ref<KanbanColumn[]>([
        { id: 'a', title: 'Alpha', cards: [{ id: 'card-a', title: 'Card A' }] },
        { id: 'b', title: 'Beta', cards: [{ id: 'card-b', title: 'Card B' }] },
        { id: 'c', title: 'Gamma', cards: [{ id: 'card-c', title: 'Card C' }] },
        { id: 'd', title: 'Delta', cards: [] },
    ])
    const instance = ref<InstanceType<typeof KanbanBoard> | null>(null)
    const events: unknown[][] = []
    const board = mount(defineComponent({
        setup() {
            provide(LOCALE_INJECTION_KEY, en)
            return () => h(KanbanBoard, {
                ref: instance,
                modelValue: columns.value,
                'onUpdate:modelValue': next => {
                    if (events.length === 0) columns.value = next
                    events.push(['update:modelValue', next.map(col => col.cards.map(item => item.id))])
                },
                onCardMove: (cardId: string, from: string, to: string) => {
                    events.push(['card-move', cardId, from, to])
                },
            })
        },
    }))
    onTestFinished(board.unmount)
    const lastCard = board.element.querySelector<HTMLElement>('[data-card-id="card-c"]')!
    const status = board.element.querySelector<HTMLElement>('[role="status"]')!
    expect(getComputedStyle(status).position).toBe('absolute')
    if (focusLastCard) lastCard.focus()

    instance.value!.moveCard('card-a', 'a', 1)
    instance.value!.moveCard('card-c', 'c', 1)
    await nextTick()
    await nextTick()

    const requested = [[], ['card-b', 'card-a'], ['card-c'], []]
    expect(events).toEqual([
        ['update:modelValue', requested],
        ['card-move', 'card-a', 'a', 'b'],
        ['update:modelValue', [[], ['card-b', 'card-a'], [], ['card-c']]],
        ['card-move', 'card-c', 'c', 'd'],
    ])
    expect(columns.value.map(col => col.cards.map(item => item.id))).toEqual(requested)
    expect(document.activeElement).toBe(lastCard)
    expect(status.textContent?.trim()).toBe('Card moved to Beta')
})

it.each(['{ArrowRight}', '{ArrowDown}'] as const)('预览 %s 后取消，恢复卡片位置及焦点', async (key) => {
    const updates = vi.fn((requested: KanbanColumn[]) => requested)
    const board = mountBoard(updates)

    await board.grabAndMove(key)
    if (key === '{ArrowRight}') expect(board.cardIds('doing')).toEqual(['task'])
    else expect(board.cardIds('todo')).toEqual(['sibling', 'task'])
    expect(updates).not.toHaveBeenCalled()

    await userEvent.keyboard('{Escape}')
    expect(board.cardIds('todo')).toEqual(['task', 'sibling'])
    expect(board.cardIds('doing')).toEqual([])
    expect(board.cardElement()).toHaveFocus()
    expect(board.cardElement()).not.toHaveAttribute('aria-grabbed')
    expect(updates).not.toHaveBeenCalled()
    expect(board.cardMove).not.toHaveBeenCalled()
})

it('取消预览时保留父级在同列插入的卡片与新顺序', async () => {
    const updates = vi.fn((requested: KanbanColumn[]) => requested)
    const board = mountBoard(updates)
    await board.grabAndMove('{ArrowRight}')

    const addedCard = { id: 'new', title: 'New task' }
    board.columns.value[0]!.cards = [addedCard, siblingCard, card]
    await nextTick()
    expect(board.cardIds('todo')).toEqual(['new', 'sibling'])
    expect(board.cardIds('doing')).toEqual(['task'])

    await userEvent.keyboard('{Escape}')
    expect(board.cardIds('todo')).toEqual(['new', 'sibling', 'task'])
    expect(board.cardIds('doing')).toEqual([])
    expect(board.cardElement()).toHaveFocus()
    expect(updates).not.toHaveBeenCalled()
    expect(board.cardMove).not.toHaveBeenCalled()
})

it('多步预览后提交一次最终位置，并保留父级新增的数据', async () => {
    const updates = vi.fn((requested: KanbanColumn[]) => requested)
    const board = mountBoard(updates)
    await board.grabAndMove('{ArrowRight}')
    await userEvent.keyboard('{ArrowRight}')
    board.columns.value[1]!.cards.push({ id: 'new', title: 'New task' })
    await nextTick()

    await userEvent.keyboard('[Space]')
    expect(board.cardIds('todo')).toEqual(['sibling'])
    expect(board.cardIds('doing')).toEqual(['new'])
    expect(board.cardIds('done')).toEqual(['task'])
    expect(board.cardElement()).toHaveFocus()
    expect(updates).toHaveBeenCalledTimes(1)
    expect(board.cardMove).toHaveBeenCalledExactlyOnceWith('task', 'todo', 'done')
})

it('父级移动抓取中的卡片时结束预览并聚焦最新卡片', async () => {
    const updates = vi.fn((requested: KanbanColumn[]) => requested)
    const board = mountBoard(updates)
    await board.grabAndMove('{ArrowRight}')

    board.columns.value[0]!.cards = [siblingCard]
    board.columns.value[2]!.cards = [card]
    await nextTick()
    expect(board.cardIds('doing')).toEqual([])
    expect(board.cardIds('done')).toEqual(['task'])
    await expect.poll(() => document.activeElement).toBe(board.cardElement())
    expect(board.cardElement()).not.toHaveAttribute('aria-grabbed')

    await userEvent.keyboard('{Escape}')
    expect(board.cardIds('done')).toEqual(['task'])
    expect(updates).not.toHaveBeenCalled()
    expect(board.cardMove).not.toHaveBeenCalled()
})

it.each([
    { arrow: '{ArrowDown}', shift: true, original: [card, siblingCard] },
    { arrow: '{ArrowUp}', shift: false, original: [siblingCard, card] },
])('从 $arrow 预览位置 Tab 离开时取消预览并恢复鼠标拖拽', async ({ arrow, shift, original }) => {
    const updates = vi.fn((requested: KanbanColumn[]) => requested)
    const board = mountBoard(updates)
    board.columns.value[0]!.cards = original
    await nextTick()
    board.cardElement()?.focus()
    await userEvent.keyboard('[Space]')
    await userEvent.keyboard(arrow)
    const originalOrder = original.map(item => item.id)
    expect(board.cardIds('todo')).toEqual([...originalOrder].reverse())
    expect(board.cardElement()).toHaveFocus()

    await userEvent.tab({ shift })
    const sibling = document.activeElement as HTMLElement
    expect(sibling.dataset.cardId).toBe('sibling')
    const orderAfterTab = board.cardIds('todo')
    const mouseDragEnabled = board.cardElement()?.draggable && sibling.draggable
    const initialCardReleased = !board.cardElement()?.hasAttribute('aria-grabbed')

    await userEvent.keyboard('[Space]')
    expect(updates).not.toHaveBeenCalled()
    expect(board.cardMove).not.toHaveBeenCalled()
    expect(orderAfterTab).toEqual(originalOrder)
    expect(initialCardReleased).toBe(true)
    expect(mouseDragEnabled).toBe(true)
    expect(sibling).toHaveFocus()
    expect(sibling).toHaveAttribute('aria-grabbed', 'true')
})
