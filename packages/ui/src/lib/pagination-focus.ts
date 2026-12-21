import { nextTick, watch, type Ref } from 'vue'

/** 翻页按钮是容器的直接子节点。显示页码时优先定位当前页，简洁布局使用可用的单步翻页按钮。 */
export function usePaginationFocus(
    controls: Readonly<Ref<HTMLElement | null>>,
    currentPage: Readonly<Ref<number>>,
    totalPages: Readonly<Ref<number>>,
): void {
    watch([currentPage, totalPages], async () => {
        const group = controls.value
        if (!group) return
        const doc = group.ownerDocument
        const active = doc.activeElement
        if (active?.parentElement !== group || !active.matches('button')) return

        // 到达边界时浏览器会让禁用按钮失焦。等待父级处理完翻页，保留已转移到其他位置的焦点。
        await nextTick()
        if (group !== controls.value || (active.isConnected && !active.matches(':disabled'))) return
        if (doc.activeElement !== active && doc.activeElement !== doc.body) return
        const target = group.querySelector<HTMLButtonElement>('button[aria-current="page"]:enabled')
            ?? group.querySelector<HTMLButtonElement>('button[data-page-step]:enabled')
        target?.focus({ preventScroll: true })
    })
}
