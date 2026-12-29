import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { useDataTableEditorFocus } from './useDataTableEditorFocus'

const rowKey = 'string:design'
const targetIndex = 7
const content = '组件设计稿'

function mountEditorGrid() {
    const scrollToIndex = vi.fn(() => true)
    let focus!: ReturnType<typeof useDataTableEditorFocus>
    const wrapper = mount(defineComponent(() => {
        focus = useDataTableEditorFocus(scrollToIndex)
        return () => h('div', { role: 'grid' })
    }), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    const grid = wrapper.get<HTMLElement>('[role="grid"]').element
    function mountRow(...editors: HTMLElement[]) {
        const row = document.createElement('div')
        const cell = document.createElement('div')
        row.dataset.tableRowKey = rowKey
        cell.dataset.tableColumnId = 'title'
        cell.append(...editors)
        row.append(cell)
        grid.append(row)
        return row
    }
    function preserve(index = targetIndex) {
        focus.preserveEditorFocus(grid, key => key === rowKey ? index : -1)
    }
    return { grid, mountRow, preserve, scrollToIndex, restore: focus.restoreMountedEditor }
}

function field(name = '') {
    const input = document.createElement('input')
    input.value = content
    if (name) input.name = name
    return input
}

describe('DataTable 编辑焦点与选区', () => {
    it.each(['id', 'name'] as const)('重排后以稳定的 %s 定位编辑器并恢复反向选区', async key => {
        const { mountRow, preserve, scrollToIndex } = mountEditorGrid()
        const source = field()
        source[key] = 'title'
        const row = mountRow(source, field('summary'))
        source.focus()
        const start = content.indexOf('设')
        const end = content.indexOf('稿')
        source.setSelectionRange(start, end, 'backward')
        preserve()
        row.remove()
        const target = field()
        target[key] = source[key]
        mountRow(field('summary'), target)
        await nextTick()
        expect(document.activeElement).toBe(target)
        expect(target.value.slice(target.selectionStart!, target.selectionEnd!)).toBe('设计')
        expect(target.selectionDirection).toBe('backward')
        expect(scrollToIndex).not.toHaveBeenCalled()
    })

    it('匿名输入的动态标识变化时只恢复到唯一同类控件', async () => {
        const { mountRow, preserve } = mountEditorGrid()
        const source = field()
        source.id = 'generated-first'
        const row = mountRow(source)
        source.focus()
        preserve()
        row.remove()
        const target = field()
        target.id = 'generated-second'
        const number = field()
        number.type = 'number'
        mountRow(number, target)
        await nextTick()
        expect(document.activeElement).toBe(target)
        preserve()
        target.replaceWith(field(), field())
        await nextTick()
        expect(document.activeElement).toBe(document.body)
    })

    it('同名候选多于一个时不将输入焦点交给任意一项', async () => {
        const { mountRow, preserve } = mountEditorGrid()
        const source = field('title')
        const row = mountRow(source)
        source.focus()
        preserve()
        row.remove()
        mountRow(field(source.name), field(source.name))
        await nextTick()
        expect(document.activeElement).toBe(document.body)
    })

    it('虚拟行移出窗口时跟随最新排序，一次滚动后在对应行恢复光标', async () => {
        const { mountRow, preserve, scrollToIndex, restore } = mountEditorGrid()
        const editor = document.createElement('textarea')
        editor.value = content
        const row = mountRow(editor)
        editor.focus()
        const caret = content.indexOf('稿')
        editor.setSelectionRange(caret, caret)
        preserve()
        row.remove()
        await nextTick()
        const newIndex = targetIndex + 1
        preserve(newIndex)
        await new Promise<number>(resolve => requestAnimationFrame(resolve))
        expect(scrollToIndex.mock.calls).toEqual([[newIndex]])
        const target = document.createElement('textarea')
        target.value = content
        restore(mountRow(target))
        await nextTick()
        expect(document.activeElement).toBe(target)
        expect([target.selectionStart, target.selectionEnd]).toEqual([caret, caret])
    })

    it.each(['移焦', '移除数据'])('%s 会取消虚拟行的滚动与后续恢复', async action => {
        const { grid, mountRow, preserve, restore, scrollToIndex } = mountEditorGrid()
        const source = field()
        const other = document.createElement('button')
        grid.append(other)
        const row = mountRow(source)
        source.focus()
        preserve()
        row.remove()
        await nextTick()
        if (action === '移焦') other.focus()
        else preserve(-1)
        const expected = document.activeElement
        restore(mountRow(field()))
        await new Promise<number>(resolve => requestAnimationFrame(resolve))
        expect(scrollToIndex).not.toHaveBeenCalled()
        expect(document.activeElement).toBe(expected)
    })

    it('富文本重挂载后沿子节点路径恢复选区，端点限制在新文本长度内', async () => {
        const { mountRow, preserve } = mountEditorGrid()
        function editable(text: string) {
            const node = document.createElement('div')
            node.contentEditable = 'true'
            node.tabIndex = 0
            const strong = document.createElement('strong')
            strong.textContent = text
            node.append(strong)
            return node
        }
        const source = editable(content)
        const row = mountRow(source)
        source.focus()
        const selection = document.getSelection()!
        onTestFinished(() => selection.removeAllRanges())
        const text = source.firstChild!.firstChild!
        selection.setBaseAndExtent(text, 0, text, content.length)
        preserve()
        row.remove()
        const shortened = '组件'
        const target = editable(shortened)
        mountRow(target)
        await nextTick()
        expect(document.activeElement).toBe(target)
        expect(selection.anchorNode).toBe(target.firstChild!.firstChild)
        expect(selection.focusOffset).toBe(shortened.length)
    })
})
