// 选项按导航方向排列，优先从视口内完整露出起始边的选项开始。
export function firstVisibleIndex(viewport: HTMLElement, options: HTMLElement[], down: boolean) {
    const bounds = viewport.getBoundingClientRect()
    const index = options.findIndex(option => {
        const row = option.getBoundingClientRect()
        return down ? row.top >= bounds.top : row.bottom <= bounds.bottom
    })
    return index < 0 ? options.length - 1 : index
}
