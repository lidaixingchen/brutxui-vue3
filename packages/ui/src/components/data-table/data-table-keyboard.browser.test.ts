import { afterEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { page, userEvent } from 'vitest/browser'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import DataTable from './DataTable.vue'
import type { DataTableColumn } from './types'
import '../../../dist/styles.css'

interface Row {
    id: number
    name: string
}

const rows: Row[] = [
    { id: 1, name: 'Bob' },
    { id: 2, name: 'Alice' },
]

const columns: DataTableColumn<Row>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', sortable: true, filterType: 'text' },
]

const layouts = [
    { name: 'native table', virtualScroll: undefined },
    { name: 'virtual table', virtualScroll: { enabled: true, rowHeight: 40 } },
] as const
const gridLayouts = [...layouts, { name: 'sticky table', stickyHeader: true, virtualScroll: undefined }] as const
const LAYOUT_TOLERANCE_PX = 1

const keys = [
    { name: 'Enter', input: '{Enter}' },
    { name: 'Space', input: '{Space}' },
] as const

let unmount: (() => void) | null = null

afterEach(() => {
    unmount?.()
    unmount = null
})

async function tabFromTableHost(root: Element) {
    const host = root.parentElement!
    host.tabIndex = -1
    host.focus()
    await userEvent.tab()
}

function mountDataTable(layout: (typeof layouts)[number], onSort: (column: string, direction: 'asc' | 'desc' | null) => void) {
    const wrapper = mount(DataTable, {
        props: {
            data: rows,
            columns: layout.virtualScroll ? columns.map((column) => ({ ...column, width: 120 })) : columns,
            rowKey: 'id',
            sortable: true,
            filterable: true,
            virtualScroll: layout.virtualScroll,
            onSort,
        },
    })
    unmount = wrapper.unmount
    return wrapper
}

it.each(gridLayouts)('$name 的分页与展开箭头跟随局部方向，到达末页时接续键盘焦点', async ({ name: _, ...layout }) => {
    const wrapper = mount(DataTable, { props: {
        ...layout, data: rows, rowKey: 'id', expandable: true, paginated: true, defaultPageSize: 1,
        columns: [{ id: 'name', header: '姓名', accessorKey: 'name', width: 180 }],
    } })
    unmount = wrapper.unmount
    const root = wrapper.element as HTMLElement
    const icons = () => [...root.querySelectorAll('nav button:not([role="combobox"]) svg')]
        .map(icon => getComputedStyle(icon).rotate)
    const branch = () => root.querySelector('[role="grid"] button[aria-expanded="false"] svg')!
    root.dir = 'rtl'
    await expect.poll(icons).toEqual(Array(4).fill('180deg'))
    await expect.poll(() => getComputedStyle(branch()).rotate).toBe('180deg')
    const pager = page.getByRole('navigation')
    const next = pager.getByRole('button', { name: '下一页' }).element() as HTMLButtonElement
    const previous = pager.getByRole('button', { name: '上一页' }).element()
    next.focus()
    await userEvent.keyboard('{Enter}')
    expect(next.disabled).toBe(true)
    expect(document.activeElement).toBe(previous)
    root.dir = 'ltr'
    await expect.poll(icons).toEqual(Array(4).fill('none'))
    await expect.poll(() => getComputedStyle(branch()).rotate).toBe('none')
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(next)
})

it.each(gridLayouts)('在 $name 中用方向键移动，并到达网格首尾', async (layout) => {
    const navigationRows = Array.from({ length: 50 }, (_, index) => ({ id: index + 1, name: `记录 ${index + 1}` }))
    const wrapper = mount(defineComponent(() => () => h(DataTable<Row>, {
        data: navigationRows,
        columns: [
            { id: 'id', header: '编号', accessorKey: 'id', width: 100, sortable: true },
            { id: 'name', header: '名称', accessorKey: 'name', width: 200, sortable: false },
        ],
        rowKey: 'id',
        sortable: true,
        stickyHeader: 'stickyHeader' in layout && layout.stickyHeader,
        virtualScroll: layout.virtualScroll,
    }, {
        'cell-name': ({ row }: { row: Row }) => h('input', { 'aria-label': row.name, value: row.name }),
    })))
    unmount = wrapper.unmount

    const grid = page.getByRole('grid')
    const firstHeader = grid.getByRole('columnheader', { name: '编号' })
    const nameHeader = grid.getByRole('columnheader', { name: '名称' })
    const idCell = (id: number) => grid.getByRole('gridcell', { name: String(id), exact: true })
    const editor = grid.getByRole('textbox', { name: '记录 1', exact: true })
    await tabFromTableHost(wrapper.element)
    await expect.element(firstHeader).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(nameHeader).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(editor).not.toHaveFocus()
    await expect.poll(() => document.activeElement?.getAttribute('role')).toBe('gridcell')
    await userEvent.keyboard('{Home}')
    await expect.element(idCell(1)).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    await expect.element(firstHeader).toHaveFocus()
    await userEvent.keyboard('{Control>}{End}{/Control}')
    const lastEditor = grid.getByRole('textbox', { name: '记录 50', exact: true })
    await expect.element(lastEditor).toBeInTheDocument()
    expect(document.activeElement).toBe(lastEditor.element().closest('[role="gridcell"]'))
    await userEvent.keyboard('{Control>}{Home}{/Control}')
    await expect.element(firstHeader).toHaveFocus()
    await expect.element(editor).toBeInTheDocument()
    await userEvent.tab()
    await expect.element(editor).toHaveFocus()
    await userEvent.keyboard('{End}{ArrowLeft}{ArrowDown}')
    await expect.element(editor).toHaveFocus()
})

function mountFilterTable(
    layout: { stickyHeader?: boolean; virtualScroll?: (typeof layouts)[number]['virtualScroll'] },
    containerWidth: number,
    columnWidth: number,
    direction = 'ltr',
) {
    const wrapper = mount(defineComponent(() => () => h('div', {
        style: { width: `${containerWidth}px`, direction },
    }, h(DataTable<Row>, {
        ...layout, data: rows, rowKey: 'id', selectable: true, filterable: true, sortable: true,
        columns: [
            { id: 'id', header: '编号', accessorKey: 'id', width: columnWidth, minWidth: columnWidth },
            { id: 'name', header: '姓名', accessorKey: 'name', width: columnWidth, minWidth: columnWidth, filterType: 'text' },
        ],
    }))))
    unmount = wrapper.unmount
}

it.each(gridLayouts)('$name 打开筛选时让整个表头避开固定列和视口边缘', async ({ name: _, ...layout }) => {
    const columnWidth = 144
    const containerWidth = 220
    mountFilterTable(layout, containerWidth, columnWidth)
    const grid = page.getByRole('grid')
    const filter = grid.getByRole('button', { name: '筛选 姓名' })
    await expect.element(filter).toBeInTheDocument()
    const button = filter.element()
    const header = button.closest<HTMLElement>('[role="columnheader"]')!
    const viewport = grid.element().getBoundingClientRect()
    const body = grid.element().querySelector<HTMLElement>('[data-table-horizontal-scroll]')!
    await expect.poll(() => body.scrollWidth).toBeGreaterThan(body.clientWidth)
    body.scrollLeft += button.getBoundingClientRect().right - viewport.right + LAYOUT_TOLERANCE_PX
    await expect.poll(() => button.getBoundingClientRect().right).toBeLessThanOrEqual(viewport.right)
    expect(header.getBoundingClientRect().right).toBeGreaterThan(viewport.right)
    await userEvent.click(filter)
    await expect.element(page.getByRole('dialog')).toBeVisible()
    await expect.poll(() => header.getBoundingClientRect().right).toBeLessThanOrEqual(viewport.right + LAYOUT_TOLERANCE_PX)
    const selection = grid.getByRole('columnheader').first().element()
    expect(header.getBoundingClientRect().left).toBeGreaterThanOrEqual(selection.getBoundingClientRect().right - LAYOUT_TOLERANCE_PX)
    await userEvent.keyboard('{Escape}')
    await expect.element(filter).toHaveFocus()
})

it.each(gridLayouts)('$name 选择列在紧凑布局为第一列留出阅读空间', async ({ name: _, ...layout }) => {
    const compactWidth = '10rem'
    const wideWidth = '32rem'
    const columnWidth = 112
    const width = ref(compactWidth)
    const wrapper = mount(defineComponent(() => () => h('div', { style: { width: width.value } }, h(DataTable<Row>, {
        ...layout, data: rows, rowKey: 'id', selectable: true,
        columns: [
            { id: 'name', header: '姓名', accessorKey: 'name', width: columnWidth, minWidth: columnWidth },
            { id: 'id', header: '编号', accessorKey: 'id', width: columnWidth, minWidth: columnWidth },
        ],
    }))))
    unmount = wrapper.unmount
    const grid = page.getByRole('grid')
    const first = grid.getByRole('gridcell', { name: 'Bob' })
    await expect.element(first).toBeVisible()
    const control = grid.getByRole('checkbox').first().element()
    const controlBounds = () => control.closest('[role="columnheader"]')!.getBoundingClientRect()
    await expect.poll(() => first.element().getBoundingClientRect().right)
        .toBeLessThanOrEqual(grid.element().getBoundingClientRect().right + LAYOUT_TOLERANCE_PX)
    const compact = controlBounds().width
    expect(compact).toBeGreaterThan(control.getBoundingClientRect().width)
    expect(isCellCenterExposed(control)).toBe(true)
    width.value = wideWidth
    await expect.poll(() => controlBounds().width).toBeGreaterThan(compact)
    expect(isCellCenterExposed(control)).toBe(true)
})

it.each(gridLayouts)('$name 窄栏为中间列留出可操作空间，变宽后恢复固定列', async ({ name: _, ...layout }) => {
    const columnWidth = 120
    const narrowWidth = columnWidth * 2
    const width = ref(narrowWidth)
    const wrapper = mount(defineComponent(() => () => h('div', {
        style: { width: `${width.value}px` },
    }, h(DataTable<Row>, {
        ...layout, data: rows, rowKey: 'id',
        columns: [
            { id: 'left', header: '左', accessorKey: 'id', width: columnWidth, minWidth: columnWidth, fixed: 'left' },
            { id: 'name', header: '名', accessorKey: 'name', width: columnWidth, minWidth: columnWidth },
            { id: 'right', header: '右', accessorKey: 'id', width: columnWidth, minWidth: columnWidth, fixed: 'right' },
        ],
    }))))
    unmount = wrapper.unmount
    const grid = page.getByRole('grid')
    const first = grid.getByRole('columnheader', { name: '左' })
    const name = grid.getByRole('columnheader', { name: '名' })
    const cell = grid.getByRole('gridcell', { name: 'Bob' })
    await expect.element(first).toBeVisible()
    const pinning = () => getComputedStyle(first.element()).position
    await expect.poll(pinning).toBe('static')
    first.element().focus()
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(name).toHaveFocus()
    expect(isCellCenterExposed(name.element())).toBe(true)
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(cell).toHaveFocus()
    expect(isCellCenterExposed(cell.element())).toBe(true)

    width.value += columnWidth
    await expect.poll(pinning).toBe('sticky')
    width.value = columnWidth + columnWidth / 2
    await expect.poll(pinning).toBe('static')
    await expect.element(cell).toHaveFocus()
    await expect.poll(() => {
        const viewport = grid.element().getBoundingClientRect()
        const bounds = cell.element().getBoundingClientRect()
        return bounds.left >= viewport.left && bounds.right <= viewport.right
    }).toBe(true)
})

function isCellCenterExposed(target: Element) {
    const bounds = target.getBoundingClientRect()
    const hit = document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2)
    return target.contains(hit)
}

it.each(gridLayouts)('$name 在固定列之间始终露出方向键抵达的单元格', async (layout) => {
    const width = 100
    const visibleColumns = 3
    const wrapper = mount(defineComponent(() => () => h('div', {
        style: { width: `${width * visibleColumns}px` },
    }, h(DataTable<Row>, {
        data: rows, rowKey: 'id',
        columns: [
            { id: 'left', header: '左', accessorKey: 'id', width, minWidth: width, fixed: 'left' },
            { id: 'name', header: '名', accessorKey: 'name', width, minWidth: width },
            { id: 'id', header: '号', accessorKey: 'id', width, minWidth: width },
            { id: 'right', header: '右', accessorKey: 'name', width, minWidth: width, fixed: 'right' },
        ],
        stickyHeader: 'stickyHeader' in layout && layout.stickyHeader,
        virtualScroll: layout.virtualScroll,
    }))))
    unmount = wrapper.unmount
    const grid = page.getByRole('grid')
    const first = grid.getByRole('columnheader', { name: '左' })
    await expect.element(first).toBeVisible()
    first.element().focus()
    await userEvent.keyboard('{ArrowRight}{ArrowRight}')
    await expect.element(grid.getByRole('columnheader', { name: '号' })).toHaveFocus()
    expect(isCellCenterExposed(document.activeElement!)).toBe(true)
    await userEvent.keyboard('{ArrowDown}{ArrowLeft}')
    await expect.poll(() => document.activeElement?.textContent).toContain('Bob')
    expect(isCellCenterExposed(document.activeElement!)).toBe(true)
})

it.each(['ltr', 'rtl'])('%s 超宽筛选列优先展示名称和按钮', async direction => {
    const columnWidth = 320
    const containerWidth = 204
    mountFilterTable({}, containerWidth, columnWidth, direction)
    const grid = page.getByRole('grid')
    const filter = grid.getByRole('button', { name: '筛选 姓名' })
    const header = grid.getByRole('columnheader', { name: '姓名', exact: true })
    const selection = grid.getByRole('columnheader').first()
    await expect.element(filter).toBeInTheDocument()
    header.element().focus()
    await userEvent.tab()
    await expect.element(filter).toHaveFocus()
    await expect.poll(() => {
        const control = selection.element().getBoundingClientRect()
        const column = header.element().getBoundingClientRect()
        const exposed = direction === 'rtl' ? control.left - column.right : column.left - control.right
        return Math.abs(exposed)
    }).toBeLessThanOrEqual(LAYOUT_TOLERANCE_PX)
    expect(isCellCenterExposed(filter.element())).toBe(true)
})

it.each(['ArrowLeft', 'ArrowUp'])('虚拟行挂载期间接续 %s 定位单元格', async key => {
    const rowCount = 50
    const data = Array.from({ length: rowCount }, (_, index) => ({ id: index + 1, name: `记录 ${index + 1}` }))
    const wrapper = mount(DataTable, { props: {
        data, rowKey: 'id', virtualScroll: { enabled: true, rowHeight: 40 },
        columns: [
            { id: 'id', header: '编号', accessorKey: 'id', width: 100 },
            { id: 'name', header: '名称', accessorKey: 'name', width: 100 },
        ],
    } })
    unmount = wrapper.unmount
    await expect.element(page.getByRole('gridcell', { name: data[0]!.name, exact: true })).toBeVisible()
    const header = page.getByRole('columnheader', { name: '编号' }).element()
    header.focus()
    const target = key === 'ArrowLeft' ? String(rowCount) : data.at(-2)!.name
    const cell = page.getByRole('gridcell', { name: target, exact: true })
    expect(cell.elements()).toHaveLength(0)
    for (const input of [{ key: 'End', ctrlKey: true }, { key }]) {
        const event = new KeyboardEvent('keydown', { ...input, bubbles: true, cancelable: true })
        document.activeElement!.dispatchEvent(event)
        expect(event.defaultPrevented).toBe(true)
    }
    await expect.element(cell).toHaveFocus()
})

it.each(gridLayouts)('$name 从右向左滚动时保留行首操作列和两侧固定列的顺序', async ({ name: _, ...layout }) => {
    const width = 96
    const viewportColumns = 6
    const controlCount = 2
    const fixedCount = 2
    const ids = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']
    const wrapper = mount(defineComponent(() => () => h('div', {
        style: { direction: 'rtl', width: `${width * viewportColumns}px` },
    }, h(DataTable<Row>, {
        ...layout, data: rows, rowKey: 'id', expandable: true, selectable: true,
        columns: ids.map<DataTableColumn<Row>>((id, index) => ({
            id, header: id, accessorKey: 'name', width, minWidth: width,
            fixed: index < fixedCount ? 'right' : index >= ids.length - fixedCount ? 'left' : undefined,
        })),
    }))))
    unmount = wrapper.unmount
    const grid = wrapper.element.querySelector<HTMLElement>('[role="grid"]')!
    const viewport = grid.querySelector<HTMLElement>('[data-table-horizontal-scroll]')!
    await expect.poll(() => viewport.scrollWidth).toBeGreaterThan(viewport.clientWidth)
    viewport.scrollLeft = (viewport.clientWidth - viewport.scrollWidth) / 2
    await expect.poll(() => viewport.scrollLeft).toBeLessThan(0)
    const row = viewport.querySelector('[role="gridcell"]')!.parentElement!
    const cells = [...row.querySelectorAll('[role="gridcell"]')]
    const leading = cells.slice(0, controlCount + fixedCount)
    const trailing = cells.slice(-fixedCount).reverse()
    const gaps = (group: Element[], edge: 'left' | 'right') => {
        let boundary = grid.getBoundingClientRect()[edge]
        return group.map(cell => {
            const bounds = cell.getBoundingClientRect()
            const gap = Math.abs(bounds[edge] - boundary)
            boundary = edge === 'left' ? bounds.right : bounds.left
            return gap
        })
    }
    expect(cells).toHaveLength(ids.length + controlCount)
    await expect.poll(() => Math.max(...gaps(leading, 'right'), ...gaps(trailing, 'left'))).toBeLessThanOrEqual(LAYOUT_TOLERANCE_PX)
})

it.each(gridLayouts)('$name 经过展开区后保留原列', async (layout) => {
    const wrapper = mount(defineComponent(() => () => h(DataTable<Row>, {
        data: rows, rowKey: 'id', expandable: true, expandRowKeys: new Set([rows[0]!.id]),
        columns: [
            { id: 'id', header: '编号', accessorKey: 'id', width: 100 },
            { id: 'name', header: '名称', accessorKey: 'name', width: 200 },
        ],
        stickyHeader: 'stickyHeader' in layout && layout.stickyHeader,
        virtualScroll: layout.virtualScroll,
    }, { 'expanded-row': () => '详情' })))
    unmount = wrapper.unmount
    const grid = page.getByRole('grid')
    const start = grid.getByRole('gridcell', { name: 'Bob' })
    await expect.element(start).toBeVisible()
    start.element().focus()
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(grid.getByRole('gridcell', { name: '详情' })).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement?.textContent).toContain('Alice')
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    await expect.element(start).toHaveFocus()
})

it('水平跳过合并单元格覆盖的位置，纵向沿列越过跨行单元格', async () => {
    const data = [
        { id: 1, name: 'Alpha', badge: 'A' },
        { id: 2, name: 'Beta', badge: 'B' },
        { id: 3, name: 'Gamma', badge: 'C' },
    ]
    const wrapper = mount(defineComponent(() => () => h(DataTable<(typeof data)[number]>, {
        data,
        columns: [
            { id: 'id', header: '编号', accessorKey: 'id' },
            { id: 'name', header: '名称', accessorKey: 'name' },
            { id: 'badge', header: '标记', accessorKey: 'badge' },
        ],
        rowKey: 'id',
        spanMethod: ({ rowIndex, columnIndex }) => {
            if (rowIndex === 0 && columnIndex === 0) return [2, 2]
            if (rowIndex < 2 && columnIndex < 2) return [0, 0]
            return undefined
        },
    })))
    unmount = wrapper.unmount

    const grid = page.getByRole('grid')
    const header = grid.getByRole('columnheader', { name: '编号' })
    const firstCell = grid.getByRole('gridcell', { name: '1', exact: true })
    const firstBadge = grid.getByRole('gridcell', { name: 'A', exact: true })
    const lastCell = grid.getByRole('gridcell', { name: '3', exact: true })
    await tabFromTableHost(wrapper.element)
    await expect.element(header).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect.element(firstCell).toHaveFocus()
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(firstBadge).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}{ArrowDown}')
    await expect.element(lastCell).toHaveFocus()
    await userEvent.keyboard('{ArrowUp}')
    await expect.element(firstCell).toHaveFocus()
    const secondBadge = grid.getByRole('gridcell', { name: 'B', exact: true })
    secondBadge.element().focus()
    await userEvent.keyboard('{ArrowLeft}')
    expect(document.activeElement === firstCell.element()).toBe(true)
    await userEvent.keyboard('{ArrowRight}')
    await expect.element(secondBadge).toHaveFocus()
    await userEvent.keyboard('{Home}')
    await expect.element(firstCell).toHaveFocus()
})

describe.each(layouts)('DataTable $name keyboard interactions', (layout) => {
    it('routes SVG clicks and keyboard activation to the cell button and activates the row separately', async () => {
        const rowEvents: Row[] = []
        let buttonClicks = 0
        const wrapper = mount(defineComponent({
            setup: () => () => h(DataTable<Row>, {
                data: rows,
                columns: [
                    { id: 'id', header: 'ID', accessorKey: 'id', width: 80 },
                    ...columns.map((column) => ({ ...column, width: 120 })),
                ],
                rowKey: 'id',
                rowClickable: true,
                virtualScroll: layout.virtualScroll,
                onRowClick: (row: Row) => rowEvents.push(row),
            }, {
                'cell-name': () => h(Button, {
                    'aria-label': 'Open row action',
                    onClick: () => { buttonClicks += 1 },
                }, () => h('svg', { width: 16, height: 16, viewBox: '0 0 16 16' }, [
                    h('path', { d: 'M0 0 H16 V16 H0 Z' }),
                ])),
            }),
        }))
        unmount = wrapper.unmount
        const getButton = () => wrapper.element.querySelector<HTMLButtonElement>('button[aria-label="Open row action"]')
        await expect.poll(getButton).not.toBeNull()
        const button = getButton()!

        await userEvent.click(button.querySelector('path')!)
        expect(buttonClicks).toBe(1)
        expect(rowEvents).toEqual([])

        button.focus()
        await userEvent.keyboard('{Enter}')
        expect(buttonClicks).toBe(2)
        expect(rowEvents).toEqual([])

        const row = button.closest<HTMLElement>('[role="row"]')!
        await userEvent.click(row.querySelector('[role="gridcell"]')!)
        expect(rowEvents).toEqual([rows[0]])

        row.focus()
        await userEvent.keyboard('{Enter}')
        expect(rowEvents).toEqual([rows[0], rows[0]])
        expect(buttonClicks).toBe(2)
    })

    it.each(keys)('opens the filter with $name without sorting', async ({ input }) => {
        const sortEvents: Array<[string, 'asc' | 'desc' | null]> = []
        const wrapper = mountDataTable(layout, (column, direction) => sortEvents.push([column, direction]))
        const filterButton = wrapper.element.querySelector<HTMLButtonElement>('[aria-label="筛选 Name"]')
        expect(filterButton).not.toBeNull()

        filterButton!.focus()
        expect(document.activeElement).toBe(filterButton)
        await userEvent.keyboard(input)
        await nextTick()

        expect(filterButton!.getAttribute('aria-expanded')).toBe('true')
        expect(sortEvents).toEqual([])
        expect(wrapper.element.querySelector('[aria-sort]')).toBeNull()
    })

    it.each(keys)('sorts when the header itself is focused and receives $name', async ({ input }) => {
        const sortEvents: Array<[string, 'asc' | 'desc' | null]> = []
        const wrapper = mountDataTable(layout, (column, direction) => sortEvents.push([column, direction]))
        const header = wrapper.element.querySelector<HTMLElement>('[role="columnheader"][aria-label="Name"][tabindex="0"]')
        expect(header).not.toBeNull()

        header!.focus()
        expect(document.activeElement).toBe(header)
        await userEvent.keyboard(input)
        await nextTick()

        expect(sortEvents).toEqual([['name', 'asc']])
        expect(header!.getAttribute('aria-sort')).toBe('ascending')
    })

    it('updates keyboard availability, heading direction and visible row order when sorting is switched', async () => {
        const sortable = ref(true)
        const sortEvents: Array<[string, 'asc' | 'desc' | null]> = []
        const wrapper = mount(defineComponent({
            setup: () => () => h(DataTable<Row>, {
                data: rows,
                columns: columns.map((column) => ({ ...column, width: 120 })),
                rowKey: 'id',
                sortable: sortable.value,
                virtualScroll: layout.virtualScroll,
                onSort: (column, direction) => sortEvents.push([column, direction]),
            }),
        }))
        unmount = wrapper.unmount
        const header = wrapper.element.querySelector<HTMLElement>('[role="columnheader"][aria-label="Name"][tabindex="0"]')!
        const visibleRows = () => Array.from(
            wrapper.element.querySelectorAll('tbody td, [role="rowgroup"] [role="gridcell"]'),
            (cell) => cell.textContent?.trim(),
        )

        await expect.poll(visibleRows).toEqual(['Bob', 'Alice'])
        header.focus()
        await userEvent.keyboard('{Enter}')
        await expect.poll(visibleRows).toEqual(['Alice', 'Bob'])
        expect(header.getAttribute('aria-sort')).toBe('ascending')

        sortable.value = false
        await nextTick()
        await expect.poll(visibleRows).toEqual(['Bob', 'Alice'])
        expect(header.getAttribute('aria-sort')).toBeNull()
        expect(header.getAttribute('tabindex')).toBe('0')

        sortable.value = true
        await nextTick()
        await expect.poll(visibleRows).toEqual(['Alice', 'Bob'])
        expect(header.getAttribute('aria-sort')).toBe('ascending')
        expect(header.getAttribute('tabindex')).toBe('0')
        expect(sortEvents).toEqual([['name', 'asc']])
    })
})
