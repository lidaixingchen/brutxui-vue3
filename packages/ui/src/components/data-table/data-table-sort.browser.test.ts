import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, shallowRef } from 'vue'
import { mount } from '@/test/browser-mount'
import DataTable from './DataTable.vue'
import type { DataTableColumn } from './types'

interface Row {
    id: string
    amount: number | string | null
}

describe('DataTable sorting and pagination', () => {
    it('shows the same pages for every input order of mixed numeric values', async () => {
        const native = { id: 'native', amount: -2 }
        const ten = { id: 'ten', amount: '-10' }
        const one = { id: 'one', amount: '-1' }
        const missing = { id: 'missing', amount: null }
        const orders = [
            [native, ten, one], [native, one, ten],
            [ten, native, one], [ten, one, native],
            [one, native, ten], [one, ten, native],
        ]
        const rows = shallowRef<Row[]>([...orders[0], missing])
        const columns: DataTableColumn<Row>[] = [{ id: 'amount', header: 'Amount', accessorKey: 'amount' }]
        const sortEvents: unknown[][] = []
        const table = shallowRef<{ sort: { toggleSort: (id: string) => void } }>()
        const { element, unmount } = mount(defineComponent({
            setup: () => () => h(DataTable<Row>, {
                ref: (value: unknown) => { table.value = value as typeof table.value },
                data: rows.value,
                columns,
                rowKey: 'id',
                sortable: true,
                paginated: true,
                pageSize: 1,
                onSort: (...event) => sortEvents.push(event),
            }),
        }))

        try {
            const header = element.querySelector<HTMLElement>('th[tabindex="0"]')!
            const firstPage = element.querySelector<HTMLButtonElement>('button[aria-label="第一页"]')!
            const nextPage = element.querySelector<HTMLButtonElement>('button[aria-label="下一页"]')!

            async function expectPages(expected: string[], direction: string) {
                for (const order of orders) {
                    rows.value = [...order, missing]
                    firstPage.click()
                    await nextTick()
                    expect(header.getAttribute('aria-sort')).toBe(direction)
                    for (const [index, amount] of expected.entries()) {
                        if (index > 0) {
                            nextPage.click()
                            await nextTick()
                        }
                        expect(element.querySelector('tbody td')?.textContent?.trim()).toBe(amount)
                    }
                }
            }

            header.click()
            await expectPages(['-10', '-2', '-1', ''], 'ascending')
            table.value!.sort.toggleSort('amount')
            await expectPages(['-1', '-2', '-10', ''], 'descending')
            expect(sortEvents).toEqual([['amount', 'asc']])
        } finally {
            unmount()
        }
    })
})
