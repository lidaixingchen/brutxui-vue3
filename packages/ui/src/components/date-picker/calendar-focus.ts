import { getMutationObserverCtor, requestAnimationFrame } from '@/lib/env'

const ENABLED_DAY = '.vc-day.in-month .vc-day-content[aria-disabled="false"]'

function focusCalendarDay(panel: HTMLElement) {
    const day = panel.querySelector<HTMLElement>(`${ENABLED_DAY}:is(.brutal-selected-content, .brutal-week-range-content)`)
        ?? panel.querySelector<HTMLElement>(`${ENABLED_DAY}[tabindex="0"]`)
        ?? panel.querySelector<HTMLElement>(ENABLED_DAY)
    if (!day) return false
    day.focus({ preventScroll: true })
    // 浮层定位后才有可用高度，短屏上的月末日期可能位于日历滚动区下方。
    requestAnimationFrame(() => {
        if (panel.ownerDocument.activeElement === day) day.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    })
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
