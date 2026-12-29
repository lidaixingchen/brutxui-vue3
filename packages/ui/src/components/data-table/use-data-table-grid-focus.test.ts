import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { computed, defineComponent, effectScope, h, nextTick, shallowRef } from 'vue'
import { dispatchKeydown as press } from '@/test/keyboard'
import DataTable from './DataTable.vue'
import { FIRST_BODY_ROW_INDEX, HEADER_ROW_INDEX, useDataTableGridFocus } from './useDataTableGridFocus'

const fields = ['name', 'category', 'stock'] as const
const records = [
    { id: 'a', name: '钢笔', category: '文具', stock: 10 },
    { id: 'b', name: '铅笔', category: '文具', stock: 20 },
    { id: 'c', name: '水杯', category: '日用', stock: 30 },
]

function mountTable(merge = false) {
    const wrapper = mount(defineComponent(() => () => h(DataTable<(typeof records)[number]>, {
        data: records,
        rowKey: 'id',
        columns: fields.map(id => ({ id, header: id, accessorKey: id })),
        spanMethod: ({ rowIndex, columnIndex }) => {
            const span = 2
            if (!merge || rowIndex >= span || columnIndex >= span) return
            return rowIndex === 0 && columnIndex === 0 ? [span, span] : [0, 0]
        },
    })), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    const header = wrapper.get('thead').element
    const rows = wrapper.findAll('tbody tr').map(row => Array.from(row.element.querySelectorAll('td')))
    return { headers: Array.from(header.querySelectorAll('th')), rows }
}

function mountVirtualGrid(virtualRows: { count: number, indexes?: number[] }) {
    const grid = document.createElement('div')
    grid.setAttribute('role', 'grid')
    grid.setAttribute('data-table-horizontal-scroll', '')
    document.body.append(grid)
    const scrollToIndex = vi.fn()
    const syncStickyHeaderScroll = vi.fn()
    const widths = shallowRef({ left: 0, right: 0 })
    const scope = effectScope()
    const focus = scope.run(() => useDataTableGridFocus({
        gridRef: shallowRef(grid),
        visibleColumnCount: computed(() => fields.length),
        fixedColumnWidths: computed(() => widths.value),
        virtualRows: computed(() => virtualRows),
        virtualScrollRef: shallowRef({ scrollToIndex }),
        syncStickyHeaderScroll,
    }))!
    grid.addEventListener('keydown', focus.moveGridFocus)
    grid.addEventListener('focusout', focus.clearGridPosition)
    grid.addEventListener('click', focus.revealActivatedHeader, true)
    onTestFinished(() => {
        scope.stop()
        grid.remove()
    })

    function mountRow(index: number) {
        const row = document.createElement('div')
        row.setAttribute('role', 'row')
        row.setAttribute('aria-rowindex', String(index))
        const cells = fields.map(field => {
            const cell = document.createElement('div')
            cell.setAttribute('role', index === HEADER_ROW_INDEX ? 'columnheader' : 'gridcell')
            cell.tabIndex = -1
            cell.textContent = field
            row.append(cell)
            return cell
        })
        grid.append(row)
        focus.focusMountedGridRow(row, index)
        return { row, cells }
    }

    const header = mountRow(HEADER_ROW_INDEX)
    const first = mountRow(FIRST_BODY_ROW_INDEX)
    return { grid, header, first, focus, widths, mountRow, scrollToIndex, syncStickyHeaderScroll }
}

describe('DataTable 单元格焦点', () => {
    it('跨行跨列合并后，纵向保留来源列，横向回到进入合并区时所在行', () => {
        const { headers, rows: [top, middle, bottom] } = mountTable(true)
        headers[1].focus()
        press(headers[1], 'ArrowDown')
        expect(document.activeElement).toBe(top[0])
        press(top[0], 'ArrowDown')
        expect(document.activeElement).toBe(bottom[1])
        press(bottom[1], 'ArrowUp')
        expect(document.activeElement).toBe(top[0])
        press(top[0], 'ArrowRight')
        expect(document.activeElement).toBe(middle[2])
        press(middle[2], 'ArrowLeft')
        expect(document.activeElement).toBe(top[0])
    })

    it('表格首尾键和行内首尾键各自定位，RTL 水平方向与视觉顺序一致', () => {
        const { headers, rows: [first, , last] } = mountTable()
        first[0].parentElement!.style.direction = 'rtl'
        first[0].focus()
        press(first[0], 'ArrowLeft')
        expect(document.activeElement).toBe(first[1])
        press(first[1], 'End')
        expect(document.activeElement).toBe(first.at(-1))
        press(first.at(-1)!, 'Home')
        expect(document.activeElement).toBe(first[0])
        press(first[0], 'End', { ctrlKey: true })
        expect(document.activeElement).toBe(last.at(-1))
        press(last.at(-1)!, 'Home', { metaKey: true })
        expect(document.activeElement).toBe(headers[0])
    })

    it('单元格内的编辑操作、嵌套网格和组合键保留自身键盘行为', () => {
        const { rows: [[cell]] } = mountTable()
        const editor = document.createElement('input')
        const nested = document.createElement('div')
        nested.setAttribute('role', 'grid')
        const row = document.createElement('div')
        row.setAttribute('role', 'row')
        nested.append(row)
        cell.append(editor, nested)
        editor.focus()
        expect(press(editor, 'Home').defaultPrevented).toBe(false)
        expect(press(row, 'ArrowDown').defaultPrevented).toBe(false)
        expect(document.activeElement).toBe(editor)
        cell.focus()
        for (const init of [{ isComposing: true }, { altKey: true }, { shiftKey: true }, { ctrlKey: true }]) {
            expect(press(cell, 'ArrowRight', init).defaultPrevented).toBe(false)
        }
        expect(document.activeElement).toBe(cell)
    })

    it('虚拟行挂载前连续输入，焦点落在最后请求的行列', async () => {
        const next = FIRST_BODY_ROW_INDEX + 1
        const last = next + 1
        const { first, header, mountRow, scrollToIndex } = mountVirtualGrid({ count: last })
        const source = first.cells[0]
        source.focus()
        press(source, 'ArrowDown')
        press(source, 'ArrowRight')
        press(source, 'ArrowDown')
        press(source, 'End')
        expect(scrollToIndex.mock.calls).toEqual([[1], [2]])
        mountRow(next)
        await nextTick()
        expect(document.activeElement).toBe(source)
        const target = mountRow(last)
        await nextTick()
        expect(document.activeElement).toBe(target.cells.at(-1))
        press(target.cells.at(-1)!, 'Home', { ctrlKey: true })
        expect(document.activeElement).toBe(header.cells[0])
        expect(scrollToIndex).toHaveBeenLastCalledWith(0)
    })

    it('展开行映射到所属数据项，卸载来源行后仍能落到挂载的详情单元格', async () => {
        const detail = FIRST_BODY_ROW_INDEX + 1
        const next = detail + 1
        const { first, mountRow, scrollToIndex } = mountVirtualGrid({ count: next, indexes: [FIRST_BODY_ROW_INDEX, next] })
        const source = first.cells.at(-1)!
        source.focus()
        press(source, 'ArrowDown')
        expect(scrollToIndex).toHaveBeenCalledWith(0)
        first.row.remove()
        const target = mountRow(detail)
        target.cells[0].setAttribute('aria-colspan', String(fields.length))
        await nextTick()
        expect(document.activeElement).toBe(target.cells[0])
    })

    it.each(['焦点转移', '数据重排'])('%s 后挂载的旧请求不会夺回焦点', async reason => {
        const next = FIRST_BODY_ROW_INDEX + 1
        const { first, header, mountRow, focus } = mountVirtualGrid({ count: next })
        const source = first.cells[0]
        source.focus()
        press(source, 'ArrowDown')
        mountRow(next)
        if (reason === '焦点转移') header.cells[0].focus()
        else focus.resetGridFocus()
        await nextTick()
        expect(document.activeElement).toBe(reason === '焦点转移' ? header.cells[0] : source)
    })

    it('固定列变宽时露出当前编辑器，点击宽表头时仍保留筛选按钮', async () => {
        const { grid, first, header, widths, syncStickyHeaderScroll } = mountVirtualGrid({ count: FIRST_BODY_ROW_INDEX })
        const column = 80
        const viewWidth = fields.length * column
        Object.defineProperties(grid, {
            clientWidth: { value: viewWidth },
            scrollWidth: { value: viewWidth * 2 },
        })
        const editor = document.createElement('input')
        first.cells[1].append(editor)
        vi.spyOn(editor, 'getBoundingClientRect').mockReturnValue(new DOMRect(viewWidth - column, 0, column))
        editor.focus()
        widths.value = { left: column / 2, right: column / 2 }
        await nextTick()
        expect(grid.scrollLeft).toBe(widths.value.right)
        expect(syncStickyHeaderScroll).toHaveBeenCalledWith(grid)

        const wide = header.cells[1]
        const button = document.createElement('button')
        wide.append(button)
        vi.spyOn(wide, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, viewWidth * 2))
        vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(new DOMRect(viewWidth, 0, column / 2))
        button.click()
        expect(grid.scrollLeft).toBe(widths.value.right + column)
    })
})
