import { scrollIntoView } from './env'

/** 浏览器可能将只露出一部分的焦点项视为可见。仅在视口能容纳整项时补足纵向滚动。 */
export function revealKeyboardFocus(event: FocusEvent, region?: Element | null) {
    const focused = event.currentTarget as HTMLElement
    if (!focused.matches(':focus-visible')) return
    const item = region ?? focused
    const bounds = item.getBoundingClientRect()
    const height = item.ownerDocument.documentElement.clientHeight
    if (bounds.height > height || bounds.bottom <= 0 || bounds.top >= height) return
    if (bounds.top < 0 || bounds.bottom > height) {
        scrollIntoView(item, { block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
}
