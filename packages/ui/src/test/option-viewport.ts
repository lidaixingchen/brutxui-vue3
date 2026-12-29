import { vi } from 'vitest'

const ROW_HEIGHT = 24

/** happy-dom 只提供 DOM，补齐等高选项的可见范围和滚动边界。 */
export function layoutOptionViewport(viewport: HTMLElement, items: HTMLElement[], visibleRows: number) {
    const pageHeight = ROW_HEIGHT * visibleRows
    const contentHeight = ROW_HEIGHT * items.length
    const maxScroll = Math.max(0, contentHeight - pageHeight)
    let offset = 0
    Object.defineProperties(viewport, {
        clientHeight: { configurable: true, value: pageHeight },
        scrollHeight: { configurable: true, value: contentHeight },
        scrollTop: {
            configurable: true,
            get: () => offset,
            set: (value: number) => { offset = Math.min(maxScroll, Math.max(0, value)) },
        },
    })
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 0, pageHeight))
    items.forEach((item, index) => {
        vi.spyOn(item, 'getBoundingClientRect').mockImplementation(() =>
            new DOMRect(0, index * ROW_HEIGHT - offset, 0, ROW_HEIGHT),
        )
    })
    return { rowHeight: ROW_HEIGHT, pageHeight, maxScroll }
}
