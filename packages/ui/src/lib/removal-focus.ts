import { nextTick } from 'vue'
import { getTabStops } from './tab-stops'

interface RemovalFocusOptions {
    group: HTMLElement
    item: HTMLElement
    selector: string
    fallback?: (stops: HTMLElement[]) => void
}

/** 在移除前记录相邻操作，更新后只访问仍可聚焦的控件。 */
export function restoreRemovalFocus({ group, item, selector, fallback }: RemovalFocusOptions) {
    const owner = item.ownerDocument
    const focused = owner.activeElement
    if (!(focused instanceof HTMLElement) || !item.contains(focused)) return
    const previous = Array.from(group.querySelectorAll<HTMLElement>(selector))
    const index = previous.findIndex(control => item.contains(control))
    if (index < 0) return
    const adjacent = [...previous.slice(index + 1), ...previous.slice(0, index).reverse()]

    nextTick(() => {
        if (owner.activeElement !== owner.body && owner.activeElement !== focused) return
        const stops = getTabStops(group)
        if (stops.includes(focused)) return
        const controls = stops.filter(control => control.matches(selector))
        const available = new Set(controls)
        const next = adjacent.find(candidate => available.has(candidate)) ?? controls[0]
        if (next) next.focus()
        else fallback?.(stops)
    })
}
