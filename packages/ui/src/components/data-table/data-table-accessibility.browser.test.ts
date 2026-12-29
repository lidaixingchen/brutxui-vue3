import { afterEach, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import axe from 'axe-core'
import { provideLocale } from '@/composables/useLocale'
import { en, zhCN } from '@/locales'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import DataTable from './DataTable.vue'
import '../../../dist/styles.css'

const rows = [
    { id: 'A1', name: 'Atlas', unitPrice: 5 },
    { id: 'B2', name: 'Beacon', unitPrice: 3 },
    { id: 'C3', name: 'Cedar', unitPrice: 8 },
]

const layouts = [
    { layout: '常规' },
    { layout: '吸顶', stickyHeader: true },
    { layout: '虚拟', virtualScroll: { enabled: true, rowHeight: 48 } },
]

let mounted: ReturnType<typeof mount> | undefined
afterEach(() => mounted?.unmount())

it('可滚动的虚拟表体按内容提供键盘入口', async () => {
    const pageLength = 30
    const columnWidth = 200
    const data = shallowRef(Array.from({ length: pageLength }, (_, id) => ({ id })))
    const selectable = shallowRef(false)
    mounted = mount(defineComponent(() => () => h(DataTable<{ id: number }>, {
        data: data.value, rowKey: 'id', selectable: selectable.value,
        columns: [{ id: 'id', header: '编号', accessorKey: 'id', width: columnWidth }],
        virtualScroll: { enabled: true },
    })))
    const grid = page.getByRole('grid')
    const body = grid.element().querySelector<HTMLElement>('[data-table-horizontal-scroll]')!
    await expect.poll(() => body.scrollHeight > body.clientHeight).toBe(true)
    const results = await axe.run(grid.element(), { runOnly: ['scrollable-region-focusable'] })
    expect(results.violations.map(report => report.id)).toEqual([])
    grid.getByRole('columnheader').first().element().focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(body)
    await userEvent.keyboard('{PageDown}')
    await expect.poll(() => body.scrollTop).toBeGreaterThan(0)

    selectable.value = true
    await expect.element(body).toHaveAttribute('tabindex', '-1')
    selectable.value = false
    await expect.poll(() => body.tabIndex).toBe(0)
    data.value = data.value.slice(0, 1)
    await expect.poll(() => body.scrollHeight <= body.clientHeight).toBe(true)
    await expect.poll(() => body.hasAttribute('tabindex')).toBe(false)
})

it.each(layouts)('在$layout布局中保留网格的行列关系和双语操作名称', async ({ layout: _, ...layout }) => {
    const locale = shallowRef(zhCN)
    mounted = mount(defineComponent(() => {
        provideLocale(locale)
        return () => h(DataTable<(typeof rows)[number]>, {
            ...layout,
            data: rows,
            columns: [
                { id: 'name', accessorKey: 'name', header: locale.value === zhCN ? '商品' : 'Product', width: 140 },
                { id: 'unitPrice', accessorKey: 'unitPrice', header: locale.value === zhCN ? '单价' : 'Unit price', sortable: true, filterType: 'text', width: 140 },
            ],
            title: 'Inventory',
            rowKey: 'id',
            rowLabel: row => row.id === 'A1' ? row.name : undefined,
            sortable: true,
            selectable: true,
            expandable: true,
            paginated: true,
            pageSize: 2,
            filterable: true,
        })
    }))

    const grid = page.getByRole('grid', { name: 'Inventory' })
    await expect.element(grid).toHaveAccessibleName('Inventory')
    await expect.element(grid.getByRole('table')).not.toBeInTheDocument()
    await expect.element(grid.getByRole('navigation')).not.toBeInTheDocument()
    await expect.element(grid.getByRole('textbox')).not.toBeInTheDocument()
    await expect.element(page.getByRole('navigation', { name: '表格分页' })).toBeInTheDocument()
    await expect.element(page.getByRole('textbox', { name: '筛选...' })).toBeInTheDocument()
    const header = grid.getByRole('columnheader', { name: '单价', exact: true })
    const firstRow = grid.getByRole('row').filter({ hasText: 'Atlas' })
    const selectRow = grid.getByRole('checkbox', { name: '选择 Atlas' })
    const selectPage = grid.getByRole('checkbox', { name: '选择当前页的所有行' })
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'false')
    await expect.element(firstRow.getByRole('button', { name: '展开 Atlas' })).toHaveAttribute('aria-expanded', 'false')
    const results = await axe.run(grid.element(), {
        runOnly: ['aria-required-children', 'aria-required-parent', 'aria-allowed-attr', 'aria-hidden-focus', 'aria-conditional-attr'],
    })
    expect(results.violations).toEqual([])
    await userEvent.click(selectRow)
    await expect.element(firstRow).toHaveAttribute('aria-selected', 'true')
    await expect.element(selectPage).toBePartiallyChecked()
    await expect.element(grid.getByRole('checkbox', { name: '选择 B2' })).not.toBeChecked()
    await userEvent.click(header.getByText('单价', { exact: true }))
    await expect.element(header).toHaveAttribute('aria-sort', 'ascending')

    const filter = grid.getByRole('button', { name: '筛选 单价' })
    await userEvent.click(filter)
    const popover = page.getByRole('dialog')
    await expect.element(popover).toHaveAccessibleName('筛选 单价')
    await expect.element(popover.getByRole('textbox', { name: '筛选 单价' })).toBeInTheDocument()
    locale.value = en
    await expect.element(popover).toHaveAccessibleName('Filter Unit price')
    await userEvent.keyboard('{Escape}')
    await expect.element(grid.getByRole('checkbox', { name: 'Select all rows on this page' })).toBePartiallyChecked()
    await expect.element(grid.getByRole('checkbox', { name: 'Select Atlas' })).toBeChecked()
    const pagination = page.getByRole('navigation', { name: 'Table pagination' })
    await userEvent.click(pagination.getByRole('button', { name: 'Next page' }))
    await expect.element(grid.getByRole('checkbox', { name: 'Select C3' })).not.toBeChecked()
    await expect.element(grid.getByRole('checkbox', { name: 'Select all rows on this page' })).not.toBeChecked()
    await page.getByRole('textbox', { name: 'Filter...' }).fill('Atlas')
    await expect.element(pagination.getByText('Page 1 of 1')).toBeInTheDocument()
    await expect.element(grid.getByRole('checkbox', { name: 'Select Atlas' })).toBeChecked()
})

it('使用传入的标题关联命名网格', async () => {
    mounted = mount(defineComponent(() => () => [
        h('h2', { id: 'inventory-heading' }, 'Inventory'),
        h('p', { id: 'inventory-help' }, 'Stock by product'),
        h(DataTable<(typeof rows)[number]>, {
            data: rows,
            columns: [{ id: 'name', accessorKey: 'name', header: 'Product' }],
            rowKey: 'id',
            'aria-label': 'Products',
            'aria-labelledby': 'inventory-heading',
            'aria-describedby': 'inventory-help',
        }),
    ]))

    await expect.element(page.getByRole('grid')).toHaveAccessibleName('Inventory')
    await expect.element(page.getByRole('grid')).toHaveAccessibleDescription('Stock by product')
})

it('无分页时，全选控件说明当前筛选范围并保留范围外的勾选', async () => {
    const locale = shallowRef(zhCN)
    mounted = mount(defineComponent(() => {
        provideLocale(locale)
        return () => h(DataTable<(typeof rows)[number]>, {
            data: rows,
            columns: [{ id: 'name', accessorKey: 'name', header: '商品' }],
            rowKey: 'id',
            selectable: true,
            filterable: true,
        })
    }))

    const search = page.getByRole('textbox', { name: '筛选...' })
    const allRows = page.getByRole('checkbox', { name: '选择所有行' })
    await expect.element(allRows).not.toBeChecked()
    await userEvent.click(page.getByRole('checkbox', { name: '选择 C3' }))
    await search.fill('Atlas')
    const filteredRows = page.getByRole('checkbox', { name: '选择筛选结果中的所有行' })
    await expect.element(filteredRows).not.toBeChecked()
    await userEvent.click(filteredRows)
    await expect.element(filteredRows).toBeChecked()
    locale.value = en
    await expect.element(page.getByRole('checkbox', { name: 'Select all filtered rows' })).toBeChecked()
    await page.getByRole('textbox', { name: 'Filter...' }).fill('')
    await expect.element(page.getByRole('checkbox', { name: 'Select all rows' })).toBePartiallyChecked()
    await expect.element(page.getByRole('checkbox', { name: 'Select C3' })).toBeChecked()
})

it.each(layouts)('在$layout布局加载时隔离操作、关闭筛选浮层，完成后尊重用户焦点', async ({ layout: _, ...layout }) => {
    const loading = shallowRef(false)
    const sortEvents: string[] = []
    mounted = mount(defineComponent(() => {
        provideLocale(en)
        return () => h('div', [
            h(Button, { id: 'before-table' }, () => 'Before'),
            h(DataTable<(typeof rows)[number]>, {
                ...layout, data: rows, rowKey: 'id', loading: loading.value,
                columns: [{ id: 'name', accessorKey: 'name', header: 'Product', width: 160, sortable: true, filterType: 'text' }],
                sortable: true, selectable: true, filterable: true, paginated: true,
                onSort: column => sortEvents.push(column),
            }, { footer: () => h(Button, {}, () => 'Details') }),
            h(Button, { id: 'after-table' }, () => 'After'),
        ])
    }))
    const grid = page.getByRole('grid')
    const header = grid.getByRole('columnheader', { name: 'Product' })
    const before = page.getByRole('button', { name: 'Before' })
    const after = page.getByRole('button', { name: 'After' })
    const columnFilter = grid.getByRole('button', { name: 'Filter Product' })
    const pageSize = page.getByRole('combobox')
    await expect.element(header).toBeVisible()
    header.element().focus()
    loading.value = true
    await nextTick()
    await userEvent.keyboard('{Enter}')
    expect(sortEvents).toEqual([])
    expect(mounted.element.querySelector('[role="grid"]')?.getAttribute('aria-busy')).toBe('true')
    await expect.element(page.getByRole('status', { name: 'Loading...' })).toBeVisible()
    loading.value = false
    await expect.element(header).toHaveFocus()
    loading.value = true
    await nextTick()
    before.element().focus()
    await userEvent.tab()
    await expect.element(after).toHaveFocus()
    loading.value = false
    await nextTick()
    await expect.element(after).toHaveFocus()

    await userEvent.click(columnFilter)
    await expect.element(page.getByRole('dialog')).toBeVisible()
    loading.value = true
    await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
    loading.value = false
    await expect.element(columnFilter).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(pageSize)
    await expect.element(page.getByRole('listbox')).toBeVisible()
    loading.value = true
    await expect.element(page.getByRole('listbox')).not.toBeInTheDocument()
    loading.value = false
    await expect.element(pageSize).toHaveAttribute('aria-expanded', 'false')
})

it('加载插槽的操作可用，空内容在准备好数据后显示', async () => {
    const loading = shallowRef(true)
    mounted = mount(defineComponent(() => () => h(DataTable<(typeof rows)[number]>, {
        data: [], columns: [{ id: 'name', header: 'Name', accessorKey: 'name' }], rowKey: 'id', loading: loading.value,
    }, {
        loading: () => h(Button, { onClick: () => { loading.value = false } }, () => '取消加载'),
        empty: () => '暂无商品',
    })))
    expect(mounted.element.textContent).not.toContain('暂无商品')
    await userEvent.click(page.getByRole('button', { name: '取消加载' }))
    await expect.element(page.getByText('暂无商品')).toBeVisible()
    expect(mounted.element.querySelector('[inert]')).toBeNull()
})

it('长表两端和内层滚动面板都能看到加载提示', async () => {
    const rowCount = 80
    const panelHeight = 220
    const data = Array.from({ length: rowCount }, (_, id) => ({ id }))
    mounted = mount(defineComponent(() => () => h('div', [
        h(DataTable<(typeof data)[number]>, {
            data, columns: [{ id: 'id', header: '编号', accessorKey: 'id' }], rowKey: 'id', loading: true,
        }),
    ])))
    const status = page.getByRole('status')
    await expect.element(status).toBeInTheDocument()
    const panel = mounted.element as HTMLElement
    const bounds = () => status.element().getBoundingClientRect()
    for (const block of ['start', 'end'] as const) {
        panel.scrollIntoView({ block, behavior: 'instant' })
        await expect.poll(() => {
            const indicator = bounds()
            return Math.abs(indicator.top + indicator.height / 2 - window.innerHeight / 2) < indicator.height / 2
        }).toBe(true)
    }
    panel.style.height = `${panelHeight}px`
    panel.style.overflow = 'auto'
    panel.scrollIntoView({ block: 'center', behavior: 'instant' })
    for (const offset of [0, panel.scrollHeight / 2, panel.scrollHeight]) {
        panel.scrollTop = offset
        await expect.poll(() => {
            const visible = panel.getBoundingClientRect()
            const indicator = bounds()
            return indicator.top >= visible.top && indicator.bottom <= visible.bottom
        }).toBe(true)
    }
})

it.each(layouts)('在$layout布局横向滚动后，空状态跟随可见区域，跨页批量操作独立于筛选工具栏', async ({ layout: _, ...layout }) => {
    const columnWidth = 200
    const tableWidth = columnWidth + columnWidth / 2
    const data = shallowRef(rows)
    const selected: string[][] = []
    const exports: string[][] = []
    mounted = mount(defineComponent(() => {
        provideLocale(en)
        return () => h('div', { style: { width: `${tableWidth}px` } }, [
            h(DataTable<(typeof rows)[number]>, {
                ...layout, data: data.value, rowKey: 'id', selectable: true, paginated: true, defaultPageSize: 1,
                columns: [
                    { id: 'id', accessorKey: 'id', header: 'ID', width: columnWidth, minWidth: columnWidth },
                    { id: 'name', accessorKey: 'name', header: 'Product', width: columnWidth, minWidth: columnWidth },
                    { id: 'price', accessorKey: 'unitPrice', header: 'Price', width: columnWidth, minWidth: columnWidth },
                ],
                onSelect: selectedRows => selected.push(selectedRows.map(row => row.id)),
                onExport: (format, selectedRows) => exports.push([format, ...(selectedRows ?? []).map(row => row.id)]),
            }),
        ])
    }))
    const grid = page.getByRole('grid')
    const selectAll = grid.getByRole('checkbox', { name: 'Select all rows on this page' })
    const clearSelection = page.getByRole('button', { name: 'Clear selection' })
    const download = page.getByRole('button', { name: 'Export CSV' })
    await userEvent.click(selectAll)
    await expect.element(page.getByRole('status')).toHaveTextContent('1 selected')
    await userEvent.click(page.getByRole('button', { name: 'Next page' }))
    await userEvent.click(selectAll)
    await userEvent.click(download)
    expect(exports).toEqual([['csv', 'A1', 'B2']])
    clearSelection.element().focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(selectAll).toHaveFocus()
    await expect.element(download).not.toBeInTheDocument()
    expect(selected).toEqual([['A1'], ['A1', 'B2'], []])
    const viewport = grid.element().querySelector<HTMLElement>('[data-table-horizontal-scroll]')!
    viewport.scrollLeft = viewport.scrollWidth
    await expect.poll(() => viewport.scrollLeft).toBeGreaterThan(0)
    data.value = []
    const empty = grid.getByText('No data')
    await expect.element(empty).toBeVisible()
    await expect.element(selectAll).toBeDisabled()
    const view = grid.element().getBoundingClientRect()
    const message = empty.element().getBoundingClientRect()
    expect(message.left).toBeGreaterThanOrEqual(view.left)
    expect(message.right).toBeLessThanOrEqual(view.right)
    const steps = [...mounted.element.querySelectorAll<HTMLElement>('nav button:not([role="combobox"])')]
    expect(steps).toHaveLength(4)
    const [first, previous, next, last] = steps
    expect(first!.offsetTop).toBe(previous!.offsetTop)
    expect(next!.offsetTop).toBe(last!.offsetTop)
})

it.each(layouts)('在$layout布局悬停时保留排序配色和行位置', async ({ layout: _, ...layout }) => {
    mounted = mount(defineComponent(() => () => h(DataTable<(typeof rows)[number]>, {
        ...layout, data: rows, rowKey: 'id', sortable: true,
        columns: [{ id: 'name', accessorKey: 'name', header: 'Product', width: 180, sortable: true }],
    })))
    const grid = page.getByRole('grid')
    const head = grid.getByRole('columnheader', { name: 'Product' })
    const cell = grid.getByRole('gridcell', { name: 'Atlas' })
    await expect.element(cell).toBeVisible()
    await userEvent.hover(cell)
    head.element().focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(head).toHaveAttribute('aria-sort', 'ascending')
    const background = () => getComputedStyle(head.element()).backgroundColor
    const sorted = background()
    await userEvent.hover(head)
    expect(background()).toBe(sorted)
    const row = cell.element().closest<HTMLElement>('[role="row"]')!
    const position = () => row.getBoundingClientRect().toJSON()
    const before = position()
    await userEvent.hover(cell)
    await Promise.all(row.getAnimations().map(animation => animation.finished))
    expect(position()).toEqual(before)
})
