import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref, shallowRef } from 'vue'
import { mount } from '@/test/browser-mount'
import { recordResizeObserverErrors } from '@/test/resize-observer-errors'
import DataTable from './DataTable.vue'
import type { DataTableColumn } from './types'
import '../../../dist/styles.css'

const REGULAR_HEIGHT = 40
const TALL_HEIGHT = 108
const EXPANSION_HEIGHT = 74
const PAGE_SIZE = 3
const COLUMN_WIDTH = 200
const LAYOUT_TOLERANCE = 1
const SCROLL_ROW_COUNT = 50
const MIDDLE_SCROLL_TOP = 740

interface Row {
    id: number
    height: number
}

const rows: Row[] = [
    { id: 1, height: TALL_HEIGHT },
    { id: 2, height: REGULAR_HEIGHT },
    { id: 3, height: REGULAR_HEIGHT },
    { id: 4, height: REGULAR_HEIGHT },
    { id: 5, height: TALL_HEIGHT },
    { id: 6, height: REGULAR_HEIGHT },
]
const columns: DataTableColumn<Row>[] = [{ id: 'id', header: 'ID', accessorKey: 'id', width: COLUMN_WIDTH }]

async function settleLayout() {
    await nextTick()
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
}

const CellDraft = defineComponent({
    props: { id: { type: Number, required: true }, height: { type: Number, required: true } },
    setup(props) {
        const initialId = props.id
        const draft = ref('')
        return () => h('input', {
            'data-row-id': props.id,
            'data-initial-id': initialId,
            style: { height: `${props.height}px` },
            value: draft.value,
            onInput: (event: Event) => { draft.value = (event.target as HTMLInputElement).value },
        })
    },
})

interface TableControls {
    expand: {
        toggleRow: (row: Row) => void
        isRowExpanded: (row: Row) => boolean
    }
    pagination: { goToPage: (page: number) => void }
}

let table: ReturnType<typeof mount> | undefined

afterEach(() => {
    table?.unmount()
})

function mountTable(virtual: boolean, options: { expandedKeys?: Set<number>; data?: Row[]; paginated?: boolean } = {}) {
    const { expandedKeys: initialExpandedKeys, data: initialRows = rows, paginated = true } = options
    const data = ref(initialRows)
    const expandedKeys = ref(initialExpandedKeys)
    const proposals: [number, boolean][] = []
    const instance = shallowRef<TableControls>()
    table = mount(defineComponent({
        setup: () => () => h(DataTable<Row>, {
            ref: (value: unknown) => { instance.value = value as TableControls },
            data: data.value,
            columns,
            rowKey: 'id',
            paginated,
            pageSize: PAGE_SIZE,
            virtualScroll: virtual ? { enabled: true, rowHeight: 'auto' } : undefined,
            expandable: initialExpandedKeys !== undefined,
            expandRowKeys: expandedKeys.value,
            'onExpand-change': (row: Row, expanded: boolean) => proposals.push([row.id, expanded]),
        }, {
            'cell-id': ({ row }: { row: Row }) => h(CellDraft, row),
            'expanded-row': ({ row }: { row: Row }) => h('div', {
                'data-expanded-id': row.id,
                style: { height: `${EXPANSION_HEIGHT}px` },
            }),
        }),
    }))
    const root = table.element
    const inputFor = (id: number) => root.querySelector<HTMLInputElement>(`[data-row-id="${id}"]`)
    const expandedId = () => root.querySelector<HTMLElement>('[data-expanded-id]')?.dataset.expandedId
    const toggleFor = (id: number) => inputFor(id)!.closest('[role="row"]')!.querySelector<HTMLButtonElement>('button')!
    const virtualItem = (id: number) => inputFor(id)!.closest<HTMLElement>('[data-index]')!
    const waitForLayout = (ids: number[]) => expect.poll(() => {
        const items = ids.map(virtualItem)
        return items.every((item, index) => index === 0
            || Math.abs(item.getBoundingClientRect().top - items[index - 1].getBoundingClientRect().bottom) <= LAYOUT_TOLERANCE)
    }).toBe(true)

    return { root, data, expandedKeys, proposals, instance, inputFor, expandedId, toggleFor, virtualItem, waitForLayout }
}

describe('DataTable row identity', () => {
    it.each([undefined, REGULAR_HEIGHT, 'auto'] as const)('虚拟行按内容高度排布，行高设置为 %s', async rowHeight => {
        const height = ref(TALL_HEIGHT)
        const errors = recordResizeObserverErrors()
        table = mount(defineComponent(() => () => h(DataTable<Row>, {
            columns, data: rows, rowKey: 'id',
            virtualScroll: { enabled: true, rowHeight },
        }, {
            'cell-id': () => h('div', { style: { height: `${height.value}px` } }),
        })))
        const root = table.element
        const separated = () => {
            const data = Array.from(root.querySelectorAll('[data-table-row-key]'))
            return data.length > 1 && data.slice(1).every((row, index) =>
                row.getBoundingClientRect().top + LAYOUT_TOLERANCE >= data[index].getBoundingClientRect().bottom)
        }
        await expect.poll(separated).toBe(true)
        height.value += EXPANSION_HEIGHT
        await settleLayout()
        await expect.poll(separated).toBe(true)
        expect(errors).toEqual([])
    })

    it.each([false, true])('详情行展开后按数据顺序交替着色，虚拟滚动为 %s', async virtual => {
        const { expandedKeys, expandedId, inputFor } = mountTable(virtual, { expandedKeys: new Set() })
        const [first, second, third] = rows
        await expect.poll(() => inputFor(first.id)).not.toBeNull()
        const color = (row: Row) => getComputedStyle(inputFor(row.id)!.closest('[role="row"]')!).backgroundColor
        const alternating = () => color(first) === color(third) && color(first) !== color(second)
        await expect.poll(alternating).toBe(true)
        expandedKeys.value = new Set([first.id])
        await expect.poll(expandedId).toBe(String(first.id))
        await settleLayout()
        await expect.poll(alternating).toBe(true)
    })

    it.each([{ name: 'native', virtual: false }, { name: 'virtual', virtual: true }])(
        'keeps draft state with its row in $name layout',
        async ({ virtual }) => {
            const { data, inputFor, instance, waitForLayout } = mountTable(virtual)
            const [first, second, third, nextPageFirst, nextPageSecond, nextPageThird] = rows
            await expect.poll(() => inputFor(first.id)).not.toBeNull()
            const original = inputFor(first.id)!
            const draft = 'draft for first row'
            original.value = draft
            original.dispatchEvent(new Event('input', { bubbles: true }))

            data.value = [second, first, ...rows.slice(2)]
            await nextTick()
            expect(inputFor(first.id)).toBe(original)
            expect(inputFor(first.id)?.value).toBe(draft)
            expect(inputFor(second.id)?.value).toBe('')
            if (virtual) await waitForLayout([second.id, first.id, third.id])

            const replacement = { id: 7, height: REGULAR_HEIGHT }
            data.value = [second, replacement, ...rows.slice(2)]
            await nextTick()
            expect(inputFor(first.id)).toBeNull()
            expect(inputFor(replacement.id)?.dataset.initialId).toBe(String(replacement.id))
            expect(inputFor(replacement.id)?.value).toBe('')
            if (virtual) await waitForLayout([second.id, replacement.id, third.id])

            instance.value!.pagination.goToPage(2)
            await nextTick()
            expect(inputFor(second.id)).toBeNull()
            expect(inputFor(nextPageFirst.id)?.dataset.initialId).toBe(String(nextPageFirst.id))
            if (virtual) await waitForLayout([nextPageFirst.id, nextPageSecond.id, nextPageThird.id])
        },
    )

    it('measures confirmed expansion and keeps rejected requests out of the virtual row layout', async () => {
        const [first, second, third] = rows
        const { root, expandedKeys, proposals, instance, inputFor, expandedId, toggleFor, virtualItem, waitForLayout } =
            mountTable(true, { expandedKeys: new Set([first.id]) })
        const grid = root.querySelector('[role="grid"]')
        const rowIndexes = () => Array.from(
            root.querySelectorAll('[role="row"][aria-rowindex]'),
            row => Number(row.getAttribute('aria-rowindex')),
        )

        await expect.poll(() => expandedId()).toBe(String(first.id))
        await waitForLayout([first.id, second.id, third.id])
        expect(grid?.getAttribute('aria-rowcount')).toBe(String(PAGE_SIZE + 2))
        expect(rowIndexes()).toEqual([1, 2, 3, 4, 5])
        expect(inputFor(second.id)?.closest('[role="row"]')?.getAttribute('aria-rowindex')).toBe('4')
        const expandedHeight = virtualItem(first.id).offsetHeight
        toggleFor(first.id).click()
        await nextTick()
        expect(proposals).toEqual([[first.id, false]])
        expect(expandedId()).toBe(String(first.id))
        expect(virtualItem(first.id).offsetHeight).toBe(expandedHeight)
        expect(toggleFor(first.id).getAttribute('aria-expanded')).toBe('true')

        instance.value!.expand.toggleRow(second)
        await nextTick()
        expect(proposals).toEqual([[first.id, false], [second.id, true]])
        expect(instance.value!.expand.isRowExpanded(second)).toBe(false)

        expandedKeys.value = new Set([second.id])
        await expect.poll(() => expandedId()).toBe(String(second.id))
        await waitForLayout([first.id, second.id, third.id])
        expect(instance.value!.expand.isRowExpanded(first)).toBe(false)
        expect(instance.value!.expand.isRowExpanded(second)).toBe(true)
        expect(rowIndexes()).toEqual([1, 2, 3, 4, 5])
        expect(inputFor(second.id)?.closest('[role="row"]')?.getAttribute('aria-rowindex')).toBe('3')
        expect(virtualItem(first.id).offsetHeight).toBeLessThan(expandedHeight)
    })

    it('updates measured row positions without a ResizeObserver loop when the parent switches expansion', async () => {
        const [first, second, third] = rows
        const { expandedKeys, expandedId, virtualItem, waitForLayout } = mountTable(true, { expandedKeys: new Set([first.id]) })
        await expect.poll(() => expandedId()).toBe(String(first.id))
        await waitForLayout([first.id, second.id, third.id])
        const initialHeight = virtualItem(first.id).offsetHeight

        const resizeObserverErrors = recordResizeObserverErrors()
        for (const row of [second, first, second]) {
            expandedKeys.value = new Set([row.id])
            await expect.poll(() => expandedId()).toBe(String(row.id))
            await waitForLayout([first.id, second.id, third.id])
            await settleLayout()
        }
        expect(virtualItem(first.id).offsetHeight).toBeLessThan(initialHeight)
        expect(resizeObserverErrors).toEqual([])
    })

    it('retains the first visible row and offset when confirming expansion outside the mounted window', async () => {
        const longRows = Array.from({ length: SCROLL_ROW_COUNT }, (_, index) => ({ id: index, height: TALL_HEIGHT }))
        const lastRow = longRows.at(-1)!
        const { root, expandedKeys, inputFor } = mountTable(true, { expandedKeys: new Set(), data: longRows, paginated: false })
        const body = root.querySelector<HTMLElement>('[data-table-horizontal-scroll][role="rowgroup"]')!
        const readScroll = () => {
            const viewportTop = body.getBoundingClientRect().top
            const firstVisible = Array.from(body.querySelectorAll<HTMLElement>('[data-index]'))
                .find(item => item.getBoundingClientRect().bottom > viewportTop)
            return {
                scrollTop: body.scrollTop,
                firstIndex: Number(firstVisible?.dataset.index),
                offset: (firstVisible?.getBoundingClientRect().top ?? 0) - viewportTop,
            }
        }
        await expect.poll(() => inputFor(longRows[0].id)).not.toBeNull()
        body.scrollTop = MIDDLE_SCROLL_TOP
        await expect.poll(() => readScroll().firstIndex).toBeGreaterThan(0)
        await settleLayout()
        const before = readScroll()
        expect(inputFor(lastRow.id)).toBeNull()

        expandedKeys.value = new Set([lastRow.id])
        await settleLayout()
        expect(readScroll()).toEqual(before)
        expandedKeys.value = new Set()
        await settleLayout()
        expect(readScroll()).toEqual(before)
    })
})
