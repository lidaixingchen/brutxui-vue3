import { getComputedStyle } from './env'

export const TAB_STOPS = 'a[href], area[href], button, input, textarea, select, summary, iframe, [contenteditable], [tabindex]'

function isTabStop(element: HTMLElement): boolean {
    return (element.tabIndex >= 0 || (!element.hasAttribute('tabindex') && element.isContentEditable))
        && !element.matches(':disabled')
        && !element.closest('[inert]')
        && element.getClientRects().length > 0
        && getComputedStyle(element)?.visibility === 'visible'
}

export function hasTabStopWithin(root: HTMLElement): boolean {
    for (const element of root.querySelectorAll<HTMLElement>(TAB_STOPS)) {
        if (isTabStop(element)) return true
    }
    return false
}

function getCandidates(root: HTMLElement): HTMLElement[] {
    const descendants = Array.from(root.querySelectorAll<HTMLElement>(TAB_STOPS))
    const candidates = root.matches(TAB_STOPS) ? [root, ...descendants] : descendants
    return candidates.filter(isTabStop)
}

export function getTabStops(...roots: (HTMLElement | null)[]): HTMLElement[] {
    const candidates = new Set(roots.flatMap(root => root ? getCandidates(root) : []))
    return [...candidates].sort((left, right) => {
        const leftOrder = left.tabIndex > 0 ? left.tabIndex : Infinity
        const rightOrder = right.tabIndex > 0 ? right.tabIndex : Infinity
        if (leftOrder !== rightOrder) return leftOrder - rightOrder
        return left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    })
}
