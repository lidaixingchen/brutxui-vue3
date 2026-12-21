import { getComputedStyle } from './env'

/** 只横向滚动当前容器，在可见范围内保留两侧内边距。 */
export function revealHorizontalItem(viewport: HTMLElement, item: Element) {
    if (viewport.scrollWidth <= viewport.clientWidth) return

    const style = getComputedStyle(viewport)
    const bounds = item.getBoundingClientRect()
    const start = viewport.getBoundingClientRect().left + viewport.clientLeft
    const left = start + (style ? parseFloat(style.paddingLeft) : 0)
    const right = start + viewport.clientWidth - (style ? parseFloat(style.paddingRight) : 0)
    if (bounds.left < left) viewport.scrollLeft += bounds.left - left
    else if (bounds.right > right) viewport.scrollLeft += bounds.right - right
}
