import type { NativeElementAttributes } from './native-element-attributes'
import { requestAnimationFrame, scrollIntoView } from './env'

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

const openingPanels = new WeakMap<HTMLElement, { customFocus: boolean }>()

/** 调用方先于面板处理自动聚焦。记录此时的取消状态，面板自身也可能接管原语的默认行为。 */
export function beginModalFocus(event: Event, attach: (element: HTMLElement) => void) {
    const panel = event.target as HTMLElement
    attach(panel)
    const opening = { customFocus: event.defaultPrevented }
    openingPanels.set(panel, opening)
    requestAnimationFrame(() => {
        if (openingPanels.get(panel) === opening) openingPanels.delete(panel)
    })
}

function revealModalItem(viewport: HTMLElement, focused: HTMLElement) {
    if (focused === viewport || viewport.ownerDocument.activeElement !== focused) return
    if (viewport.scrollHeight <= viewport.clientHeight) return

    const top = viewport.getBoundingClientRect().top + viewport.clientTop
    const bottom = top + viewport.clientHeight
    const rect = focused.getBoundingClientRect()
    if (rect.top >= top && rect.bottom <= bottom) return
    const panel = viewport.closest<HTMLElement>('[data-dialog-surface], [role="alertdialog"], [role="dialog"]') ?? viewport
    const opening = openingPanels.get(panel)
    if (opening?.customFocus) return
    const outside = rect.bottom <= top || rect.top >= bottom
    if (opening && outside) {
        panel.focus({ preventScroll: true })
    } else if (focused.matches(':focus-visible') && (outside || rect.height <= viewport.clientHeight)) {
        scrollIntoView(focused, { block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
}

/** 等待打开回调完成，业务方可以接管初始焦点及滚动位置。 */
function revealModalFocus(event: FocusEvent) {
    const viewport = event.currentTarget as HTMLElement
    const focused = event.target as HTMLElement
    queueMicrotask(() => revealModalItem(viewport, focused))
}

/** 在捕获阶段记录 Tab，避免与焦点域的冒泡监听合并。唯一控件循环时不会再派发 focusin。 */
function revealModalTab(event: KeyboardEvent) {
    if (event.key !== 'Tab') return
    const viewport = event.currentTarget as HTMLElement
    const focused = event.target as HTMLElement
    if (focused === viewport || viewport.scrollHeight <= viewport.clientHeight) return
    requestAnimationFrame(() => {
        if (event.defaultPrevented) revealModalItem(viewport, focused)
    })
}

export const modalFocusListeners = {
    onFocusin: revealModalFocus,
    onKeydownCapture: revealModalTab,
} satisfies NativeElementAttributes
