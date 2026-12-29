import { mount } from '@vue/test-utils'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import { dispatchKeydown } from '@/test/keyboard'
import { layoutOptionViewport } from '@/test/option-viewport'
import Command from './Command.vue'
import CommandInput from './CommandInput.vue'
import CommandList from './CommandList.vue'
import CommandItem from './CommandItem.vue'

const labels = ['新建', '打开', '导入', '保存', '打印', '设置']
const visibleRows = 2

async function mountCommands({ disabled = '', rows = visibleRows } = {}) {
    const select = vi.fn()
    const showList = ref(true)
    const wrapper = mount(defineComponent(() => () => h(Command, null, () => [
        h(CommandInput),
        showList.value && h(CommandList, null, () => labels.map(value =>
            h(CommandItem, { value, key: value, disabled: value === disabled, onSelect: select }, () => value),
        )),
    ])), { attachTo: document.body })
    onTestFinished(() => wrapper.unmount())
    await nextTick()
    const input = wrapper.get<HTMLInputElement>('input').element
    const list = wrapper.get<HTMLElement>('[data-slot="command-list"]').element
    const items = Array.from(list.querySelectorAll<HTMLElement>('[role="option"]'))
    const layout = layoutOptionViewport(list, items, rows)
    const active = () => input.getAttribute('aria-activedescendant')
    const press = async (key: string) => {
        const event = dispatchKeydown(input, key)
        await nextTick()
        return event
    }
    input.focus()
    await press('Home')
    expect(active()).toBe(items[0].id)
    return { list, input, items, active, press, select, showList, ...layout }
}

describe('Command 搜索时的列表导航', () => {
    it('翻页清除旧高亮，回车不会触发屏幕外命令，向下从可见的可用项继续', async () => {
        const { list, input, items, active, press, pageHeight, select } = await mountCommands({ disabled: '导入' })
        expect((await press('PageDown')).defaultPrevented).toBe(true)
        expect(list.scrollTop).toBe(pageHeight)
        expect(active()).toBeNull()
        expect((await press('Enter')).defaultPrevented).toBe(true)
        expect(select).not.toHaveBeenCalled()
        await press('ArrowDown')
        expect(active()).toBe(items[visibleRows + 1].id)
        expect(document.activeElement).toBe(input)
        await press('Enter')
        expect(select).toHaveBeenCalledOnce()
    })

    it('部分露出的命令保留高亮，完全滚出后按上箭头从当前页底部继续', async () => {
        const { list, items, active, press, rowHeight, pageHeight } = await mountCommands()
        const scrollTo = async (top: number) => {
            list.scrollTop = top
            list.dispatchEvent(new Event('scroll'))
            await nextTick()
        }
        await scrollTo(rowHeight / 2)
        expect(active()).toBe(items[0].id)
        await scrollTo(pageHeight)
        expect(active()).toBeNull()
        await press('ArrowUp')
        expect(active()).toBe(items[visibleRows * 2 - 1].id)
        await press('PageUp')
        expect(list.scrollTop).toBe(0)
        expect(active()).toBeNull()
        await press('End')
        expect(active()).toBe(items.at(-1)!.id)
    })

    it('停在首屏边界时保留高亮，移除列表后释放翻页处理', async () => {
        const { list, items, showList, active, press } = await mountCommands()
        await press('PageUp')
        expect(active()).toBe(items[0].id)
        showList.value = false
        await nextTick()
        expect(list.isConnected).toBe(false)
        expect((await press('PageDown')).defaultPrevented).toBe(false)
        expect(list.scrollTop).toBe(0)
    })

    it('内容一屏可见时保留页面翻页键的默认行为', async () => {
        const { list, items, active, press } = await mountCommands({ rows: labels.length })
        expect((await press('PageDown')).defaultPrevented).toBe(false)
        expect(list.scrollTop).toBe(0)
        expect(active()).toBe(items[0].id)
    })
})
