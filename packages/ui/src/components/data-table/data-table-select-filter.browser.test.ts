import { afterEach, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { mount } from '@/test/browser-mount'
import DataTable from './DataTable.vue'
import type { DataTableColumn, DataTableFilterState } from './types'

const allOption = '全部'
const numericZeroOption = { label: '数字零', value: 0 }
const stringZeroOption = { label: '字符串零', value: '0' }
const allStringOption = { label: '字符串 all', value: 'all' }
const emptyStringOption = { label: '空字符串', value: '' }
const rows = [
    { id: 1, label: '数字零记录', status: numericZeroOption.value },
    { id: 2, label: '字符串零记录', status: stringZeroOption.value },
    { id: 3, label: '其他记录', status: allStringOption.value },
]
const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { id: 'label', header: '记录', accessorKey: 'label' },
    {
        id: 'status',
        header: '状态',
        accessorKey: 'status',
        filterType: 'select',
        filterOptions: [numericZeroOption, stringZeroOption, allStringOption],
    },
]

let table: ReturnType<typeof mount> | undefined

afterEach(() => {
    table?.unmount()
    table = undefined
})

describe('DataTable 列选项筛选', () => {
    it.each(['select', 'multi-select'] as const)('通过表头和公开方法筛选空字符串（%s）', async (filterType) => {
        const data = [
            { id: 1, label: '空字符串记录', status: emptyStringOption.value },
            { id: 2, label: '其他记录', status: allStringOption.value },
        ]
        const columns: DataTableColumn<(typeof data)[number]>[] = [
            { id: 'label', header: '记录', accessorKey: 'label' },
            { id: 'status', header: '状态', accessorKey: 'status', filterType, filterOptions: [emptyStringOption, allStringOption] },
        ]
        const filters: DataTableFilterState[] = []
        table = mount(DataTable, {
            props: { data, columns, rowKey: 'id', filterable: true, onFilter: (state: DataTableFilterState) => filters.push(state) },
        })
        const filter = table.vm?.filter as { setFilterState: (state: DataTableFilterState) => void }
        const dialog = page.getByRole('dialog')
        const trigger = dialog.getByRole('combobox')
        const checkbox = dialog.getByRole('checkbox', { name: emptyStringOption.label, exact: true })
        const emptyRow = page.getByText(data[0].label, { exact: true })
        const otherRow = page.getByText(data[1].label, { exact: true })
        const value = filterType === 'select' ? emptyStringOption.value : [emptyStringOption.value]

        const columnButton = page.getByRole('button', { name: '筛选 状态' })
        await expect.element(columnButton).not.toHaveAttribute('aria-describedby')
        await columnButton.click()
        if (filterType === 'select') {
            await trigger.click()
            await page.getByRole('option', { name: emptyStringOption.label, exact: true }).click()
            await expect.element(trigger).toHaveTextContent(emptyStringOption.label)
        } else {
            await checkbox.click()
            await expect.element(checkbox).toBeChecked()
        }
        await expect.element(emptyRow).toBeVisible()
        await expect.element(otherRow).not.toBeInTheDocument()
        expect(filters.at(-1)).toEqual({ global: '', columns: { status: value } })
        await expect.element(columnButton).toHaveAccessibleDescription('筛选已生效')

        await dialog.getByRole('button', { name: '重置' }).click()
        await expect.element(otherRow).toBeVisible()
        expect(filters.at(-1)).toEqual({ global: '', columns: {} })
        await expect.element(columnButton).not.toHaveAttribute('aria-describedby')

        filter.setFilterState({ columns: { status: value } })
        await expect.element(columnButton).toHaveAccessibleDescription('筛选已生效')
        await expect.element(emptyRow).toBeVisible()
        await expect.element(otherRow).not.toBeInTheDocument()
        if (filterType === 'select') {
            await expect.element(trigger).toHaveTextContent(emptyStringOption.label)
        } else {
            await expect.element(checkbox).toBeChecked()
        }
        filter.setFilterState({ columns: {} })
        await expect.element(emptyRow).toBeVisible()
        await expect.element(otherRow).toBeVisible()
    })

    it('保留选项值类型并通过全部选项清除列筛选', async () => {
        const filters: DataTableFilterState[] = []
        table = mount(DataTable, {
            props: { data: rows, columns, rowKey: 'id', filterable: true, onFilter: (state: DataTableFilterState) => filters.push(state) },
        })
        const filter = table.vm?.filter as { setFilterState: (state: DataTableFilterState) => void }
        const trigger = page.getByRole('combobox')
        const listbox = page.getByRole('listbox')
        const numberRow = page.getByText(rows[0].label, { exact: true })
        const stringRow = page.getByText(rows[1].label, { exact: true })
        const otherRow = page.getByText(rows[2].label, { exact: true })
        const option = (label: string) => listbox.getByRole('option', { name: label, exact: true })

        await page.getByRole('button', { name: '筛选 状态' }).click()
        await expect.element(trigger).toHaveTextContent(allOption)
        await trigger.click()
        await expect.element(option(allOption)).toHaveAttribute('aria-selected', 'true')
        await option(numericZeroOption.label).click()
        await expect.element(trigger).toHaveTextContent(numericZeroOption.label)
        await expect.element(numberRow).toBeVisible()
        await expect.element(stringRow).not.toBeInTheDocument()
        await expect.element(otherRow).not.toBeInTheDocument()
        expect(filters.at(-1)?.columns).toEqual({ status: 0 })

        await trigger.click()
        await option(stringZeroOption.label).click()
        await expect.element(trigger).toHaveTextContent(stringZeroOption.label)
        await expect.element(stringRow).toBeVisible()
        await expect.element(numberRow).not.toBeInTheDocument()
        await expect.element(otherRow).not.toBeInTheDocument()
        expect(filters.at(-1)?.columns).toEqual({ status: '0' })

        filter.setFilterState({ columns: { status: numericZeroOption.value } })
        await expect.element(trigger).toHaveTextContent(numericZeroOption.label)
        await trigger.click()
        await expect.element(option(numericZeroOption.label)).toHaveAttribute('aria-selected', 'true')
        await option(allStringOption.label).click()
        await expect.element(trigger).toHaveTextContent(allStringOption.label)
        await expect.element(numberRow).not.toBeInTheDocument()
        await expect.element(stringRow).not.toBeInTheDocument()
        await expect.element(otherRow).toBeVisible()
        expect(filters.at(-1)?.columns).toEqual({ status: 'all' })

        await trigger.click()
        await option(allOption).click()
        await expect.element(trigger).toHaveTextContent(allOption)
        await expect.element(numberRow).toBeVisible()
        await expect.element(stringRow).toBeVisible()
        await expect.element(otherRow).toBeVisible()
        expect(filters.at(-1)?.columns).toEqual({})
        await trigger.click()
        await expect.element(option(allOption)).toHaveAttribute('aria-selected', 'true')
    })

    it('多选分别勾选两种零并清除表头筛选', async () => {
        const multiColumns = columns.map((column): DataTableColumn<(typeof rows)[number]> =>
            column.id === 'status' ? { ...column, filterType: 'multi-select' } : column,
        )
        table = mount(DataTable, {
            props: { data: rows, columns: multiColumns, rowKey: 'id', filterable: true },
        })
        const numberRow = page.getByText(rows[0].label, { exact: true })
        const stringRow = page.getByText(rows[1].label, { exact: true })
        const otherRow = page.getByText(rows[2].label, { exact: true })

        await page.getByRole('button', { name: '筛选 状态' }).click()
        const dialog = page.getByRole('dialog')
        const numericZero = dialog.getByRole('checkbox', { name: numericZeroOption.label, exact: true })
        const stringZero = dialog.getByRole('checkbox', { name: stringZeroOption.label, exact: true })

        await numericZero.click()
        await expect.element(numericZero).toBeChecked()
        await expect.element(stringZero).not.toBeChecked()
        await expect.element(numberRow).toBeVisible()
        await expect.element(stringRow).not.toBeInTheDocument()
        await expect.element(otherRow).not.toBeInTheDocument()

        await stringZero.click()
        await expect.element(numericZero).toBeChecked()
        await expect.element(stringZero).toBeChecked()
        await expect.element(numberRow).toBeVisible()
        await expect.element(stringRow).toBeVisible()
        await expect.element(otherRow).not.toBeInTheDocument()

        await numericZero.click()
        await expect.element(numericZero).not.toBeChecked()
        await expect.element(stringZero).toBeChecked()
        await expect.element(numberRow).not.toBeInTheDocument()
        await expect.element(stringRow).toBeVisible()

        await dialog.getByRole('button', { name: '重置' }).click()
        await expect.element(numericZero).not.toBeChecked()
        await expect.element(stringZero).not.toBeChecked()
        await expect.element(numberRow).toBeVisible()
        await expect.element(stringRow).toBeVisible()
        await expect.element(otherRow).toBeVisible()
    })
})
