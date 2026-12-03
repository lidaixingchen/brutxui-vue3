import { afterEach, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import DataTable from './DataTable.vue'
import { DataTableColumnFilter } from './index'
import type { DataTableColumn, DataTableFilterState } from './types'

const rows = [
    { id: 1, label: '记录甲', group: 'A', date: '2026-01-01' },
    { id: 2, label: '记录乙', group: 'B', date: '2026-06-01' },
    { id: 3, label: '记录丙', group: 'B', date: '2026-12-01' },
]
const columns: DataTableColumn<(typeof rows)[number]>[] = [
    { id: 'label', header: '记录', accessorKey: 'label', width: 100 },
    {
        id: 'group', header: '分组', accessorKey: 'group', width: 100, filterType: 'multi-select',
        filterOptions: [{ label: '甲组', value: 'A' }, { label: '乙组', value: 'B' }],
    },
    { id: 'date', header: '日期', accessorKey: 'date', width: 120, filterType: 'date-range' },
]
const layouts = [
    { name: '普通表头', props: { stickyHeader: false } },
    { name: '吸顶表头', props: { stickyHeader: true } },
    { name: '虚拟表头', props: { virtualScroll: { enabled: true, rowHeight: 40 } } },
]

let table: ReturnType<typeof mount> | undefined

afterEach(() => {
    table?.unmount()
    table = undefined
})

function mountTable(layout: (typeof layouts)[number]) {
    const filters: DataTableFilterState[] = []
    table = mount(DataTable, {
        props: {
            ...layout.props,
            data: rows,
            columns,
            rowKey: 'id',
            filterable: true,
            paginated: false,
            onFilter: (state: DataTableFilterState) => filters.push(state),
        },
    })
    const filter = table.vm?.filter as { setFilterState: (state: DataTableFilterState) => void }
    return { filters, filter }
}

function setDate(input: HTMLInputElement, date: string) {
    input.value = date
    input.dispatchEvent(new Event('input', { bubbles: true }))
}

async function openColumnFilter(columnId: string) {
    const trigger = page.getByRole('button', { name: `Filter ${columnId}` }).element() as HTMLElement
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    await expect.element(page.getByRole('dialog')).toBeVisible()
}

describe('独立使用 DataTableColumnFilter', () => {
    it('通过旧筛选状态属性显示选项并逐次发出当前列增量', async () => {
        const column = columns.find((column) => column.id === 'group')!
        const state = ref<DataTableFilterState>({ global: '记录', columns: { group: ['A'], date: { start: '2026-01-01', end: null } } })
        const updates: DataTableFilterState[][] = []
        table = mount(defineComponent({
            setup: () => () => h(DataTableColumnFilter, {
                column,
                headerLabel: '分组',
                filterState: state.value,
                'onUpdate:filterState': (...args) => updates.push(args),
            }),
        }))
        await openColumnFilter('group')
        const alpha = page.getByRole('checkbox', { name: '甲组' })
        const beta = page.getByRole('checkbox', { name: '乙组' })
        await expect.element(alpha).toBeChecked()
        await expect.element(beta).not.toBeChecked()
        const alphaElement = alpha.element() as HTMLElement
        const betaElement = beta.element() as HTMLElement

        alphaElement.click()
        betaElement.click()
        expect(updates).toEqual([[{ columns: { group: null } }], [{ columns: { group: ['B'] } }]])
        await nextTick()
        await expect.element(alpha).toBeChecked()

        betaElement.click()
        expect(updates.at(-1)).toEqual([{ columns: { group: ['A', 'B'] } }])
        state.value = { ...state.value, columns: { ...state.value.columns, group: ['B'] } }
        await expect.element(alpha).not.toBeChecked()
        await expect.element(beta).toBeChecked()
    })

    it('接受父级回写的日期筛选并通过单参数事件清除范围', async () => {
        const column = columns.find((column) => column.id === 'date')!
        const startDate = '2026-05-01'
        const endDate = '2026-07-01'
        const state = ref<DataTableFilterState>({ columns: { date: { start: startDate, end: null } } })
        const updates: DataTableFilterState[][] = []
        table = mount(defineComponent({
            setup: () => () => h(DataTableColumnFilter, {
                column,
                headerLabel: '日期',
                filterState: state.value,
                'onUpdate:filterState': (...args) => {
                    updates.push(args)
                    state.value = { ...state.value, columns: { ...state.value.columns, ...args[0].columns } }
                },
            }),
        }))
        await openColumnFilter('date')
        const dialog = page.getByRole('dialog')
        const start = dialog.getByPlaceholder('开始日期').element() as HTMLInputElement
        const end = dialog.getByPlaceholder('结束日期').element() as HTMLInputElement
        const reset = dialog.getByRole('button', { name: '重置' }).element() as HTMLElement
        expect(start.value).toBe(startDate)

        reset.click()
        setDate(end, endDate)
        expect(updates).toEqual([[{ columns: { date: null } }], [{ columns: { date: { start: null, end: endDate } } }]])
        await nextTick()
        expect(start.value).toBe('')
        expect(end.value).toBe(endDate)
    })
})

it('保存独立的筛选快照并应用调用方重新提交的选项和日期', async () => {
    const { filter, filters } = mountTable(layouts[0]!)
    const group = ['B']
    const date = { start: new Date(2026, 4, 1), end: new Date(2026, 6, 1) }
    const state: DataTableFilterState = { columns: { group, date } }
    filter.setFilterState(state)
    await expect.element(page.getByText(rows[1].label)).toBeVisible()
    expect(filters).toHaveLength(1)

    group[0] = 'A'
    date.start.setMonth(0)
    date.end.setMonth(1)
    const emittedRange = filters[0]!.columns.date
    if (emittedRange && typeof emittedRange === 'object' && 'start' in emittedRange
        && emittedRange.start instanceof Date) emittedRange.start.setMonth(2)
    await nextTick()
    await expect.element(page.getByText(rows[1].label)).toBeVisible()
    expect(filters[0]?.columns).toEqual({
        group: ['B'], date: { start: new Date(2026, 4, 1), end: new Date(2026, 6, 1) },
    })

    filter.setFilterState(state)
    await expect.element(page.getByText(rows[0].label)).toBeVisible()
    await expect.element(page.getByText(rows[1].label)).not.toBeInTheDocument()
    expect(filters).toHaveLength(2)
    expect(filters[1]?.columns).toEqual(state.columns)
})

describe.each(layouts)('DataTable $name的复合列筛选', (layout) => {
    it('同一渲染周期清除最后一个选项后，可以选择另一选项', async () => {
        const { filter, filters } = mountTable(layout)
        await openColumnFilter('group')
        const alpha = page.getByRole('checkbox', { name: '甲组' })
        const beta = page.getByRole('checkbox', { name: '乙组' })
        await alpha.click()
        await expect.element(alpha).toBeChecked()

        const alphaElement = alpha.element() as HTMLElement
        const betaElement = beta.element() as HTMLElement
        alphaElement.click()
        betaElement.click()
        await nextTick()

        expect(filters.at(-1)?.columns).toEqual({ group: ['B'] })
        await expect.element(alpha).not.toBeChecked()
        await expect.element(beta).toBeChecked()
        await expect.element(page.getByText(rows[0].label)).not.toBeInTheDocument()
        await expect.element(page.getByText(rows[1].label)).toBeVisible()

        betaElement.click()
        betaElement.click()
        await nextTick()
        expect(filters.at(-1)?.columns).toEqual({ group: ['B'] })

        filter.setFilterState({ columns: {} })
        betaElement.click()
        await nextTick()
        expect(filters.at(-1)?.columns).toEqual({ group: ['B'] })
    })

    it('接受等值的日期范围回写并在筛选控件显示 Date 边界', async () => {
        const { filter, filters } = mountTable(layout)
        const start = new Date(2026, 4, 1)
        const end = new Date(2026, 6, 1)
        filter.setFilterState({ columns: { date: { start, end } } })
        await openColumnFilter('date')
        const dialog = page.getByRole('dialog')
        await expect.element(dialog.getByPlaceholder('开始日期')).toHaveValue('2026-05-01')
        await expect.element(dialog.getByPlaceholder('结束日期')).toHaveValue('2026-07-01')
        await expect.element(page.getByText(rows[0].label)).not.toBeInTheDocument()
        await expect.element(page.getByText(rows[1].label)).toBeVisible()
        await expect.element(page.getByText(rows[2].label)).not.toBeInTheDocument()

        filter.setFilterState({ columns: { date: { start: new Date(start), end: new Date(end) } } })
        await nextTick()
        expect(filters).toHaveLength(1)
    })

    it('同一渲染周期合并日期端点，并以最近的重置和外部筛选为准', async () => {
        const { filter, filters } = mountTable(layout)
        const global = '记录'
        filter.setFilterState({ global, columns: { group: ['A', 'B'] } })
        await openColumnFilter('date')
        const dialog = page.getByRole('dialog')
        const start = dialog.getByPlaceholder('开始日期').element() as HTMLInputElement
        const end = dialog.getByPlaceholder('结束日期').element() as HTMLInputElement
        const reset = dialog.getByRole('button', { name: '重置' }).element() as HTMLElement
        const startDate = '2026-05-01'
        const endDate = '2026-07-01'

        setDate(start, startDate)
        setDate(end, endDate)
        await nextTick()
        expect(filters.at(-1)).toEqual({
            global, columns: { group: ['A', 'B'], date: { start: startDate, end: endDate } },
        })
        await expect.element(page.getByText(rows[0].label)).not.toBeInTheDocument()
        await expect.element(page.getByText(rows[1].label)).toBeVisible()
        await expect.element(page.getByText(rows[2].label)).not.toBeInTheDocument()

        reset.click()
        setDate(end, endDate)
        await nextTick()
        expect(filters.at(-1)).toEqual({
            global, columns: { group: ['A', 'B'], date: { start: null, end: endDate } },
        })
        expect(start.value).toBe('')
        await expect.element(page.getByText(rows[0].label)).toBeVisible()

        filter.setFilterState({ global, columns: { group: ['B'], date: { start: startDate, end: null } } })
        setDate(end, endDate)
        await nextTick()
        expect(filters.at(-1)).toEqual({
            global, columns: { group: ['B'], date: { start: startDate, end: endDate } },
        })
        expect(start.value).toBe(startDate)
        await expect.element(page.getByText(rows[0].label)).not.toBeInTheDocument()
    })
})
