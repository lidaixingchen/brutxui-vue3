import { enabledOptionSelector, firstVisibleIndex, scrollOptionPage } from '@/lib/option-viewport'
import { getComputedStyle } from '@/lib/env'
import { createSelectionKeyTarget } from '@/lib/selection-key-target'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'

export const SelectOptionTarget = createSelectionKeyTarget('div', canHandleSelectionKey)

// 与 Reka 的连续输入窗口保持一致，区分独立确认键和多词检索中的空格。
const TYPEAHEAD_INTERVAL_MS = 1000

function canScroll(viewport: HTMLElement, up: boolean) {
    return up
        ? viewport.scrollTop > 0
        : viewport.scrollTop + viewport.clientHeight < viewport.scrollHeight
}

function focusList(viewport: HTMLElement) {
    viewport.closest<HTMLElement>('[role="listbox"]')?.focus({ preventScroll: true })
}

function browseList(viewport: HTMLElement, key: string) {
    if (key === 'Home' || key === 'End') {
        viewport.scrollTop = key === 'Home' ? 0 : viewport.scrollHeight
        return
    }
    const up = key === 'ArrowUp' || key === 'PageUp'
    if (!canScroll(viewport, up)) return
    if (key === 'PageUp' || key === 'PageDown') {
        focusList(viewport)
        scrollOptionPage(viewport, key)
        return
    }
    const page = viewport.clientHeight
    const item = viewport.querySelector<HTMLElement>('[role="option"]') ?? viewport.firstElementChild
    const line = item && Number.parseFloat(getComputedStyle(item)?.lineHeight ?? '')
    const step = Math.min(page, line || page)
    viewport.scrollTop += up ? -step : step
}

export function createSelectNavigation(getViewport: () => HTMLElement | undefined, isOpen: () => boolean) {
    const typedAt = new WeakMap<HTMLElement, number>()

    function handleTextKey(event: KeyboardEvent, viewport: HTMLElement) {
        if (event.ctrlKey || event.altKey || event.metaKey) return
        if (event.isComposing || event.defaultPrevented || (event.shiftKey && event.key === ' ')) {
            event.stopImmediatePropagation()
            return
        }
        const last = typedAt.get(viewport)
        // 选项在下一次更新时确认。独立空格不能先进入列表的检索缓冲区。
        if (event.key === ' ' && (last === undefined || event.timeStamp - last >= TYPEAHEAD_INTERVAL_MS)) {
            event.stopImmediatePropagation()
            return
        }
        typedAt.set(viewport, event.timeStamp)
    }

    function revealOption(viewport: HTMLElement, option: HTMLElement) {
        if (!isOpen() || option.ownerDocument.activeElement !== option) return
        const row = option.getBoundingClientRect()
        const bounds = viewport.getBoundingClientRect()
        const room = bounds.height - row.height
        if (room < 0 || (row.top >= bounds.top && row.bottom <= bounds.bottom)) return
        const style = getComputedStyle(viewport)
        if (!style) return
        // 留出列表边距，让到达首尾时对应的滚动箭头也能收起。
        if (row.top < bounds.top) {
            const padding = Number.parseFloat(style.paddingTop)
            viewport.scrollTop -= Math.ceil(bounds.top - row.top + Math.min(padding, room))
        } else if (row.bottom > bounds.bottom) {
            const padding = Number.parseFloat(style.paddingBottom)
            viewport.scrollTop += Math.ceil(row.bottom - bounds.bottom + Math.min(padding, room))
        }
    }

    function handleWheel(event: WheelEvent) {
        if (event.defaultPrevented || !event.deltaY || event.ctrlKey || event.shiftKey || event.metaKey) return
        const viewport = getViewport()
        if (!viewport || !viewport.contains(event.target as Node)) return
        const active = viewport.ownerDocument.activeElement
        if (!active?.matches(enabledOptionSelector) || !viewport.contains(active)) return

        // 滚动箭头可能在 scroll 事件前挂载并拉回焦点行，先把焦点交给列表。
        if (canScroll(viewport, event.deltaY < 0)) focusList(viewport)
    }

    function handleOptionNavigation(event: KeyboardEvent) {
        const { key, target } = event
        if (key.length !== 1 && !['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) return
        const paging = key === 'PageUp' || key === 'PageDown'
        if (paging && (event.ctrlKey || event.metaKey || event.altKey)) return
        const viewport = getViewport()
        if (!(target instanceof HTMLElement) || !viewport) return
        const onList = target === viewport || target === viewport.closest('[role="listbox"]')
        if (!onList && !(target.matches(enabledOptionSelector) && viewport.contains(target))) return
        if (key.length === 1) return handleTextKey(event, viewport)

        // 原语会在定时器中移动焦点。当前按键内完成导航，让紧随其后的确认键落在新选项上。
        event.stopImmediatePropagation()
        if (!canHandleSelectionKey(event)) return
        event.preventDefault()
        const options = paging ? [] : Array.from(viewport.querySelectorAll<HTMLElement>(enabledOptionSelector))
        if (!options.length) {
            browseList(viewport, key)
            return
        }
        if (key === 'ArrowUp' || key === 'End') options.reverse()
        const jump = key === 'Home' || key === 'End'
        const start = jump ? 0 : onList
            ? firstVisibleIndex(viewport, options, key === 'ArrowDown')
            : options.indexOf(target) + 1
        for (const option of options.slice(start)) {
            option.focus()
            if (option.ownerDocument.activeElement !== option) continue
            // 部分可见的行可能不会触发原生滚动。先露出整行，再按滚动箭头切换后的空间校正。
            revealOption(viewport, option)
            option.ownerDocument.defaultView?.requestAnimationFrame(() => revealOption(viewport, option))
            break
        }
    }

    return { handleWheel, handleOptionNavigation, revealOption }
}
