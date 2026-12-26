// 选项按导航方向排列，优先从视口内完整露出起始边的选项开始。
export function firstVisibleIndex(viewport: HTMLElement, options: HTMLElement[], down: boolean) {
    const bounds = viewport.getBoundingClientRect()
    const index = options.findIndex(option => {
        const row = option.getBoundingClientRect()
        return down ? row.top >= bounds.top : row.bottom <= bounds.bottom
    })
    return index < 0 ? options.length - 1 : index
}

// 焦点留在触发器或搜索框时，通过翻页键阅读长提示。
export function pageSelectionMessage(event: KeyboardEvent, message: HTMLElement | null) {
    if (!message || event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (event.key !== 'PageDown' && event.key !== 'PageUp') return
    if (message.scrollHeight <= message.clientHeight) return
    event.preventDefault()
    message.scrollTop += event.key === 'PageDown' ? message.clientHeight : -message.clientHeight
}
