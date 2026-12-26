import { canHandleSelectionKey } from './selection-keyboard'

export const enabledOptionSelector = '[role="option"]:not([data-disabled], [aria-disabled="true"])'

export function scrollOptionPage(viewport: Element, key: 'PageDown' | 'PageUp') {
    const previous = viewport.scrollTop
    viewport.scrollTop += key === 'PageDown' ? viewport.clientHeight : -viewport.clientHeight
    return viewport.scrollTop !== previous
}

export function isOptionOutsideViewport(viewport: Element, option: Element) {
    const row = option.getBoundingClientRect()
    const bounds = viewport.getBoundingClientRect()
    return row.bottom <= bounds.top || row.top >= bounds.bottom
}

// 选项按导航方向排列，优先从视口内完整露出起始边的选项开始。
export function firstVisibleIndex(viewport: Element, options: Element[], down: boolean) {
    const bounds = viewport.getBoundingClientRect()
    const index = options.findIndex(option => {
        const row = option.getBoundingClientRect()
        return down ? row.top >= bounds.top : row.bottom <= bounds.bottom
    })
    return index < 0 ? options.length - 1 : index
}

// 焦点留在触发器或搜索框时，通过翻页键阅读长提示。
export function pageSelectionMessage(event: KeyboardEvent, message: HTMLElement | null) {
    if (!message || !canHandleSelectionKey(event)) return
    if (event.key !== 'PageDown' && event.key !== 'PageUp') return
    if (message.scrollHeight <= message.clientHeight) return
    event.preventDefault()
    scrollOptionPage(message, event.key)
}
