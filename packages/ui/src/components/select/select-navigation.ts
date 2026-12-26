import { getComputedStyle } from '@/lib/env'

export const enabledOptionSelector = '[role="option"]:not([data-disabled], [aria-disabled="true"])'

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
    const page = viewport.clientHeight
    if (key === 'PageUp' || key === 'PageDown') {
        focusList(viewport)
        viewport.scrollTop += up ? -page : page
        return
    }
    const item = viewport.querySelector<HTMLElement>('[role="option"]') ?? viewport.firstElementChild
    const line = item && Number.parseFloat(getComputedStyle(item)?.lineHeight ?? '')
    const step = Math.min(page, line || page)
    viewport.scrollTop += up ? -step : step
}

function firstVisibleIndex(viewport: HTMLElement, options: HTMLElement[], down: boolean) {
    const bounds = viewport.getBoundingClientRect()
    const index = options.findIndex(option => {
        const row = option.getBoundingClientRect()
        return down ? row.top >= bounds.top : row.bottom <= bounds.bottom
    })
    return index < 0 ? options.length - 1 : index
}

export function createSelectNavigation(getViewport: () => HTMLElement | undefined, isOpen: () => boolean) {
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
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(key)) return
        const paging = key === 'PageUp' || key === 'PageDown'
        if (paging && (event.ctrlKey || event.metaKey || event.altKey)) return
        const viewport = getViewport()
        if (!(target instanceof HTMLElement) || !viewport) return
        const onList = target === viewport || target === viewport.closest('[role="listbox"]')
        if (!onList && !(target.matches(enabledOptionSelector) && viewport.contains(target))) return

        // 原语会在定时器中移动焦点。当前按键内完成导航，让紧随其后的确认键落在新选项上。
        event.stopImmediatePropagation()
        if (event.defaultPrevented || event.isComposing) return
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
