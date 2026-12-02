import { expect, it, vi } from 'vitest'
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
            pageSize: 1,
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
