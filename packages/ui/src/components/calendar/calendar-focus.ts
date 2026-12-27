import { getMutationObserverCtor, requestAnimationFrame } from '@/lib/env'

const ENABLED_DAY = '.vc-day.in-month .vc-day-content[aria-disabled="false"]'

// 浮层定位完成后再揭示当前焦点，避免滚动到用户已经离开的日期。
export function revealCalendarFocus(entry: HTMLElement) {
    requestAnimationFrame(() => {
        if (entry.ownerDocument.activeElement === entry) entry.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    })
}

function focusCalendarDay(panel: HTMLElement) {
    const day = panel.querySelector<HTMLElement>(`${ENABLED_DAY}[aria-pressed="true"]`)
        ?? panel.querySelector<HTMLElement>(`${ENABLED_DAY}[tabindex="0"]`)
        ?? panel.querySelector<HTMLElement>(ENABLED_DAY)
    if (!day) return false
    day.focus({ preventScroll: true })
    revealCalendarFocus(day)
    return true
}

export function focusCalendarPanel(event: Event) {
    const root = event.target
    if (!(root instanceof HTMLElement)) return
    const panel = root.matches('[role="dialog"]') ? root : root.querySelector<HTMLElement>('[role="dialog"]')
    if (!panel || panel.querySelector('[role="option"]:not(:disabled, [tabindex="-1"])')) return
    event.preventDefault()
    focusAvailableDate(panel)
}

export function focusAvailableDate(panel: HTMLElement) {
    if (focusCalendarDay(panel)) return

    // 日历异步加载期间先将键盘交给面板，用户移动焦点后不再接管。
    panel.focus({ preventScroll: true })
    const Observer = getMutationObserverCtor()
    if (!Observer) return
    const observer = new Observer(() => {
        if (panel.ownerDocument.activeElement !== panel || panel.dataset.state === 'closed' || focusCalendarDay(panel)) {
            observer.disconnect()
        }
    })
    panel.addEventListener('blur', () => observer.disconnect(), { once: true })
    observer.observe(panel, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] })
}

export const GRID_ENTRY = '[role="gridcell"][tabindex="0"]:enabled'

export function focusCalendarGrid(event: Event) {
    if (!(event.target instanceof HTMLElement)) return
    const entry = event.target.querySelector<HTMLElement>(GRID_ENTRY)
    if (!entry) return
    event.preventDefault()
    entry.focus({ preventScroll: true })
    revealCalendarFocus(entry)
}
