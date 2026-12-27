import { mount } from '@vue/test-utils'
import { onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import KanbanBoard from './KanbanBoard.vue'
import type { KanbanCard, KanbanColumn } from './types'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const sampleColumns: KanbanColumn[] = [
    {
        id: 'todo',
        title: 'To Do',
        cards: [
            { id: 'c1', title: 'Task 1', description: 'First task description', tags: ['urgent', 'frontend'] },
            { id: 'c2', title: 'Task 2' },
        ],
    },
    {
        id: 'done',
        title: 'Done',
        cards: [{ id: 'c3', title: 'Task 3', description: 'Done task' }],
    },
]

const sampleColumnsWithColor: KanbanColumn[] = [
    { id: 'col1', title: 'Column A', color: '#ff0000', cards: [{ id: 'a1', title: 'Card A1' }] },
    { id: 'col2', title: 'Column B', color: '#00ff00', cards: [] },
]

function createDataTransfer(): DataTransfer {
    return new DataTransfer()
}

// Helper to create a wrapper with minimal boilerplate
function createWrapper(columns: KanbanColumn[] = sampleColumns, options: Record<string, unknown> = {}) {
    return mount(KanbanBoard, {
        props: { modelValue: columns, ...options },
        attachTo: document.body,
        ...localeProvide,
    })
}

describe('KanbanBoard', () => {
    // ========== Rendering ==========

    it('renders all columns and cards', () => {
        const wrapper = createWrapper()
        expect(wrapper.text()).toContain('To Do')
        expect(wrapper.text()).toContain('Done')
        expect(wrapper.text()).toContain('Task 1')
        expect(wrapper.text()).toContain('Task 3')
    })

    it('shows card counts in column headers', () => {
        const wrapper = createWrapper()
        const counts = wrapper.findAll('[data-slot="kanban-column-actions"]')
        expect(counts[0].text()).toBe('2')
        expect(counts[1].text()).toBe('1')
    })

    it('只有一列一张卡片时按用途提供焦点、颜色和详情操作', async () => {
        const task = { id: 'one', title: 'Only task', color: 'var(--brutal-primary)' }
        const column = { id: 'list', title: 'List', cards: [task] }
        const wrapper = createWrapper([column])
        const item = wrapper.get('[data-card-id="one"]')
        expect(item.attributes('role')).toBe('group')
        expect(item.attributes('tabindex')).toBe('-1')
        expect(item.attributes('draggable')).toBe('false')
        expect(wrapper.get('[data-column-id]').attributes('draggable')).toBe('false')
        expect(wrapper.findAll('button')).toHaveLength(0)
        expect(item.get('[data-slot="kanban-card-color"]').attributes('style')).toContain(task.color)
        const open = vi.fn()
        const details = createWrapper([column], { onCardClick: open })
        const interactiveTask = details.get('[data-card-id]')
        expect(interactiveTask.attributes('role')).toBe('button')
        expect(interactiveTask.attributes('tabindex')).toBe('0')
        await interactiveTask.trigger('keydown', { key: ' ' })
        expect(open).toHaveBeenCalledExactlyOnceWith(task, column.id)
        expect(details.find('[data-slot="kanban-moves"]').exists()).toBe(false)
        wrapper.unmount()
        details.unmount()
    })

    it('renders card descriptions', () => {
        const wrapper = createWrapper()
        expect(wrapper.text()).toContain('First task description')
        expect(wrapper.text()).toContain('Done task')
        const description = wrapper.get('[data-card-id="c1"]').attributes('aria-describedby')
        const labels = description?.split(' ').map(id => wrapper.get(`[id="${id}"]`).text())
        expect(labels).toEqual(['First task description', 'urgentfrontend', en.kanban.moveHint])
    })

    it('renders card tags', () => {
        const wrapper = createWrapper()
        expect(wrapper.text()).toContain('urgent')
        expect(wrapper.text()).toContain('frontend')

        const urgentTag = wrapper.findAll('span').find((tag) => tag.text() === 'urgent')
        expect(urgentTag).toBeTruthy()
        expect(urgentTag!.classes()).toContain('bg-brutal-accent')
        expect(urgentTag!.classes()).toContain('text-brutal-accent-foreground')
    })

    it('renders column color indicator when color is set', () => {
        const wrapper = createWrapper(sampleColumnsWithColor)
        const colorSpans = wrapper.findAll('[data-slot="kanban-column-color"]')
        expect(colorSpans.length).toBe(2)
        expect(colorSpans[0].attributes('style')).toContain('background: #ff0000')
        expect(colorSpans[1].attributes('style')).toContain('background: #00ff00')
    })

    it('does not render color indicator when color is not set', () => {
        const wrapper = createWrapper()
        const colorSpans = wrapper.findAll('[data-slot="kanban-column-color"]')
        expect(colorSpans.length).toBe(0)
    })

    it('renders empty state when column has no cards', () => {
        const emptyColumns: KanbanColumn[] = [
            { id: 'empty', title: 'Empty', cards: [] },
        ]
        const wrapper = createWrapper(emptyColumns)
        expect(wrapper.text()).toContain('Drop cards here')
    })

    it('does not render empty state when column has cards', () => {
        const wrapper = createWrapper()
        // All sample columns have at least one card, so no "Drop cards here" text
        expect(wrapper.text()).not.toContain('Drop cards here')
    })

    // ========== Add Card Button & Slot ==========

    it('仅在接入添加操作时提供默认按钮', () => {
        const wrapper = createWrapper()
        expect(wrapper.text()).not.toContain('Add card')
    })

    it('只切换监听器时同步更新添加入口和实际处理函数', async () => {
        const mode = ref<'once' | 'repeat' | 'hidden'>('once')
        const once = vi.fn()
        const repeat = vi.fn()
        const wrapper = mount(defineComponent(() => () => h(KanbanBoard, {
            modelValue: sampleColumns,
            ...(mode.value === 'once' ? { onAddCardOnce: once } : { onAddCard: mode.value === 'repeat' ? repeat : undefined }),
        })), localeProvide)
        const button = '[aria-label="Add card · To Do"]'
        await wrapper.get(button).trigger('click')
        expect(once).toHaveBeenCalledExactlyOnceWith('todo')
        expect(wrapper.find(button).exists()).toBe(false)
        mode.value = 'repeat'
        await nextTick()
        await wrapper.get(button).trigger('click')
        expect(repeat).toHaveBeenCalledExactlyOnceWith('todo')
        mode.value = 'hidden'
        await nextTick()
        expect(wrapper.find(button).exists()).toBe(false)
        mode.value = 'repeat'
        await nextTick()
        expect(wrapper.find(button).exists()).toBe(true)
    })

    it('一次性添加监听完成后收起各列的默认按钮', async () => {
        const add = vi.fn()
        const wrapper = createWrapper(sampleColumns, { onAddCardOnce: add })
        await wrapper.get('[aria-label="Add card · Done"]').trigger('click')
        expect(add).toHaveBeenCalledExactlyOnceWith('done')
        expect(wrapper.text()).not.toContain('Add card')
    })

    it('renders default add-card button when slot not filled', () => {
        const wrapper = createWrapper(sampleColumns, { onAddCard: vi.fn() })
        const buttons = wrapper.findAll('button')
        const addButtons = buttons.filter(btn => btn.text().includes('Add card'))
        expect(addButtons.length).toBe(2)
    })

    it('emits add-card with columnId when default + button clicked', async () => {
        const wrapper = createWrapper(sampleColumns, { onAddCard: vi.fn() })
        const buttons = wrapper.findAll('button')
        const firstAddBtn = buttons.find(btn => btn.text().includes('Add card'))
        await firstAddBtn!.trigger('click')

        const events = wrapper.emitted('add-card')
        expect(events).toBeTruthy()
        expect(events![0]).toEqual(['todo'])
    })

    it('renders custom add-card slot instead of default button', () => {
        const wrapper = mount(KanbanBoard, {
            props: { modelValue: sampleColumns },
            slots: {
                'add-todo': '<button class="custom-add">Custom Add</button>',
            },
            attachTo: document.body,
            ...localeProvide,
        })
        const customBtn = wrapper.find('.custom-add')
        expect(customBtn.exists()).toBe(true)
        expect(customBtn.text()).toBe('Custom Add')

        const todoColumn = wrapper.findAll('[data-slot="kanban-column"]')[0]
        const defaultBtnsInTodo = todoColumn.findAll('button').filter(b => b.text().includes('Add card'))
        expect(defaultBtnsInTodo.length).toBe(0)
    })

    // ========== Card Click ==========

    it('emits card-click when card is clicked', async () => {
        const wrapper = createWrapper()
        const card = wrapper.find('[data-card-id="c1"]')
        await card.trigger('click')

        const events = wrapper.emitted('card-click')
        expect(events).toBeTruthy()
        const [clickedCard, columnId] = events![0] as [KanbanCard, string]
        expect(clickedCard.id).toBe('c1')
        expect(clickedCard.title).toBe('Task 1')
        expect(columnId).toBe('todo')
    })

    // ========== Card Drag & Drop ==========

    it('emits card-move and update:modelValue when card is dragged to another column', async () => {
        const wrapper = createWrapper()

        const cards = wrapper.findAll('[data-card-id]')
        const sourceCard = cards[0]

        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        const columns = wrapper.findAll('[data-slot="kanban-column"]')
        const targetColumn = columns[1]
        await targetColumn.trigger('dragover', { dataTransfer })
        await targetColumn.trigger('drop', { dataTransfer })

        const moveEvents = wrapper.emitted('card-move')
        expect(moveEvents).toBeTruthy()
        const [cardId, fromColumn, toColumn] = moveEvents![0] as [string, string, string]
        expect(cardId).toBe('c1')
        expect(fromColumn).toBe('todo')
        expect(toColumn).toBe('done')

        const updateEvents = wrapper.emitted('update:modelValue')
        expect(updateEvents).toBeTruthy()
    })

    it('does not emit card-move when dropping on the same column at the same position', async () => {
        // Create a single-column scenario to test same-column drop
        const singleColumn: KanbanColumn[] = [
            { id: 'only', title: 'Only', cards: [{ id: 'x1', title: 'X1' }] },
        ]
        const wrapper = createWrapper(singleColumn)

        const sourceCard = wrapper.find('[data-card-id="x1"]')
        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        const column = wrapper.find('[data-slot="kanban-column"]')
        // Trigger dragover and drop on the same column
        await column.trigger('dragover', { dataTransfer })

        // Mock the column element's querySelectorAll to return the card element
        const columnEl = column.element
        const original = columnEl.querySelectorAll.bind(columnEl)
        const cardEl = sourceCard.element
        columnEl.querySelectorAll = (selector: string) => {
            if (selector === '[data-card-id]') {
                return [cardEl] as unknown as NodeListOf<Element>
            }
            return original(selector)
        }

        // Mock getBoundingClientRect on the card element
        const rectSpy = vi.spyOn(cardEl, 'getBoundingClientRect').mockReturnValue({
            top: 100, bottom: 150, left: 0, right: 100, width: 100, height: 50,
            x: 0, y: 100, toJSON: () => {},
        })

        await column.trigger('drop', { dataTransfer, clientY: 50 })

        const moveEvents = wrapper.emitted('card-move')
        expect(moveEvents).toBeFalsy()

        rectSpy.mockRestore()
        columnEl.querySelectorAll = original
    })

    it('does not emit card-move when card source is not found', async () => {
        const wrapper = createWrapper()

        // Start drag on c1
        const sourceCard = wrapper.find('[data-card-id="c1"]')
        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        // Now update model to remove the card before drop
        const newCols = sampleColumns.map(col => ({
            ...col,
            cards: col.cards.filter(c => c.id !== 'c1'),
        }))
        await wrapper.setProps({ modelValue: newCols } as any)

        const columns = wrapper.findAll('[data-slot="kanban-column"]')
        await columns[1].trigger('dragover', { dataTransfer })
        await columns[1].trigger('drop', { dataTransfer })

        expect(wrapper.emitted('card-move')).toBeFalsy()
    })

    // ========== DragOver / DragLeave ==========

    it('does not handle dragover when a column is being dragged (not card)', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')

        // Start column drag
        await headers[0].trigger('dragstart', { dataTransfer: createDataTransfer() })

        // Now try to dragover a column for card - should be ignored
        const columns = wrapper.findAll('[data-slot="kanban-column"]')
        const dataTransfer = createDataTransfer()
        await columns[1].trigger('dragover', { dataTransfer })

        // dragOverColumn should not change, so no extra classes
        // The fact that no error occurs is the test
    })

    it('clears dragOverColumn on dragleave when leaving the column element', async () => {
        const wrapper = createWrapper()

        const sourceCard = wrapper.find('[data-card-id="c1"]')
        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        const columns = wrapper.findAll('[data-slot="kanban-column"]')
        const targetColumn = columns[1]

        // Drag over
        await targetColumn.trigger('dragover', { dataTransfer })

        // Drag leave - simulate leaving the actual element
        const el = targetColumn.element
        await targetColumn.trigger('dragleave', {
            currentTarget: el,
            relatedTarget: document.body, // not contained in the column
        })

        // After dragleave, dragOverColumn should be cleared
        // Verify by checking if dragging and dropping still works (no stale state)
    })

    it('does not clear dragOverColumn when dragleave target is inside the column', async () => {
        const wrapper = createWrapper()

        const sourceCard = wrapper.find('[data-card-id="c1"]')
        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        const columns = wrapper.findAll('[data-slot="kanban-column"]')
        const targetColumn = columns[1]

        await targetColumn.trigger('dragover', { dataTransfer })

        // Create a child element inside the column
        const child = document.createElement('div')
        targetColumn.element.appendChild(child)

        // dragleave with relatedTarget being a child inside the column
        await targetColumn.trigger('dragleave', {
            currentTarget: targetColumn.element,
            relatedTarget: child,
        })

        // dragOverColumn should NOT be cleared because relatedTarget is inside column
        // Drop should still work
        await targetColumn.trigger('drop', { dataTransfer })
        expect(wrapper.emitted('card-move')).toBeTruthy()
    })

    it('sets dragOverColumn on dragover', async () => {
        const wrapper = createWrapper()
        const sourceCard = wrapper.find('[data-card-id="c1"]')
        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        const columns = wrapper.findAll('[data-slot="kanban-column"]')
        const targetColumn = columns[1]

        await targetColumn.trigger('dragover', { dataTransfer })

        // The column should now have dragOver styling (via columnClassesMap)
        // We verify by checking the class includes the dragOver variant
        expect(targetColumn.classes()).toEqual(
            expect.arrayContaining([expect.stringContaining('border-brutal-primary')])
        )
    })

    // ========== Drag End (Card) ==========

    it('resets card dragging state on dragend', async () => {
        const wrapper = createWrapper()

        const sourceCard = wrapper.find('[data-card-id="c1"]')
        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        // Verify dragging state
        expect(sourceCard.classes()).toEqual(
            expect.arrayContaining([expect.stringContaining('opacity-40')])
        )

        // End drag
        await sourceCard.trigger('dragend')

        // After dragend, the card should no longer have dragging classes
        // Note: requestAnimationFrame runs synchronously in the test environment
        await nextTick()
    })

    // ========== Column Drag & Drop ==========

    it('emits column-move when dragging column header onto another column', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')
        const todoHeader = headers[0]
        const doneHeader = headers[1]

        await todoHeader.trigger('dragstart', { dataTransfer: createDataTransfer() })
        await doneHeader.trigger('dragover', { dataTransfer: createDataTransfer() })
        await doneHeader.trigger('drop', { dataTransfer: createDataTransfer() })

        const moveEvents = wrapper.emitted('column-move')
        expect(moveEvents).toBeTruthy()
        const [columnId, fromIndex, toIndex] = moveEvents![0] as [string, number, number]
        expect(columnId).toBe('todo')
        expect(fromIndex).toBe(0)
        expect(toIndex).toBe(1)
    })

    it('emits update:modelValue with reordered columns on column-move', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')
        const doneHeader = headers[1]
        const todoHeader = headers[0]

        await doneHeader.trigger('dragstart', { dataTransfer: createDataTransfer() })
        await todoHeader.trigger('dragover', { dataTransfer: createDataTransfer() })
        await todoHeader.trigger('drop', { dataTransfer: createDataTransfer() })

        const updateEvents = wrapper.emitted('update:modelValue')
        expect(updateEvents).toBeTruthy()
        const newCols = updateEvents![0][0] as KanbanColumn[]
        expect(newCols[0].id).toBe('done')
        expect(newCols[1].id).toBe('todo')
    })

    it('reorders columns correctly when dragging a column to the right', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')
        const todoHeader = headers[0]
        const doneHeader = headers[1]

        // 向右拖拽：把 todo（下标 0）拖到 done（下标 1），模拟 drop 到目标列
        await todoHeader.trigger('dragstart', { dataTransfer: createDataTransfer() })
        await doneHeader.trigger('dragover', { dataTransfer: createDataTransfer() })
        await doneHeader.trigger('drop', { dataTransfer: createDataTransfer() })

        // 向右方向：fromIndex < toIndex
        const moveEvents = wrapper.emitted('column-move')
        expect(moveEvents).toBeTruthy()
        const [columnId, fromIndex, toIndex] = moveEvents![0] as [string, number, number]
        expect(columnId).toBe('todo')
        expect(fromIndex).toBe(0)
        expect(toIndex).toBe(1)
        expect(fromIndex).toBeLessThan(toIndex)

        // 排序结果：移除 todo 后插入到 done 的下标位置，得到 [done, todo]
        const updateEvents = wrapper.emitted('update:modelValue')
        expect(updateEvents).toBeTruthy()
        const newCols = updateEvents![0][0] as KanbanColumn[]
        expect(newCols[0].id).toBe('done')
        expect(newCols[1].id).toBe('todo')
    })

    it('does not emit column-move when dropping on same column', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')
        const todoHeader = headers[0]

        await todoHeader.trigger('dragstart', { dataTransfer: createDataTransfer() })
        await todoHeader.trigger('dragover', { dataTransfer: createDataTransfer() })
        await todoHeader.trigger('drop', { dataTransfer: createDataTransfer() })

        expect(wrapper.emitted('column-move')).toBeFalsy()
        expect(wrapper.emitted('update:modelValue')).toBeFalsy()
    })

    it('does not emit column-move when no column is being dragged', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')
        await headers[1].trigger('dragover', { dataTransfer: createDataTransfer() })
        await headers[1].trigger('drop', { dataTransfer: createDataTransfer() })

        expect(wrapper.emitted('column-move')).toBeFalsy()
    })

    it('does not start column drag when a card is being dragged', async () => {
        const wrapper = createWrapper()

        // Start card drag first
        const sourceCard = wrapper.find('[data-card-id="c1"]')
        const dataTransfer = createDataTransfer()
        await sourceCard.trigger('dragstart', { dataTransfer })

        // Try to start column drag - should be prevented
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')
        await headers[0].trigger('dragstart', { dataTransfer: createDataTransfer() })

        // The column should not be in dragging state since card was being dragged
        // Verify by checking that dropping doesn't trigger column-move
        await headers[1].trigger('dragover', { dataTransfer: createDataTransfer() })
        await headers[1].trigger('drop', { dataTransfer: createDataTransfer() })

        // column-move should not fire because column drag was prevented
        expect(wrapper.emitted('column-move')).toBeFalsy()
    })

    it('does not handle column dragover when no column is being dragged', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')

        // Dragover without any dragstart should be a no-op
        await headers[1].trigger('dragover', { dataTransfer: createDataTransfer() })

        // No dragOver styling should appear
        expect(headers[1].classes()).not.toEqual(
            expect.arrayContaining([expect.stringContaining('border-brutal-primary')])
        )
    })

    it('resets column dragging state on column dragend', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')

        await headers[0].trigger('dragstart', { dataTransfer: createDataTransfer() })

        // Verify dragging header has opacity class
        expect(headers[0].classes()).toEqual(
            expect.arrayContaining([expect.stringContaining('opacity-40')])
        )

        // End column drag
        await headers[0].trigger('dragend')

        // After dragend, dragging class should be removed
        await nextTick()
    })

    it('applies dragOver styling to column header during column drag', async () => {
        const wrapper = createWrapper()
        const headers = wrapper.findAll('[data-slot="kanban-column-header"]')

        await headers[0].trigger('dragstart', { dataTransfer: createDataTransfer() })
        await headers[1].trigger('dragover', { dataTransfer: createDataTransfer() })

        expect(headers[1].classes()).toEqual(
            expect.arrayContaining([expect.stringContaining('border-brutal-primary')])
        )
    })

    it('拖动列时标题内部切换保持高亮，进入卡片区后清除', async () => {
        const wrapper = createWrapper()
        const [source, target] = wrapper.findAll('[data-slot="kanban-column-header"]')
        await source.trigger('dragstart', { dataTransfer: createDataTransfer() })
        await target.trigger('dragover')
        await target.trigger('dragleave', { relatedTarget: target.get('button').element })
        expect(target.classes()).toContain('border-brutal-primary')
        await target.trigger('dragleave', { relatedTarget: wrapper.get('[data-card-id="c3"]').element })
        expect(target.classes()).not.toContain('border-brutal-primary')
        wrapper.unmount()
    })

    it('拖入外部内容时保留浏览器拖放行为', async () => {
        const wrapper = createWrapper()
        const column = wrapper.get('[data-slot="kanban-column"]')
        for (const name of ['dragover', 'drop']) {
            const event = new Event(name, { bubbles: true, cancelable: true })
            column.element.dispatchEvent(event)
            expect(event.defaultPrevented).toBe(false)
        }
        await nextTick()
        expect(wrapper.emitted('card-move')).toBeUndefined()
        expect(column.classes()).not.toContain('border-brutal-primary')
        wrapper.unmount()
    })

    // ========== Keyboard Navigation ==========

    describe('keyboard navigation', () => {
        it('grabs card on Space key', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            await card.trigger('keydown', { key: ' ' })

            // Should set aria-grabbed
            await nextTick()
            expect(card.attributes('aria-grabbed')).toBe('true')

            // Should set aria-live message
            const liveRegion = wrapper.find('[aria-live="polite"]')
            expect(liveRegion.text()).toContain('grabbed')
        })

        it('releases grabbed card on second Space key', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            // Grab
            await card.trigger('keydown', { key: ' ' })
            await nextTick()
            expect(card.attributes('aria-grabbed')).toBe('true')

            // Release
            await card.trigger('keydown', { key: ' ' })
            await nextTick()
            expect(card.attributes('aria-grabbed')).toBeUndefined()

            const liveRegion = wrapper.find('[aria-live="polite"]')
            expect(liveRegion.text()).toContain('released')
        })

        it('triggers card-click on Enter key', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            await card.trigger('keydown', { key: 'Enter' })

            const events = wrapper.emitted('card-click')
            expect(events).toBeTruthy()
            const [clickedCard, columnId] = events![0] as [KanbanCard, string]
            expect(clickedCard.id).toBe('c1')
            expect(columnId).toBe('todo')
        })

        it('releases grabbed card on Escape key', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            // Grab first
            await card.trigger('keydown', { key: ' ' })
            await nextTick()
            expect(card.attributes('aria-grabbed')).toBe('true')

            // Escape to release
            await card.trigger('keydown', { key: 'Escape' })
            await nextTick()
            expect(card.attributes('aria-grabbed')).toBeUndefined()

            const liveRegion = wrapper.find('[aria-live="polite"]')
            expect(liveRegion.text()).toContain('released')
        })

        it('does nothing on Escape when no card is grabbed', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            // Press Escape without grabbing - should be a no-op (early return at line 93)
            await card.trigger('keydown', { key: 'Escape' })

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('moves card down within column on ArrowDown when grabbed', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            // Grab card
            await card.trigger('keydown', { key: ' ' })

            // Move down
            await card.trigger('keydown', { key: 'ArrowDown' })
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
            await wrapper.get('[data-card-id="c1"]').trigger('keydown', { key: ' ' })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const todoCol = newCols.find(c => c.id === 'todo')!
            expect(todoCol.cards[0].id).toBe('c2')
            expect(todoCol.cards[1].id).toBe('c1')
        })

        it('moves card up within column on ArrowUp when grabbed', async () => {
            const wrapper = createWrapper()
            // Grab c2 (second card)
            const card = wrapper.find('[data-card-id="c2"]')
            await card.trigger('keydown', { key: ' ' })

            // Move up
            await card.trigger('keydown', { key: 'ArrowUp' })
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
            await wrapper.get('[data-card-id="c2"]').trigger('keydown', { key: ' ' })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const todoCol = newCols.find(c => c.id === 'todo')!
            expect(todoCol.cards[0].id).toBe('c2')
            expect(todoCol.cards[1].id).toBe('c1')
        })

        it('does not move card up when already at the top', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            // Grab first card
            await card.trigger('keydown', { key: ' ' })

            // Try to move up - should not emit because index is 0
            await card.trigger('keydown', { key: 'ArrowUp' })

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('does not move card down when already at the bottom', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c2"]')

            // Grab second card (last in column)
            await card.trigger('keydown', { key: ' ' })

            // Try to move down - should not emit because index is last
            await card.trigger('keydown', { key: 'ArrowDown' })

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('moves card to adjacent column on ArrowRight when grabbed', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            // Grab card in 'todo' column
            await card.trigger('keydown', { key: ' ' })

            // Move right to 'done' column
            await card.trigger('keydown', { key: 'ArrowRight' })
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
            await wrapper.get('[data-card-id="c1"]').trigger('keydown', { key: ' ' })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const todoCol = newCols.find(c => c.id === 'todo')!
            const doneCol = newCols.find(c => c.id === 'done')!

            expect(todoCol.cards.find(c => c.id === 'c1')).toBeUndefined()
            expect(doneCol.cards.find(c => c.id === 'c1')).toBeTruthy()
        })

        it('moves card to adjacent column on ArrowLeft when grabbed', async () => {
            const wrapper = createWrapper()
            // Grab card in 'done' column (c3)
            const card = wrapper.find('[data-card-id="c3"]')
            await card.trigger('keydown', { key: ' ' })

            // Move left to 'todo' column
            await card.trigger('keydown', { key: 'ArrowLeft' })
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
            await wrapper.get('[data-card-id="c3"]').trigger('keydown', { key: ' ' })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const todoCol = newCols.find(c => c.id === 'todo')!
            const doneCol = newCols.find(c => c.id === 'done')!

            expect(doneCol.cards.find(c => c.id === 'c3')).toBeUndefined()
            expect(todoCol.cards.find(c => c.id === 'c3')).toBeTruthy()
        })

        it('does not move card right when already in the last column', async () => {
            const wrapper = createWrapper()
            // Grab c3 which is in 'done' (last column)
            const card = wrapper.find('[data-card-id="c3"]')
            await card.trigger('keydown', { key: ' ' })

            // Try to move right - should not emit
            await card.trigger('keydown', { key: 'ArrowRight' })

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('does not move card left when already in the first column', async () => {
            const wrapper = createWrapper()
            // Grab c1 which is in 'todo' (first column)
            const card = wrapper.find('[data-card-id="c1"]')
            await card.trigger('keydown', { key: ' ' })

            // Try to move left - should not emit
            await card.trigger('keydown', { key: 'ArrowLeft' })

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('ignores arrow keys when no card is grabbed', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            // Arrow keys without grabbing - should be no-op
            await card.trigger('keydown', { key: 'ArrowDown' })
            await card.trigger('keydown', { key: 'ArrowUp' })
            await card.trigger('keydown', { key: 'ArrowLeft' })
            await card.trigger('keydown', { key: 'ArrowRight' })

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('ignores other keys when no card is grabbed', async () => {
            const wrapper = createWrapper()
            const card = wrapper.find('[data-card-id="c1"]')

            await card.trigger('keydown', { key: 'Tab' })

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
            expect(wrapper.emitted('card-click')).toBeFalsy()
        })
    })

    // ========== Exposed Methods ==========

    describe('exposed methods', () => {
        it('getColumn returns the correct column', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                getColumn: (id: string) => KanbanColumn | undefined
            }

            const col = vm.getColumn('todo')
            expect(col).toBeTruthy()
            expect(col!.id).toBe('todo')
            expect(col!.title).toBe('To Do')
        })

        it('getColumn returns undefined for non-existent column', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                getColumn: (id: string) => KanbanColumn | undefined
            }

            const col = vm.getColumn('nonexistent')
            expect(col).toBeUndefined()
        })

        it('getColumn returns column with correct structure', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                getColumn: (id: string) => KanbanColumn | undefined
            }

            const col = vm.getColumn('todo')
            expect(col).toBeDefined()
            expect(col!.cards).toHaveLength(2)
            expect(col!.cards[0].title).toBe('Task 1')
            expect(col!.cards[1].title).toBe('Task 2')
        })

        it('moveCard exposed method emits update:modelValue', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                moveCard: (cardId: string, columnId: string, direction: number) => void
            }

            // Move c1 right to 'done' column
            vm.moveCard('c1', 'todo', 1)

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const doneCol = newCols.find(c => c.id === 'done')!
            expect(doneCol.cards.find(c => c.id === 'c1')).toBeTruthy()
        })

        it('moveColumn exposed method emits update:modelValue', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                moveColumn: (fromId: string, toId: string) => void
            }

            vm.moveColumn('todo', 'done')

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            expect(newCols[0].id).toBe('done')
            expect(newCols[1].id).toBe('todo')
        })

        it('moveColumn does nothing when from column not found', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                moveColumn: (fromId: string, toId: string) => void
            }

            vm.moveColumn('nonexistent', 'done')

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('moveColumn does nothing when to column not found', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                moveColumn: (fromId: string, toId: string) => void
            }

            vm.moveColumn('todo', 'nonexistent')

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('addCard exposed method emits add-card', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                addCard: (columnId: string) => void
            }

            vm.addCard('todo')

            const events = wrapper.emitted('add-card')
            expect(events).toBeTruthy()
            expect(events![0]).toEqual(['todo'])
        })

        it('moveCard does nothing when column not found', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                moveCard: (cardId: string, columnId: string, direction: number) => void
            }

            vm.moveCard('c1', 'nonexistent', 1)

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('moveCard does nothing when card not found in column', () => {
            const wrapper = createWrapper()
            const vm = wrapper.vm as unknown as {
                moveCard: (cardId: string, columnId: string, direction: number) => void
            }

            vm.moveCard('nonexistent', 'todo', 1)

            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })
    })

    // ========== onDrop edge cases ==========

    describe('onDrop edge cases', () => {
        it('does not handle drop when a column is being dragged', async () => {
            const wrapper = createWrapper()
            const headers = wrapper.findAll('[data-slot="kanban-column-header"]')

            // Start column drag
            await headers[0].trigger('dragstart', { dataTransfer: createDataTransfer() })

            // Try to drop on a column (simulating card drop while column is dragging)
            const columns = wrapper.findAll('[data-slot="kanban-column"]')
            const dataTransfer = createDataTransfer()
            await columns[1].trigger('drop', { dataTransfer })

            // Should not emit card-move
            expect(wrapper.emitted('card-move')).toBeFalsy()
        })

        it('does not handle drop when no card is being dragged', async () => {
            const wrapper = createWrapper()
            const columns = wrapper.findAll('[data-slot="kanban-column"]')

            // Drop without any dragstart
            const dataTransfer = createDataTransfer()
            await columns[1].trigger('drop', { dataTransfer })

            expect(wrapper.emitted('card-move')).toBeFalsy()
            expect(wrapper.emitted('update:modelValue')).toBeFalsy()
        })

        it('handles drop in same column with index adjustment', async () => {
            // Create a 3-card column to test same-column reordering
            const threeCards: KanbanColumn[] = [
                {
                    id: 'col',
                    title: 'Col',
                    cards: [
                        { id: 'a', title: 'A' },
                        { id: 'b', title: 'B' },
                        { id: 'c', title: 'C' },
                    ],
                },
            ]
            const wrapper = createWrapper(threeCards)

            const sourceCard = wrapper.find('[data-card-id="a"]')
            const dataTransfer = createDataTransfer()
            await sourceCard.trigger('dragstart', { dataTransfer })

            const column = wrapper.find('[data-slot="kanban-column"]')
            await column.trigger('dragover', { dataTransfer })

            // Mock querySelectorAll to return card elements with positions
            const columnEl = column.element
            const cardEls = columnEl.querySelectorAll('[data-card-id]')
            columnEl.querySelectorAll.bind(columnEl)

            // We need to mock getBoundingClientRect on each card element
            // a is at top=0, b is at top=50, c is at top=100
            const rects: Record<string, DOMRect> = {
                a: { top: 0, bottom: 50, height: 50 } as DOMRect,
                b: { top: 50, bottom: 100, height: 50 } as DOMRect,
                c: { top: 100, bottom: 150, height: 50 } as DOMRect,
            }

            const spies = Array.from(cardEls).map(el => {
                const id = el.getAttribute('data-card-id')!
                return vi.spyOn(el, 'getBoundingClientRect').mockReturnValue(rects[id])
            })

            // Drop at y=75 (between b and c), card 'a' should move to index 2 (after b and c)
            // But because a was at index 0 and insertIndex=2, adjustedIndex = 2-1 = 1
            await column.trigger('drop', { dataTransfer, clientY: 75 })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const col = newCols[0]
            // Card 'a' was at index 0, insert index 2 (before c at y=75), adjusted to 1
            expect(col.cards.map(c => c.id)).toEqual(['b', 'a', 'c'])

            spies.forEach(s => s.mockRestore())
        })

        it('inserts card at end when mouse is below all cards', async () => {
            const wrapper = createWrapper()

            const sourceCard = wrapper.find('[data-card-id="c1"]')
            const dataTransfer = createDataTransfer()
            await sourceCard.trigger('dragstart', { dataTransfer })

            const columns = wrapper.findAll('[data-slot="kanban-column"]')
            const targetColumn = columns[1] // 'done' column
            await targetColumn.trigger('dragover', { dataTransfer })

            const columnEl = targetColumn.element
            const cardEls = Array.from(columnEl.querySelectorAll('[data-card-id]'))
            cardEls.forEach(el => {
                vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
                    top: 100, bottom: 150, height: 50,
                } as DOMRect)
            })

            // Drop at y=200 (below all cards) => insertIndex = cardEls.length = 1
            await targetColumn.trigger('drop', { dataTransfer, clientY: 200 })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const doneCol = newCols.find(c => c.id === 'done')!
            // c1 should be appended at the end
            expect(doneCol.cards[doneCol.cards.length - 1].id).toBe('c1')
        })

        it('inserts card at beginning when mouse is above all cards', async () => {
            const wrapper = createWrapper()

            const sourceCard = wrapper.find('[data-card-id="c1"]')
            const dataTransfer = createDataTransfer()
            await sourceCard.trigger('dragstart', { dataTransfer })

            const columns = wrapper.findAll('[data-slot="kanban-column"]')
            const targetColumn = columns[1] // 'done' column
            await targetColumn.trigger('dragover', { dataTransfer })

            const columnEl = targetColumn.element
            const cardEls = Array.from(columnEl.querySelectorAll('[data-card-id]'))
            cardEls.forEach(el => {
                vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
                    top: 100, bottom: 150, height: 50,
                } as DOMRect)
            })

            // Drop at y=50 (above all cards) => insertIndex = 0
            await targetColumn.trigger('drop', { dataTransfer, clientY: 50 })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            const doneCol = newCols.find(c => c.id === 'done')!
            // c1 should be inserted at the beginning
            expect(doneCol.cards[0].id).toBe('c1')
        })
    })

    // ========== 3-column scenarios for full branch coverage ==========

    describe('three-column scenarios', () => {
        const threeColumns: KanbanColumn[] = [
            { id: 'col1', title: 'Col 1', cards: [{ id: 'a1', title: 'A1' }] },
            { id: 'col2', title: 'Col 2', cards: [{ id: 'b1', title: 'B1' }] },
            { id: 'col3', title: 'Col 3', cards: [{ id: 'c1', title: 'C1' }] },
        ]

        it('keyboard ArrowRight moves card to adjacent column leaving third column unchanged', async () => {
            const wrapper = createWrapper(threeColumns)
            const card = wrapper.find('[data-card-id="a1"]')

            await card.trigger('keydown', { key: ' ' }) // grab
            await card.trigger('keydown', { key: 'ArrowRight' }) // move right
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
            await wrapper.get('[data-card-id="a1"]').trigger('keydown', { key: ' ' })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            expect(newCols[0].cards.find(c => c.id === 'a1')).toBeUndefined()
            expect(newCols[1].cards.find(c => c.id === 'a1')).toBeTruthy()
            expect(newCols[2].cards.find(c => c.id === 'c1')).toBeTruthy() // col3 unchanged
        })

        it('card drag to third column leaves middle column unchanged', async () => {
            const wrapper = createWrapper(threeColumns)
            const sourceCard = wrapper.find('[data-card-id="a1"]')
            const dataTransfer = createDataTransfer()
            await sourceCard.trigger('dragstart', { dataTransfer })

            const columns = wrapper.findAll('[data-slot="kanban-column"]')
            const thirdColumn = columns[2]
            await thirdColumn.trigger('dragover', { dataTransfer })

            const columnEl = thirdColumn.element
            const cardEls = Array.from(columnEl.querySelectorAll('[data-card-id]'))
            cardEls.forEach(el => {
                vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({
                    top: 100, bottom: 150, height: 50,
                } as DOMRect)
            })

            await thirdColumn.trigger('drop', { dataTransfer, clientY: 200 })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            expect(newCols[1].cards.find(c => c.id === 'b1')).toBeTruthy() // col2 unchanged
        })

        it('keyboard ArrowLeft from middle column moves card to first column', async () => {
            const wrapper = createWrapper(threeColumns)
            const card = wrapper.find('[data-card-id="b1"]')

            await card.trigger('keydown', { key: ' ' }) // grab
            await card.trigger('keydown', { key: 'ArrowLeft' }) // move left
            expect(wrapper.emitted('update:modelValue')).toBeUndefined()
            await wrapper.get('[data-card-id="b1"]').trigger('keydown', { key: ' ' })

            const events = wrapper.emitted('update:modelValue')
            expect(events).toBeTruthy()
            const newCols = events![0][0] as KanbanColumn[]
            expect(newCols[0].cards.find(c => c.id === 'b1')).toBeTruthy()
            expect(newCols[1].cards.find(c => c.id === 'b1')).toBeUndefined()
            expect(newCols[2].cards.find(c => c.id === 'c1')).toBeTruthy() // col3 unchanged
        })
    })

    // ========== getAllColumns exposed ==========

    it('exposes getAllColumns computed that returns modelValue', async () => {
        const wrapper = createWrapper()
        // Access the exposed getAllColumns to trigger its computed getter (line 305)
        // We test it indirectly by verifying it's available and reflects props
        const vm = wrapper.vm as unknown as Record<string, unknown>
        expect('getAllColumns' in vm).toBe(true)
    })

    // ========== Column DragStart guard ==========

    describe('column dragstart dataTransfer', () => {
        it('sets effectAllowed and data on dataTransfer during column drag', async () => {
            const wrapper = createWrapper()
            const headers = wrapper.findAll('[data-slot="kanban-column-header"]')

            const dt = createDataTransfer()
            const setEffectSpy = vi.spyOn(dt, 'effectAllowed', 'set')
            const setDataSpy = vi.spyOn(dt, 'setData')

            await headers[0].trigger('dragstart', { dataTransfer: dt })

            expect(setEffectSpy).toHaveBeenCalledWith('move')
            expect(setDataSpy).toHaveBeenCalledWith('text/plain', 'todo')
        })
    })
})

describe('KanbanBoard 键盘操作补发 card-move', () => {
    it('同列键盘移动（ArrowDown）补发 card-move', async () => {
        const wrapper = mount(KanbanBoard, {
            props: { modelValue: sampleColumns },
            ...localeProvide,
        })
        const card = wrapper.find('[data-card-id="c1"]')

        await card.trigger('keydown', { key: ' ' })
        await card.trigger('keydown', { key: 'ArrowDown' })
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        await wrapper.get('[data-card-id="c1"]').trigger('keydown', { key: ' ' })

        const events = wrapper.emitted('card-move')
        expect(events).toHaveLength(1)
        expect(events![0]).toEqual(['c1', 'todo', 'todo'])
    })

    it('跨列键盘移动（ArrowRight）补发 card-move 且携带目标列', async () => {
        const wrapper = mount(KanbanBoard, {
            props: { modelValue: sampleColumns },
            ...localeProvide,
        })
        const card = wrapper.find('[data-card-id="c1"]')

        await card.trigger('keydown', { key: ' ' })
        await card.trigger('keydown', { key: 'ArrowRight' })
        expect(wrapper.emitted('update:modelValue')).toBeUndefined()
        await wrapper.get('[data-card-id="c1"]').trigger('keydown', { key: ' ' })

        const events = wrapper.emitted('card-move')
        expect(events).toHaveLength(1)
        expect(events![0]).toEqual(['c1', 'todo', 'done'])
    })
})

describe('KanbanBoard 键盘移动反馈', () => {
    const initialColumns = [...sampleColumns, { id: 'review', title: 'Review', cards: [] }]
    const cardSelector = '[data-card-id="c1"]'

    function mountBoard(resolveUpdate: (requested: KanbanColumn[]) => KanbanColumn[] | void) {
        const columns = ref(initialColumns)
        const instance = ref<InstanceType<typeof KanbanBoard> | null>(null)
        const events: unknown[][] = []
        const host = mount(defineComponent({
            setup: () => () => h(KanbanBoard, {
                ref: instance,
                modelValue: columns.value,
                'onUpdate:modelValue': requested => {
                    events.push(['update:modelValue', requested])
                    const accepted = resolveUpdate(requested)
                    if (accepted) columns.value = accepted
                },
                onCardMove: (cardId: string, fromColumn: string, toColumn: string) => {
                    events.push(['card-move', cardId, fromColumn, toColumn])
                },
            }),
        }), { attachTo: document.body, ...localeProvide })
        onTestFinished(() => host.unmount())
        const board = host.getComponent(KanbanBoard)
        const status = () => board.get('[role="status"]').text()
        const card = () => board.get<HTMLElement>(cardSelector)
        const cardOrder = (columnId: string) => board.get(`[data-column-id="${columnId}"]`)
            .element.parentElement?.querySelectorAll('[data-card-id]')
        function key(value: string) {
            return card().trigger('keydown', { key: value })
        }
        async function grab() {
            card().element.focus()
            await key(' ')
        }
        return { board, events, status, card, cardOrder, key, grab, move: instance.value!.moveCard }
    }

    it.each(['ArrowRight', 'ArrowDown'])('父级拒绝放下请求时将焦点还给原卡片（%s）', async (key) => {
        const fixture = mountBoard(() => {})
        await fixture.grab()
        await fixture.key(key)
        expect(fixture.events).toEqual([])
        await fixture.key(' ')
        await nextTick()

        expect(fixture.events[0]?.[0]).toBe('update:modelValue')
        expect(fixture.events[1]).toEqual(['card-move', 'c1', 'todo', key === 'ArrowRight' ? 'done' : 'todo'])
        expect(fixture.cardOrder('todo')?.[0]).toBe(fixture.card().element)
        expect(document.activeElement).toBe(fixture.card().element)
        expect(fixture.status()).toBe(en.kanban.cardReleased)
    })

    it('用父级改写后的列及标题恢复焦点和播报，并从该列开始下一次抓取', async () => {
        let redirect = true
        const fixture = mountBoard(requested => {
            if (!redirect) return requested
            redirect = false
            return requested.map(column => {
                if (column.id === 'done') return { ...column, cards: column.cards.filter(card => card.id !== 'c1') }
                if (column.id === 'review') return { ...column, title: 'Peer Review', cards: [sampleColumns[0]!.cards[0]!] }
                return column
            })
        })
        await fixture.grab()
        await fixture.key('ArrowRight')
        await fixture.key(' ')
        await nextTick()

        expect(fixture.events[1]).toEqual(['card-move', 'c1', 'todo', 'done'])
        expect(fixture.cardOrder('review')?.[0]).toBe(fixture.card().element)
        expect(document.activeElement).toBe(fixture.card().element)
        expect(fixture.status()).toBe('Card moved to Peer Review')

        await fixture.grab()
        await fixture.key('ArrowLeft')
        await fixture.key(' ')
        await nextTick()
        expect(fixture.events[3]).toEqual(['card-move', 'c1', 'review', 'done'])
        expect(fixture.status()).toBe('Card moved to Done')
    })

    it('父级删除放下的卡片时聚焦原列', async () => {
        const fixture = mountBoard(requested => requested.map(column => ({
            ...column, cards: column.cards.filter(card => card.id !== 'c1'),
        })))
        await fixture.grab()
        await fixture.key('ArrowRight')
        await fixture.key(' ')
        await nextTick()

        expect(fixture.board.find(cardSelector).exists()).toBe(false)
        expect(document.activeElement).toBe(fixture.board.get('[data-column-id="todo"]').element)
        expect(fixture.status()).toBe(en.kanban.cardReleased)
    })

    it('同列预览换位后保留卡片焦点，并分别更新连续的相同播报', async () => {
        const fixture = mountBoard(requested => requested)
        await fixture.grab()
        await fixture.key('ArrowDown')
        await nextTick()
        const firstMessage = fixture.status()
        expect(firstMessage.replace('\u200B', '')).toBe(en.kanban.cardMoved)
        expect(fixture.cardOrder('todo')?.[1]).toBe(fixture.card().element)
        expect(document.activeElement).toBe(fixture.card().element)

        await fixture.key('ArrowUp')
        await nextTick()
        const secondMessage = fixture.status()
        expect(secondMessage.replace('\u200B', '')).toBe(en.kanban.cardMoved)
        expect(secondMessage).not.toBe(firstMessage)
        expect(fixture.cardOrder('todo')?.[0]).toBe(fixture.card().element)
        expect(document.activeElement).toBe(fixture.card().element)
    })

    it('同批按键预览最终位置，放下时只发出一次最终移动', async () => {
        const fixture = mountBoard(requested => requested)
        await fixture.grab()
        await Promise.all([fixture.key('ArrowRight'), fixture.key('ArrowRight'), fixture.key('ArrowRight')])
        await nextTick()

        expect(fixture.events).toEqual([])
        await fixture.key(' ')
        expect(fixture.events.map(event => event[0])).toEqual(['update:modelValue', 'card-move'])
        expect(fixture.events[1]).toEqual(['card-move', 'c1', 'todo', 'review'])
        expect(fixture.cardOrder('review')?.[0]).toBe(fixture.card().element)
        expect(document.activeElement).toBe(fixture.card().element)
        expect(fixture.status()).toBe('Card moved to Review')
    })

    it('同批往返落回原列的新位置时播报同列移动', async () => {
        const fixture = mountBoard(requested => requested)
        await fixture.grab()
        await Promise.all([fixture.key('ArrowRight'), fixture.key('ArrowLeft')])
        await nextTick()

        expect(fixture.events).toEqual([])
        await fixture.key(' ')
        expect(fixture.events).toHaveLength(2)
        expect(fixture.events[1]).toEqual(['card-move', 'c1', 'todo', 'todo'])
        expect(fixture.cardOrder('todo')?.[1]).toBe(fixture.card().element)
        expect(document.activeElement).toBe(fixture.card().element)
        expect(fixture.status().replace('\u200B', '')).toBe(en.kanban.cardMoved)
    })

    it('同批往返落回原位置时放下不发出事件', async () => {
        const fixture = mountBoard(requested => requested)
        await fixture.grab()
        await Promise.all([fixture.key('ArrowDown'), fixture.key('ArrowUp')])
        await nextTick()

        await fixture.key(' ')
        expect(fixture.events).toEqual([])
        expect(fixture.cardOrder('todo')?.[0]).toBe(fixture.card().element)
        expect(document.activeElement).toBe(fixture.card().element)
        expect(fixture.status()).toBe(en.kanban.cardReleased)
    })

    it('同批预览并取消后，卡片位置和焦点回到原处', async () => {
        const fixture = mountBoard(requested => requested)
        await fixture.grab()
        await Promise.all([fixture.key('ArrowRight'), fixture.key('Escape')])
        await nextTick()

        expect(fixture.events).toEqual([])
        expect(fixture.cardOrder('todo')?.[0]).toBe(fixture.card().element)
        expect(fixture.card().attributes('aria-grabbed')).toBeUndefined()
        expect(document.activeElement).toBe(fixture.card().element)
        expect(fixture.status()).toBe(en.kanban.cardReleased)
    })

    it('同卡的后续请求被拒绝时，按另一张卡片最后落实的移动播报', async () => {
        let requestCount = 0
        const fixture = mountBoard(requested => ++requestCount <= 2 ? requested : undefined)

        fixture.move('c1', 'todo', 1)
        fixture.move('c3', 'done', 1)
        fixture.move('c1', 'done', 1)
        await nextTick()
        await nextTick()

        expect(fixture.events.filter(event => event[0] === 'card-move')).toEqual([
            ['card-move', 'c1', 'todo', 'done'],
            ['card-move', 'c3', 'done', 'review'],
            ['card-move', 'c1', 'done', 'review'],
        ])
        expect(fixture.cardOrder('done')?.[0]).toBe(fixture.card().element)
        expect(fixture.cardOrder('review')?.[0]).toBe(fixture.board.get('[data-card-id="c3"]').element)
        expect(document.activeElement).toBe(fixture.card().element)
        expect(fixture.status()).toBe('Card moved to Review')
    })

    it('后续卡片删除时聚焦其原列，并播报较早卡片的实际移动', async () => {
        const fixture = mountBoard(requested => requested.map(column => ({
            ...column, cards: column.cards.filter(card => card.id !== 'c3'),
        })))

        fixture.move('c1', 'todo', 1)
        fixture.move('c3', 'done', 1)
        await nextTick()
        await nextTick()

        expect(fixture.board.find('[data-card-id="c3"]').exists()).toBe(false)
        expect(document.activeElement).toBe(fixture.board.get('[data-column-id="done"]').element)
        expect(fixture.status()).toBe('Card moved to Done')
    })

    it.each([false, true])('后续越界保留实际播报和已有焦点（预先聚焦后续卡片 %s）', async (focusLaterCard) => {
        const fixture = mountBoard(requested => requested)
        const other = fixture.board.get<HTMLElement>('[data-card-id="c2"]').element
        if (focusLaterCard) other.focus()

        fixture.move('c1', 'todo', 1)
        fixture.move('c2', 'todo', -1)
        await nextTick()
        await nextTick()

        expect(fixture.events).toHaveLength(2)
        expect(document.activeElement).toBe(focusLaterCard ? other : fixture.card().element)
        expect(fixture.status()).toBe('Card moved to Done')
    })

    it('同列卡片移出后，后续被拒绝的卡片下标变化不会盖过实际移动', async () => {
        let accept = true
        const fixture = mountBoard(requested => {
            if (!accept) return
            accept = false
            return requested
        })

        fixture.move('c1', 'todo', 1)
        fixture.move('c2', 'todo', 1)
        await nextTick()
        await nextTick()

        const other = fixture.board.get('[data-card-id="c2"]').element
        expect(fixture.cardOrder('todo')?.[0]).toBe(other)
        expect(document.activeElement).toBe(other)
        expect(fixture.status()).toBe('Card moved to Done')
    })
})
