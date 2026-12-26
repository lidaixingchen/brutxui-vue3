import { scrollIntoView } from './env'

/** 浏览器可能将只露出一部分的焦点项视为可见。仅在可视区能容纳整项时补足纵向滚动。 */
function revealPartialItem(item: Element, top: number, bottom: number) {
    const bounds = item.getBoundingClientRect()
    if (bounds.height > bottom - top || bounds.bottom <= top || bounds.top >= bottom) return
    if (bounds.top < top || bounds.bottom > bottom) {
        scrollIntoView(item, { block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
}

export function revealKeyboardFocus(event: FocusEvent, region?: Element | null) {
    const focused = event.currentTarget as HTMLElement
    if (!focused.matches(':focus-visible')) return
    const item = region ?? focused
    revealPartialItem(item, 0, item.ownerDocument.documentElement.clientHeight)
}

/** 在滚动面板上监听 focusin，按面板内沿判断后代控件的可见范围。 */
export function revealPanelFocus(event: FocusEvent) {
    const panel = event.currentTarget as HTMLElement
    const focused = event.target as Element
    if (focused === panel || !focused.matches(':focus-visible') || panel.scrollHeight <= panel.clientHeight) return
    const top = panel.getBoundingClientRect().top + panel.clientTop
    revealPartialItem(focused, top, top + panel.clientHeight)
}
