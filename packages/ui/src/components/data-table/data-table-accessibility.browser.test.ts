import { afterEach, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, shallowRef } from 'vue'
import axe from 'axe-core'
import { provideLocale } from '@/composables/useLocale'
import { en, zhCN } from '@/locales'
import { mount } from '@/test/browser-mount'
import DataTable from './DataTable.vue'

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
    const results = await axe.run(grid.element(), {
        runOnly: ['aria-required-children', 'aria-required-parent', 'aria-allowed-attr', 'aria-hidden-focus'],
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
        h(DataTable<(typeof rows)[number]>, {
            data: rows,
            columns: [{ id: 'name', accessorKey: 'name', header: 'Product' }],
            rowKey: 'id',
            'aria-label': 'Products',
            'aria-labelledby': 'inventory-heading',
        }),
    ]))

    await expect.element(page.getByRole('grid')).toHaveAccessibleName('Inventory')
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
