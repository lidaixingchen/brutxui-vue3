import { nextTick, ref, watch } from 'vue'
import { useDataTableFilter } from './useDataTableFilter'
import type { DataTableColumn } from '@/components/data-table/types'

interface Row extends Record<string, unknown> {
    id: number
    name: string
    email: string
    age: number
    createdAt?: string | number | Date | null
}

const columns: DataTableColumn<Row>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'email', header: 'Email', accessorKey: 'email' },
    { id: 'age', header: 'Age', accessorKey: 'age' },
    { id: 'hidden', header: 'Hidden', accessorKey: 'name', hidden: true },
]

const data: Row[] = [
    { id: 1, name: 'Alice', email: 'alice@example.com', age: 25 },
    { id: 2, name: 'Bob', email: 'bob@example.com', age: 30 },
    { id: 3, name: 'Charlie', email: 'charlie@example.com', age: 35 },
]

describe('useDataTableFilter', () => {
    it('preserves the snapshot for equal arrays, dates and ranges', () => {
        const { filterState, setGlobalFilter, setColumnFilter, setFilterState, clearFilters } = useDataTableFilter({
            columns,
            filterable: true,
        })
        const day = new Date(2026, 0, 5)
        const columnsWithValues = {
            name: [0, '0'],
            email: day,
            age: { start: day, end: '2026-01-10' },
        }
        const onChange = vi.fn()
        const stop = watch(filterState, onChange, { flush: 'sync' })
        setFilterState({ global: 'Alice', columns: columnsWithValues })
        const snapshot = filterState.value

        setGlobalFilter('Alice')
        setColumnFilter('name', [0, '0'])
        setFilterState({
            global: 'Alice',
            columns: {
                age: { start: new Date(day), end: '2026-01-10' },
                email: new Date(day),
                name: [0, '0'],
            },
        })
        expect(filterState.value).toBe(snapshot)
        expect(onChange).toHaveBeenCalledTimes(1)

        setColumnFilter('name', ['0', 0])
        setColumnFilter('email', new Date(2026, 0, 6))
        setColumnFilter('age', { start: day, end: '2026-01-11' })
        clearFilters()
        clearFilters()
        expect(onChange).toHaveBeenCalledTimes(5)
        stop()
    })

    it.each(['full state', 'column commands'] as const)('compares committed snapshots after a %s write', (entry) => {
        const { filterState, setFilterState, setColumnFilter } = useDataTableFilter({ columns, filterable: true })
        const firstDate = new Date(2026, 0, 5)
        const nextDate = new Date(2026, 0, 6)
        const choices = [0, '0']
        const date = new Date(firstDate)
        const range = { start: new Date(firstDate), end: new Date(nextDate) }
        const onChange = vi.fn()
        const stop = watch(filterState, onChange, { flush: 'sync' })
        const submit = () => {
            if (entry === 'full state') {
                setFilterState({ columns: { name: choices, email: date, age: range } })
            } else {
                setColumnFilter('name', choices)
                setColumnFilter('email', date)
                setColumnFilter('age', range)
            }
        }

        submit()
        const committed = filterState.value
        onChange.mockClear()
        choices[0] = 1
        date.setTime(nextDate.getTime())
        range.start.setTime(nextDate.getTime())
        range.end = new Date(2026, 0, 8)
        expect(committed.columns).toEqual({
            name: [0, '0'], email: firstDate, age: { start: firstDate, end: nextDate },
        })
        expect(onChange).not.toHaveBeenCalled()

        // 即使 Date 被调用方持有并修改，后续读取同一个快照仍返回已提交的日期。
        const returnedOptions = committed.columns.name
        const returnedDate = committed.columns.email
        const returnedRange = committed.columns.age
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        try {
            if (Array.isArray(returnedOptions)) returnedOptions[0] = 3
            expect(warn).toHaveBeenCalled()
        } finally {
            warn.mockRestore()
        }
        if (returnedDate instanceof Date) returnedDate.setTime(nextDate.getTime())
        if (returnedRange && typeof returnedRange === 'object' && 'start' in returnedRange
            && returnedRange.start instanceof Date) returnedRange.start.setTime(nextDate.getTime())
        expect(committed.columns).toEqual({
            name: [0, '0'], email: firstDate, age: { start: firstDate, end: nextDate },
        })

        submit()
        expect(filterState.value.columns).toEqual({ name: choices, email: date, age: range })
        expect(onChange).toHaveBeenCalledTimes(entry === 'full state' ? 1 : 3)
        const updated = filterState.value
        submit()
        expect(filterState.value).toBe(updated)
        expect(onChange).toHaveBeenCalledTimes(entry === 'full state' ? 1 : 3)
        stop()
    })

    it('returns original data when filterable is false', () => {
        const { filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => false,
        })
        expect(filteredData(data)).toEqual(data)
    })

    it('returns original data when no filter set', () => {
        const { filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        expect(filteredData(data)).toEqual(data)
    })

    it('global filter is case-insensitive', () => {
        const { setGlobalFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setGlobalFilter('ALICE')
        expect(filteredData(data).map((r) => r.id)).toEqual([1])
    })

    it('global filter matches across visible columns', () => {
        const { setGlobalFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setGlobalFilter('example.com')
        expect(filteredData(data)).toHaveLength(3)
    })

    it('global filter does not match hidden columns', () => {
        const { setGlobalFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setGlobalFilter('Alice')
        const result = filteredData(data)
        expect(result).toHaveLength(1)
        expect(result[0].name).toBe('Alice')
    })

    it('column-level filter', () => {
        const { setColumnFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setColumnFilter('age', '30')
        expect(filteredData(data).map((r) => r.id)).toEqual([2])
    })

    const optionRows = [
        { id: 'number', status: 0 },
        { id: 'string', status: '0' },
        { id: 'number-list', status: [0, 1] },
        { id: 'string-list', status: ['0', '1'] },
        { id: 'other', status: 2 },
    ]

    it.each(['select', 'multi-select'] as const)('matches typed values in scalar and array cells with %s', (filterType) => {
        const { setColumnFilter, filteredData, clearFilters } = useDataTableFilter<(typeof optionRows)[number]>({
            columns: [{ id: 'status', header: 'Status', accessorKey: 'status', filterType }],
            filterable: true,
        })

        setColumnFilter('status', filterType === 'select' ? 0 : [0])
        expect(filteredData(optionRows).map((row) => row.id)).toEqual(['number', 'number-list'])

        setColumnFilter('status', filterType === 'select' ? '0' : ['0'])
        expect(filteredData(optionRows).map((row) => row.id)).toEqual(['string', 'string-list'])

        if (filterType === 'multi-select') {
            setColumnFilter('status', [0, '0'])
            expect(filteredData(optionRows).map((row) => row.id)).toEqual(['number', 'string', 'number-list', 'string-list'])
        }

        clearFilters()
        expect(filteredData(optionRows)).toEqual(optionRows)
    })

    it('still searches option columns as text through the global filter', () => {
        const { setGlobalFilter, filteredData } = useDataTableFilter<(typeof optionRows)[number]>({
            columns: [{ id: 'status', header: 'Status', accessorKey: 'status', filterType: 'select' }],
            filterable: true,
        })

        setGlobalFilter('0')
        expect(filteredData(optionRows).map((row) => row.id)).toEqual(['number', 'string', 'number-list', 'string-list'])
    })

    it.each(['select', 'multi-select'] as const)('matches explicit empty values with %s', (filterType) => {
        const rows = [
            { id: 'empty', status: '' },
            { id: 'empty-list', status: [''] },
            { id: 'missing' },
            { id: 'null', status: null },
            { id: 'other', status: '0' },
        ]
        const { setFilterState, filteredData } = useDataTableFilter<(typeof rows)[number]>({
            columns: [{ id: 'status', header: 'Status', accessorKey: 'status', filterType }],
            filterable: true,
        })

        setFilterState({ columns: { status: filterType === 'select' ? '' : [''] } })
        expect(filteredData(rows).map((row) => row.id)).toEqual(['empty', 'empty-list'])

        setFilterState({ columns: { status: filterType === 'select' ? null : [] } })
        expect(filteredData(rows)).toEqual(rows)
    })

    it('projects visible filters without modifying state during a read', async () => {
        const columnDefs = ref(columns.map((column) => ({ ...column })))
        const { setColumnFilter, filterState, filteredData } = useDataTableFilter({
            columns: columnDefs,
            filterable: true,
        })
        setColumnFilter('age', '30')
        expect(filteredData(data).map((row) => row.id)).toEqual([2])

        const ageColumn = columnDefs.value.find((column) => column.id === 'age')!
        ageColumn.hidden = true
        const stateBeforeRead = filterState.value
        expect(filteredData(data)).toEqual(data)
        expect(filterState.value).toBe(stateBeforeRead)
        expect(filterState.value.columns).toEqual({ age: '30' })

        await nextTick()
        expect(filterState.value.columns).toEqual({})
        ageColumn.hidden = false
        expect(filteredData(data)).toEqual(data)
    })

    it('empty column filter value is skipped', () => {
        const { setColumnFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setColumnFilter('age', '')
        expect(filteredData(data)).toHaveLength(3)
    })

    it('multiple column filters stack (AND)', () => {
        const { setColumnFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setColumnFilter('name', 'a')
        setColumnFilter('email', 'example')
        const result = filteredData(data).map((r) => r.name)
        expect(result).toEqual(['Alice', 'Charlie'])
    })

    it('global and column filters stack', () => {
        const { setGlobalFilter, setColumnFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setGlobalFilter('example')
        setColumnFilter('name', 'b')
        expect(filteredData(data).map((r) => r.id)).toEqual([2])
    })

    it('supports accessorFn', () => {
        const cols: DataTableColumn<Row>[] = [
            { id: 'upper', header: 'Upper', accessorFn: (row) => row.name.toUpperCase() },
        ]
        const { setGlobalFilter, filteredData } = useDataTableFilter({
            columns: () => cols,
            filterable: () => true,
        })
        setGlobalFilter('ALICE')
        expect(filteredData(data).map((r) => r.id)).toEqual([1])
    })

    it('does not mutate input array', () => {
        const { setGlobalFilter, filteredData } = useDataTableFilter({
            columns: () => columns,
            filterable: () => true,
        })
        setGlobalFilter('a')
        const snapshot = [...data]
        filteredData(data)
        expect(data).toEqual(snapshot)
    })

    it('parses YYYY-MM-DD date ranges as local dates and includes the end day', () => {
        const dateColumns: DataTableColumn<Row>[] = [
            { id: 'createdAt', header: 'Created', accessorKey: 'createdAt', filterType: 'date-range' },
        ]
        const dateData: Row[] = [
            { id: 1, name: 'Start', email: 'start@example.com', age: 1, createdAt: '2026-01-01' },
            { id: 2, name: 'Middle', email: 'middle@example.com', age: 2, createdAt: '2026-01-02T12:00:00' },
            { id: 3, name: 'End', email: 'end@example.com', age: 3, createdAt: '2026-01-03T23:00:00' },
            { id: 4, name: 'After', email: 'after@example.com', age: 4, createdAt: '2026-01-04' },
        ]
        const { setColumnFilter, filteredData } = useDataTableFilter({
            columns: () => dateColumns,
            filterable: () => true,
        })

        setColumnFilter('createdAt', { start: '2026-01-02', end: '2026-01-03' })

        expect(filteredData(dateData).map((row) => row.id)).toEqual([2, 3])
    })

    it('keeps epoch timestamp zero and excludes missing or invalid dates in a date range', () => {
        const dateColumns: DataTableColumn<Row>[] = [
            { id: 'createdAt', header: 'Created', accessorKey: 'createdAt', filterType: 'date-range' },
        ]
        const dateData: Row[] = [
            { id: 1, name: 'Epoch', email: 'epoch@example.com', age: 1, createdAt: 0 },
            { id: 2, name: 'Missing', email: 'missing@example.com', age: 2, createdAt: null },
            { id: 3, name: 'Invalid', email: 'invalid@example.com', age: 3, createdAt: 'not-a-date' },
        ]
        const { setColumnFilter, filteredData } = useDataTableFilter({
            columns: () => dateColumns,
            filterable: () => true,
        })

        setColumnFilter('createdAt', { start: '1969-12-31', end: '1970-01-01' })

        expect(filteredData(dateData).map((row) => row.id)).toEqual([1])
    })
})
