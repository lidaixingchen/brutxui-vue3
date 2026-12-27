import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { page, userEvent } from 'vitest/browser'
import { mount } from '@/test/browser-mount'
import Button from '../button/Button.vue'
import DataTable from './DataTable.vue'
import '../../../dist/styles.css'

interface Row {
    id: number
    name: string
}

afterEach(() => {
    vi.restoreAllMocks()
})

function mountTallRows() {
    // 触控版 iPadOS 在桌面平台标识下延后补偿滚动位置。
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
    vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(1)
    const rowCount = 90
    const contentHeight = 90
    const columnWidth = 160
    const data = Array.from({ length: rowCount }, (_, index) => ({ id: index + 1, name: `记录 ${index + 1}` }))
    const wrapper = mount(defineComponent(() => () => h('div', [
        h(DataTable<Row>, {
            data, rowKey: 'id', selectable: true, virtualScroll: { enabled: true },
            columns: [{ id: 'name', header: '名称', accessorKey: 'name', width: columnWidth }],
        }, {
            'cell-name': ({ row }: { row: Row }) => h('div', { style: { height: `${contentHeight}px` } }, row.name),
        }),
        h(Button, {}, () => '完成'),
    ])))
    onTestFinished(wrapper.unmount)
    const grid = page.getByRole('grid')
    const header = grid.getByRole('columnheader', { name: '名称' })
    const first = grid.getByRole('gridcell', { name: data[0]!.name, exact: true })
    const last = grid.getByRole('gridcell', { name: data.at(-1)!.name, exact: true })
    return { grid, header, first, last }
}

it('触屏虚拟行测量时保留跳到末行的键盘焦点请求', async () => {
    const { grid, header, first, last } = mountTallRows()
    await expect.element(first).toBeVisible()
    header.element().focus()
    await userEvent.keyboard('{Control>}{End}{/Control}')
    await expect.element(last).toHaveFocus()
    await expect.poll(() => {
        const cell = last.element()
        const bounds = cell.getBoundingClientRect()
        return cell.contains(document.elementFromPoint(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2))
    }).toBe(true)
    await userEvent.keyboard('{Control>}{Home}{/Control}')
    await expect.element(grid.getByRole('columnheader').first()).toHaveFocus()
})

it('挂载期间焦点离开网格时尊重用户选择', async () => {
    const { header, first, last } = mountTallRows()
    await expect.element(first).toBeVisible()
    const button = page.getByRole('button', { name: '完成' })
    header.element().focus()
    header.element().dispatchEvent(new KeyboardEvent('keydown', { key: 'End', ctrlKey: true, bubbles: true }))
    button.element().focus({ preventScroll: true })
    await expect.element(last).toBeInTheDocument()
    await expect.element(button).toHaveFocus()
})
