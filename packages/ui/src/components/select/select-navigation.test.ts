import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { dispatchKeydown as press } from '@/test/keyboard'
import { layoutOptionViewport } from '@/test/option-viewport'
import { createSelectNavigation } from './select-navigation'

const labels = ['设计', '开发', '测试', '发布', '文档', '支持']
const visibleRows = 2

function mountList() {
    const list = document.createElement('div')
    const viewport = document.createElement('div')
    list.setAttribute('role', 'listbox')
    list.tabIndex = -1
    viewport.style.padding = '0px'
    list.append(viewport)
    const items = labels.map(label => {
        const item = document.createElement('div')
        item.setAttribute('role', 'option')
        item.tabIndex = -1
        item.textContent = label
        viewport.append(item)
        return item
    })
    document.body.append(list)
    const layout = layoutOptionViewport(viewport, items, visibleRows)
    const navigation = createSelectNavigation(() => viewport, () => !list.hidden)
    list.addEventListener('keydown', navigation.handleOptionNavigation)
    list.addEventListener('wheel', navigation.handleWheel)
    onTestFinished(() => list.remove())
    return { list, viewport, items, ...layout, ...navigation }
}

describe('Select 选项导航', () => {
    it('连续按键立即切换焦点，跳过两种禁用项及无法聚焦的选项', () => {
        const { list, items } = mountList()
        const [first, disabled, ariaDisabled, inert, next] = items
        disabled.setAttribute('data-disabled', '')
        ariaDisabled.setAttribute('aria-disabled', 'true')
        vi.spyOn(inert, 'focus').mockImplementation(() => {})
        list.focus()
        expect(press(list, 'Home').defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(first)
        press(first, 'ArrowDown')
        expect(document.activeElement).toBe(next)
        press(next, 'ArrowUp')
        expect(document.activeElement).toBe(first)
        press(first, 'End')
        expect(document.activeElement).toBe(items.at(-1))
    })

    it('滚动后从可见行继续，部分可见的选项按两侧内边距完整露出', () => {
        const { list, viewport, items, rowHeight } = mountList()
        const [first, second, third] = items
        const padding = rowHeight / 4
        viewport.style.padding = `${padding}px`
        viewport.scrollTop = rowHeight / 2
        list.focus()
        press(list, 'ArrowDown')
        expect(document.activeElement).toBe(second)
        press(second, 'ArrowUp')
        expect(document.activeElement).toBe(first)
        expect(viewport.scrollTop).toBe(0)
        viewport.scrollTop = rowHeight / 2
        list.focus()
        press(viewport, 'ArrowUp')
        expect(document.activeElement).toBe(second)
        press(second, 'ArrowDown')
        expect(document.activeElement).toBe(third)
        expect(viewport.scrollTop).toBe(rowHeight + padding)
    })

    it('动画帧按最新位置校正焦点行，焦点已转移或面板已关闭时保留滚动位置', async () => {
        const { items, list, viewport, rowHeight, revealOption } = mountList()
        const [first] = items
        first.focus()
        press(first, 'ArrowDown')
        viewport.scrollTop = rowHeight * visibleRows
        await new Promise<number>(resolve => requestAnimationFrame(resolve))
        expect(viewport.scrollTop).toBe(rowHeight)
        list.focus()
        revealOption(viewport, first)
        expect(viewport.scrollTop).toBe(rowHeight)
        first.focus()
        list.hidden = true
        revealOption(viewport, first)
        expect(viewport.scrollTop).toBe(rowHeight)
    })

    it('分页把焦点交给列表，抵达首尾后继续翻页保持当前项', () => {
        const { list, viewport, items, pageHeight, maxScroll } = mountList()
        const first = items[0]
        const last = items.at(-1)!
        first.focus()
        press(first, 'PageUp')
        expect(document.activeElement).toBe(first)
        press(first, 'PageDown')
        expect(document.activeElement).toBe(list)
        expect(viewport.scrollTop).toBe(pageHeight)
        press(list, 'PageUp')
        expect(viewport.scrollTop).toBe(0)
        press(list, 'End')
        expect(viewport.scrollTop).toBe(maxScroll)
        press(last, 'PageDown')
        expect(document.activeElement).toBe(last)
    })

    it('没有可选项时按行浏览提示，缺少行高时按页浏览', () => {
        const { list, viewport, items, rowHeight, pageHeight, maxScroll } = mountList()
        items.forEach(item => item.setAttribute('aria-disabled', 'true'))
        items[0].style.lineHeight = `${rowHeight}px`
        list.focus()
        press(list, 'ArrowDown')
        expect(viewport.scrollTop).toBe(rowHeight)
        press(list, 'ArrowUp')
        expect(viewport.scrollTop).toBe(0)
        items.forEach(item => item.removeAttribute('role'))
        items[0].style.lineHeight = 'normal'
        press(list, 'ArrowDown')
        expect(viewport.scrollTop).toBe(pageHeight)
        press(list, 'End')
        expect(viewport.scrollTop).toBe(maxScroll)
        press(list, 'Home')
        expect(viewport.scrollTop).toBe(0)
        expect(document.activeElement).toBe(list)
    })

    it('滚轮仅在列表可以向对应方向滚动时移走选项焦点', () => {
        const { list, viewport, items, maxScroll } = mountList()
        const wheel = (deltaY: number, modifier?: 'ctrlKey' | 'shiftKey' | 'metaKey') => {
            const event = new WheelEvent('wheel', { deltaY, bubbles: true })
            if (modifier) Object.defineProperty(event, modifier, { value: true })
            viewport.dispatchEvent(event)
        }
        items[0].focus()
        wheel(-1)
        for (const modifier of ['ctrlKey', 'shiftKey', 'metaKey'] as const) wheel(1, modifier)
        wheel(0)
        expect(document.activeElement).toBe(items[0])
        wheel(1)
        expect(document.activeElement).toBe(list)
        viewport.scrollTop = maxScroll
        const last = items.at(-1)!
        last.focus()
        wheel(1)
        expect(document.activeElement).toBe(last)
        wheel(-1)
        expect(document.activeElement).toBe(list)
    })

    it('单独空格用于确认，多词检索窗口内的空格交给原语', () => {
        const { list, items } = mountList()
        const received: string[] = []
        list.addEventListener('keydown', event => received.push(event.key))
        const [item] = items
        const send = (key: string, timeStamp: number) => {
            const event = new KeyboardEvent('keydown', { key, bubbles: true })
            Object.defineProperty(event, 'timeStamp', { value: timeStamp })
            item.dispatchEvent(event)
        }
        const second = 1000
        send(' ', 0)
        send('a', second)
        send(' ', second + second / 2)
        send(' ', second * 3)
        press(item, ' ', { shiftKey: true })
        press(item, 'b', { isComposing: true })
        expect(received).toEqual(['a', ' '])
    })

    it('保留浏览器快捷键、输入法和嵌套控件的按键处理', () => {
        const { items, viewport } = mountList()
        const [first, disabled] = items
        const input = document.createElement('input')
        viewport.append(input)
        disabled.setAttribute('data-disabled', '')
        first.focus()
        expect(press(first, 'ArrowDown', { isComposing: true }).defaultPrevented).toBe(false)
        expect(press(first, 'PageDown', { ctrlKey: true }).defaultPrevented).toBe(false)
        expect(press(first, 'Escape').defaultPrevented).toBe(false)
        expect(press(disabled, 'End').defaultPrevented).toBe(false)
        expect(document.activeElement).toBe(first)
        input.focus()
        expect(press(input, 'Home').defaultPrevented).toBe(false)
        expect(document.activeElement).toBe(input)
        expect(viewport.scrollTop).toBe(0)
    })
})
