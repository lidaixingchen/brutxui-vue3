import { expect, it, vi } from 'vitest'
import { page } from 'vitest/browser'
import { defineComponent, h, nextTick, shallowRef, type Ref } from 'vue'
import { mount } from '@/test/browser-mount'
import DataTable from './DataTable.vue'
import type { DataTableColumn } from './types'

interface Row {
    id: number
    name: string
}

interface TableControls {
    filter: { setGlobalFilter: (value: string) => void }
    selection: {
        toggleAllRows: () => void
        getSelectedRows: () => Row[]
        isAllSelected: Readonly<Ref<boolean>>
    }
    pagination: {
        goToPage: (page: number) => boolean
        nextPage: () => boolean
        setPageSize: (size: number) => void
        pageIndex: Readonly<Ref<number>>
        pageCount: Readonly<Ref<number>>
    }
}

const rows: Row[] = [{ id: 1, name: 'Match' }, { id: 2, name: 'Other' }]
const columns: DataTableColumn<Row>[] = [{ id: 'name', accessorKey: 'name', header: 'Name' }]

it('selects the current page immediately after a programmatic filter clamps pagination', async () => {
    const instance = shallowRef<TableControls>()
    const onSelect = vi.fn()
    const onPageChange = vi.fn()
    const onPageSizeChange = vi.fn()
    const table = mount(defineComponent({
        setup: () => () => h(DataTable<Row>, {
            ref: (value: unknown) => { instance.value = value as typeof instance.value },
            data: rows,
            columns,
            rowKey: 'id',
            filterable: true,
            selectable: true,
            paginated: true,
            defaultPageSize: 1,
            onSelect,
            'onPage-change': onPageChange,
            'onPage-size-change': onPageSizeChange,
        }),
    }))

    try {
        const { filter, selection, pagination } = instance.value!
        pagination.goToPage(2)
        await nextTick()
        expect(table.element.querySelector('tbody')?.textContent).toContain('Other')

        filter.setGlobalFilter('Match')
        selection.toggleAllRows()
        expect(selection.getSelectedRows()).toEqual([rows[0]])
        expect(pagination.pageIndex.value).toBe(1)
        expect(pagination.pageCount.value).toBe(1)
        expect(pagination.nextPage()).toBe(false)

        await nextTick()
        expect(table.element.querySelector('tbody [aria-selected="true"]')?.textContent).toContain('Match')
        expect(selection.isAllSelected.value).toBe(true)

        filter.setGlobalFilter('')
        expect(pagination.pageCount.value).toBe(2)
        expect(pagination.pageIndex.value).toBe(1)
        expect(pagination.nextPage()).toBe(true)
        pagination.setPageSize(rows.length)
        expect(pagination.pageCount.value).toBe(1)
        expect(pagination.pageIndex.value).toBe(1)
        selection.toggleAllRows()
        expect(selection.getSelectedRows()).toEqual(rows)
        await nextTick()
        expect(onSelect).not.toHaveBeenCalled()
        expect(onPageChange).not.toHaveBeenCalled()
        expect(onPageSizeChange).not.toHaveBeenCalled()
    } finally {
        table.unmount()
    }
})

it.each([
    { mode: 'accept', confirm: (size: number) => size, size: 6, pageIndex: 1, pageCount: 2 },
    { mode: 'clamp', confirm: (size: number) => Math.min(size, 5), size: 5, pageIndex: 1, pageCount: 3 },
    { mode: 'reject', confirm: () => 4, size: 4, pageIndex: 2, pageCount: 3 },
])('uses the confirmed page size throughout the component when the parent will $mode', async ({ confirm, size, pageIndex, pageCount }) => {
    const data = Array.from({ length: 12 }, (_, index) => ({ id: index, name: `Record ${index}` }))
    const instance = shallowRef<TableControls>()
    const pageSize = shallowRef(4)
    const onPageChange = vi.fn()
    const onPageSizeChange = vi.fn()
    const onUpdatePageSize = vi.fn((requested: number) => { pageSize.value = confirm(requested) })
    const table = mount(defineComponent({
        setup: () => () => h(DataTable<Row>, {
            ref: (value: unknown) => { instance.value = value as typeof instance.value },
            data,
            columns,
            rowKey: 'id',
            paginated: true,
            pageSize: pageSize.value,
            pageSizeOptions: [4, 5, 6],
            'onUpdate:pageSize': onUpdatePageSize,
            'onPage-change': onPageChange,
            'onPage-size-change': onPageSizeChange,
        }),
    }))

    try {
        const { pagination } = instance.value!
        pagination.goToPage(2)
        const trigger = page.getByRole('combobox')
        const option = (value: number) => page.getByRole('option').filter({ hasText: String(value) })

        await trigger.click()
        await option(6).click()
        await expect.element(trigger).toHaveTextContent(String(size))
        expect(pagination.pageIndex.value).toBe(pageIndex)
        expect(pagination.pageCount.value).toBe(pageCount)
        expect(Array.from(table.element.querySelectorAll('tbody tr'), row => row.textContent?.trim())).toEqual(
            data.slice((pageIndex - 1) * size, pageIndex * size).map(row => row.name),
        )
        expect(onUpdatePageSize.mock.calls).toEqual([[6]])
        expect(onPageSizeChange.mock.calls).toEqual([[6]])
        expect(onPageChange).not.toHaveBeenCalled()

        await trigger.click()
        await expect.element(option(size)).toHaveAttribute('aria-selected', 'true')

        expect(pagination.goToPage(2)).toBe(pageIndex === 1)
        pagination.setPageSize(size)
        await nextTick()
        expect(pagination.pageIndex.value).toBe(1)
        expect(onUpdatePageSize.mock.calls).toEqual([[6], [size]])
        expect(onPageSizeChange.mock.calls).toEqual([[6]])
        expect(onPageChange).not.toHaveBeenCalled()
    } finally {
        table.unmount()
    }
})

it('updates the local page size through the selector after using the initial size', async () => {
    const onPageSizeChange = vi.fn()
    const table = mount(DataTable<Row>, {
        props: {
            data: rows,
            columns,
            rowKey: 'id',
            paginated: true,
            defaultPageSize: 1,
            pageSizeOptions: [1, 2],
            'onPage-size-change': onPageSizeChange,
        },
    })

    try {
        const trigger = page.getByRole('combobox')
        expect(table.element.querySelectorAll('tbody tr')).toHaveLength(1)
        await trigger.click()
        await page.getByRole('option').filter({ hasText: '2' }).click()
        await expect.element(trigger).toHaveTextContent('2')
        expect(table.element.querySelectorAll('tbody tr')).toHaveLength(2)
        expect(onPageSizeChange.mock.calls).toEqual([[2]])
    } finally {
        table.unmount()
    }
})
