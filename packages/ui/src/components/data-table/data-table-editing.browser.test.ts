import { afterEach, describe, expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import { recordResizeObserverErrors } from '@/test/resize-observer-errors'
import Button from '../button/Button.vue'
import Input from '../input/Input.vue'
import Slider from '../slider/Slider.vue'
import DataTable from './DataTable.vue'
import type { DataTableColumn } from './types'
import '../../../dist/styles.css'

interface Row {
    id: number
    name: string
}

const EDITOR_WIDTH = 260
const ID_WIDTH = 80
const ROW_HEIGHT = 40
const LONG_DATA_SIZE = 60
const PINNED_WIDTH = 100
const MIDDLE_WIDTH = 220
const VIEWPORT_WIDTH = 370
const OVERSCROLL_PX = 120
const MERGE_VIEWPORT_WIDTH = 500
const MERGE_COLUMN_WIDTH = 130
const LAYOUT_TOLERANCE_PX = 1

const layouts = [
    { name: '普通', stickyHeader: false, virtualScroll: undefined },
    { name: '吸顶', stickyHeader: true, virtualScroll: undefined },
    { name: '虚拟', stickyHeader: false, virtualScroll: { enabled: true, rowHeight: ROW_HEIGHT } },
    { name: '自动行高虚拟', stickyHeader: false, virtualScroll: { enabled: true, rowHeight: 'auto' } },
] as const

let mounted: ReturnType<typeof mount> | undefined
afterEach(() => mounted?.unmount())

describe.each(layouts)('DataTable $name 布局', ({ stickyHeader, virtualScroll }) => {
    it('展开行里的同名子列独立测量宽度', async () => {
        const data = [{ id: 1, name: 'Alpha' }]
        const columns: DataTableColumn<Row>[] = [
            { id: 'id', header: '编号', accessorKey: 'id', fixed: 'left', width: PINNED_WIDTH, minWidth: PINNED_WIDTH },
            { id: 'name', header: '名称', accessorKey: 'name', fixed: 'left', width: PINNED_WIDTH, minWidth: PINNED_WIDTH },
            { id: 'detail', header: '备注', accessorKey: 'name', width: VIEWPORT_WIDTH, minWidth: VIEWPORT_WIDTH },
        ]
        mounted = mount(defineComponent(() => () => h('div', { style: { width: `${VIEWPORT_WIDTH}px` } }, h(DataTable<Row>, {
            data, columns, rowKey: 'id', expandable: true, stickyHeader, virtualScroll,
        }, {
            'expanded-row': () => h('div', { style: { width: `${MIDDLE_WIDTH}px` } }, h(DataTable<Row>, {
                data, rowKey: 'id', columns: [{ id: 'id', header: '明细编号', accessorKey: 'id', width: MIDDLE_WIDTH }],
            })),
        }))))
        const root = mounted.element
        const viewport = root.querySelector<HTMLElement>('[data-table-horizontal-scroll]')!
        await userEvent.click(page.getByRole('button', { name: '展开 1' }))
        await expect.element(page.getByRole('columnheader', { name: '明细编号' })).toBeInTheDocument()
        const first = viewport.querySelector('[data-table-column-id="id"]')!
        const second = viewport.querySelector('[data-table-column-id="name"]')!
        const gap = () => Math.abs(second.getBoundingClientRect().left - first.getBoundingClientRect().right)
        viewport.scrollLeft = viewport.scrollWidth
        await expect.poll(() => viewport.scrollLeft).toBeGreaterThan(0)
        await expect.poll(gap).toBeLessThan(LAYOUT_TOLERANCE_PX)
        await userEvent.click(page.getByRole('button', { name: '收起 1' }))
        await expect.poll(gap).toBeLessThan(LAYOUT_TOLERANCE_PX)
    })

    it('排序编辑保持同一行的焦点和输入光标，移出虚拟窗口时继续编辑', async () => {
        const resizeErrors = recordResizeObserverErrors()
        const data = ref<Row[]>([
            { id: 1, name: 'Alpha' },
            ...Array.from({ length: LONG_DATA_SIZE }, (_, index) => ({ id: index + 2, name: 'Beta' })),
        ])
        const columns: DataTableColumn<Row>[] = [
            { id: 'id', header: '编号', accessorKey: 'id', width: ID_WIDTH },
            { id: 'name', header: '名称', accessorKey: 'name', width: EDITOR_WIDTH },
        ]
        mounted = mount(defineComponent(() => () => h('div', [h(DataTable<Row>, {
            data: data.value, columns, rowKey: 'id', sortable: true, stickyHeader, virtualScroll,
        }, {
            'cell-name': ({ row }: { row: Row }) => h(Input, {
                'aria-label': `编辑 ${row.id}`,
                modelValue: row.name,
                'onUpdate:modelValue': (name: string) => {
                    data.value = data.value.map(item => item.id === row.id ? { ...item, name } : item)
                },
            }),
        }), h(Button, {}, () => '离开表格')])))
        const grid = page.getByRole('grid')
        await userEvent.click(grid.getByRole('columnheader', { name: '名称' }))
        const editor = grid.getByRole('textbox', { name: '编辑 1', exact: true })
        await expect.element(editor).toBeInTheDocument()
        const input = editor.element() as HTMLInputElement
        input.focus()
        input.select()
        await userEvent.keyboard('Z')
        await expect.poll(() => document.activeElement?.getAttribute('aria-label')).toBe('编辑 1')
        expect((editor.element() as HTMLInputElement).selectionStart).toBe('Z'.length)
        await userEvent.keyboard('ebra')
        expect(data.value[0]?.name).toBe('Zebra')

        const last = editor.element() as HTMLInputElement
        last.setSelectionRange(1, 4, 'backward')
        data.value = data.value.map(row => row.id === 1 ? { ...row, name: 'Aebra' } : row)
        await expect.poll(() => document.activeElement?.getAttribute('aria-label')).toBe('编辑 1')
        const restored = editor.element() as HTMLInputElement
        expect([restored.selectionStart, restored.selectionEnd, restored.selectionDirection]).toEqual([1, 4, 'backward'])

        data.value = data.value.map(row => row.id === 1 ? { ...row, name: 'Zebra' } : row)
        await nextTick()
        const outside = page.getByRole('button', { name: '离开表格' }).element()
        outside.focus()
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
        expect(document.activeElement).toBe(outside)
        expect(resizeErrors).toEqual([])
    })

    it.each(['left', 'right'] as const)('Tab 聚焦的控件避开 %s 固定列', async (side) => {
        const columns: DataTableColumn<Row>[] = [
            { id: 'left', header: '左', width: PINNED_WIDTH, minWidth: PINNED_WIDTH, fixed: 'left' },
            { id: 'first', header: '第一笔', width: MIDDLE_WIDTH, minWidth: MIDDLE_WIDTH, align: 'left' },
            { id: 'second', header: '第二笔', width: MIDDLE_WIDTH, minWidth: MIDDLE_WIDTH, align: 'right' },
            { id: 'right', header: '右', width: PINNED_WIDTH, minWidth: PINNED_WIDTH, fixed: 'right' },
        ]
        const column = side === 'left' ? 'first' : 'second'
        mounted = mount(defineComponent(() => () => h('div', {
            style: { width: `${VIEWPORT_WIDTH}px` },
        }, h(DataTable<Row>, {
            data: [{ id: 1, name: 'Alpha' }], columns, rowKey: 'id', stickyHeader, virtualScroll,
        }, {
            [`cell-${column}`]: () => h('div', { class: side === 'left' ? '' : 'ms-auto' }, [
                h(Button, { size: 'sm' }, () => '编辑'),
            ]),
        }))))
        const grid = page.getByRole('grid')
        const editor = grid.getByRole('button', { name: '编辑' })
        await expect.element(editor).toBeInTheDocument()
        const scroller = mounted.element.querySelector<HTMLElement>('[data-table-horizontal-scroll]')!
        const header = grid.getByRole('columnheader', { name: '左' }).element()
        header.focus()
        scroller.scrollLeft = side === 'left' ? OVERSCROLL_PX : scroller.scrollWidth - scroller.clientWidth - OVERSCROLL_PX
        const currentScroll = scroller.scrollLeft
        const target = editor.element()
        const isExposed = () => {
            const bounds = target.getBoundingClientRect()
            return target.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2))
        }
        expect(isExposed()).toBe(false)
        await userEvent.tab()
        if (virtualScroll && document.activeElement === scroller) await userEvent.tab()
        await expect.element(editor).toHaveFocus()
        await expect.poll(isExposed).toBe(true)
        if (side === 'left') expect(scroller.scrollLeft).toBeLessThan(currentScroll)
        else expect(scroller.scrollLeft).toBeGreaterThan(currentScroll)
    })

    it('滑块和纯文本编辑操作留在单元格内', async () => {
        const onRowClick = vi.fn()
        const row = { id: 1, name: 'Alpha' }
        const columns: DataTableColumn<Row>[] = [
            { id: 'id', header: '编号', accessorKey: 'id', width: ID_WIDTH },
            { id: 'name', header: '名称', width: EDITOR_WIDTH },
        ]
        mounted = mount(defineComponent(() => () => h(DataTable<Row>, {
            data: [row], columns, rowKey: 'id', rowClickable: true, onRowClick, stickyHeader, virtualScroll,
        }, {
            'cell-name': () => h('div', { class: 'w-full' }, [
                h(Slider, { modelValue: [50], 'aria-label': '进度' }),
                h('div', { contenteditable: 'plaintext-only', role: 'textbox', 'aria-label': '备注' }, [
                    h('span', '记录'),
                ]),
            ]),
        })))
        const grid = page.getByRole('grid')
        const slider = grid.getByRole('slider')
        await userEvent.click(slider)
        expect(onRowClick).not.toHaveBeenCalled()
        const editable = grid.getByRole('textbox', { name: '备注' })
        await userEvent.click(editable.element().querySelector('span')!)
        await userEvent.keyboard('{End}{Enter}新记录')
        expect(editable.element().textContent).toContain('新记录')
        expect(onRowClick).not.toHaveBeenCalled()
        await userEvent.click(grid.getByRole('gridcell', { name: '1', exact: true }))
        expect(onRowClick).toHaveBeenCalledExactlyOnceWith(row)
    })
})

it.each(['id', 'name', 'anonymous', 'type-change'] as const)('虚拟行重挂载后按 %s 识别编辑控件', async (identity) => {
    const changesType = identity === 'type-change'
    const firstRow = { id: 1, name: changesType ? '10' : 'Alpha' }
    const movedRow = { ...firstRow, name: changesType ? '30' : 'Zebra' }
    const middleName = changesType ? '20' : 'Beta'
    const data = ref([firstRow, ...Array.from({ length: LONG_DATA_SIZE }, (_, index) => ({ id: index + 2, name: middleName }))])
    const columns: DataTableColumn<Row>[] = [{ id: 'name', header: '名称', accessorKey: 'name', width: EDITOR_WIDTH }]
    const otherInput = vi.fn()
    mounted = mount(defineComponent(() => () => h(DataTable<Row>, {
        data: data.value, columns, rowKey: 'id', sortable: true,
        virtualScroll: { enabled: true, rowHeight: ROW_HEIGHT },
    }, {
        'cell-name': ({ row }: { row: Row }) => [
            row.name === movedRow.name ? h(Input, { 'aria-label': '新增字段', 'onUpdate:modelValue': otherInput }) : null,
            h(Input, {
                key: 'editor',
                id: identity === 'id' || changesType ? `editor-${row.id}` : undefined,
                name: identity === 'name' ? `editor-${row.id}` : undefined,
                'aria-label': `编辑 ${row.id}`,
                type: changesType && row.name === movedRow.name ? 'number' : 'text',
                modelValue: row.name,
            }),
        ],
    })))
    const grid = page.getByRole('grid')
    await userEvent.click(grid.getByRole('columnheader', { name: '名称' }))
    const editor = grid.getByRole('textbox', { name: '编辑 1', exact: true })
    await expect.element(editor).toBeInTheDocument()
    const original = editor.element() as HTMLInputElement
    original.focus()
    const selectionEnd = changesType ? firstRow.name.length : 3
    original.setSelectionRange(1, selectionEnd, 'backward')
    data.value = [movedRow, ...data.value.slice(1)]
    const restoredEditor = changesType ? grid.getByRole('spinbutton', { name: '编辑 1', exact: true }) : editor
    await expect.element(restoredEditor).toBeInTheDocument()
    const remounted = restoredEditor.element() as HTMLInputElement
    expect(remounted).not.toBe(original)
    if (identity === 'anonymous') {
        await expect.poll(() => document.activeElement?.tagName).toBe('BODY')
    } else {
        await expect.poll(() => document.activeElement).toBe(remounted)
        expect([remounted.selectionStart, remounted.selectionEnd, remounted.selectionDirection])
            .toEqual(changesType ? [null, null, null] : [1, selectionEnd, 'backward'])
    }
    await userEvent.keyboard('0')
    expect(otherInput).not.toHaveBeenCalled()
})

it('同一编辑框变为数字输入时保留焦点', async () => {
    const firstRow = { id: 1, name: '10' }
    const data = ref([firstRow, { id: 2, name: '20' }])
    const columns: DataTableColumn<Row>[] = [{ id: 'name', header: '名称', accessorKey: 'name' }]
    mounted = mount(defineComponent(() => () => h(DataTable<Row>, {
        data: data.value, columns, rowKey: 'id', sortable: true,
    }, {
        'cell-name': ({ row }: { row: Row }) => h(Input, {
            'aria-label': `编辑 ${row.id}`,
            type: row.name === '30' ? 'number' : 'text',
            modelValue: row.name,
        }),
    })))
    const grid = page.getByRole('grid')
    await userEvent.click(grid.getByRole('columnheader', { name: '名称' }))
    const editor = grid.getByRole('textbox', { name: '编辑 1', exact: true }).element() as HTMLInputElement
    editor.focus()
    editor.select()
    const restoreSelection = vi.spyOn(editor, 'setSelectionRange')
    try {
        data.value = [{ ...firstRow, name: '30' }, data.value[1]!]
        const result = grid.getByRole('spinbutton', { name: '编辑 1', exact: true })
        await expect.element(result).toHaveFocus()
        expect(result.element()).toBe(editor)
        expect(editor.selectionStart).toBeNull()
        expect(restoreSelection).not.toHaveBeenCalled()
    } finally {
        restoreSelection.mockRestore()
    }
})

it('内容可编辑控件的反向选区随排序移动', async () => {
    const data = ref([{ id: 1, name: 'Alpha' }, { id: 2, name: 'Beta' }])
    const columns: DataTableColumn<Row>[] = [{ id: 'name', header: '名称', accessorKey: 'name' }]
    mounted = mount(defineComponent(() => () => h(DataTable<Row>, {
        data: data.value, columns, rowKey: 'id', sortable: true,
    }, {
        'cell-name': ({ row }: { row: Row }) => h('div', {
            contenteditable: 'plaintext-only',
            role: 'textbox',
            'aria-label': `编辑 ${row.id}`,
        }, row.name),
    })))
    await userEvent.click(page.getByRole('columnheader', { name: '名称' }))
    const editor = page.getByRole('textbox', { name: '编辑 1', exact: true }).element()
    editor.focus()
    const selection = document.getSelection()!
    const anchorOffset = 4
    const focusOffset = 1
    selection.setBaseAndExtent(editor.firstChild!, anchorOffset, editor.firstChild!, focusOffset)
    data.value = [{ id: 1, name: 'Zebra' }, { id: 2, name: 'Beta' }]
    await expect.poll(() => document.activeElement).toBe(editor)
    expect(selection.anchorNode).toBe(editor.firstChild)
    expect(selection.focusNode).toBe(editor.firstChild)
    expect([selection.anchorOffset, selection.focusOffset]).toEqual([anchorOffset, focusOffset])
})

it('首行合并时吸顶表头随列宽和横向滚动对齐', async () => {
    const data = ref([
        { id: 1, name: '首行合并' },
        { id: 2, name: '普通' },
    ])
    const width = ref(MERGE_VIEWPORT_WIDTH)
    const ids = ['city', 'person', 'amount']
    const columns: DataTableColumn<Row>[] = ids.map(id => ({
        id, header: id, accessorKey: 'name', width: MERGE_COLUMN_WIDTH, minWidth: MERGE_COLUMN_WIDTH,
    }))
    mounted = mount(defineComponent(() => () => h('div', { style: { width: `${width.value}px` } }, h(DataTable<Row>, {
        data: data.value, columns, rowKey: 'id', stickyHeader: true,
        spanMethod: ({ row, columnIndex }) => row.id === 1 && columnIndex < 2
            ? columnIndex === 0 ? [1, 2] : [0, 0]
            : undefined,
    }))))
    const root = mounted.element
    const headerCells = Array.from(root.querySelectorAll('[data-table-sticky-header] th'))
    const scroller = root.querySelector<HTMLElement>('[data-table-horizontal-scroll]')!
    const pollAligned = () => expect.poll(() => {
        const plainRow = Array.from(root.querySelectorAll<HTMLTableRowElement>('tbody tr'))
            .find(row => row.cells[0]?.colSpan === 1)!
        return headerCells.every((cell, index) => {
            const actual = plainRow.cells[index]!.getBoundingClientRect()
            const heading = cell.getBoundingClientRect()
            return Math.abs(actual.left - heading.left) < LAYOUT_TOLERANCE_PX
                && Math.abs(actual.width - heading.width) < LAYOUT_TOLERANCE_PX
        })
    }).toBe(true)

    await pollAligned()
    data.value = [...data.value].reverse()
    width.value = VIEWPORT_WIDTH
    await nextTick()
    scroller.scrollLeft = scroller.scrollWidth
    expect(scroller.scrollLeft).toBeGreaterThan(0)
    await pollAligned()
})
