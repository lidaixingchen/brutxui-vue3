import { readonly, ref, watch, type Ref } from 'vue'

/** 分别测量可用宽度和令牌宽度，避免内容换行带来的高度变化触发重排。 */
export function useDemoWidths(
    available: Readonly<Ref<HTMLElement | null>>,
    unit: Readonly<Ref<HTMLElement | null>>,
) {
    const availableWidth = ref(0)
    const unitWidth = ref(0)

    watch([available, unit], ([container, ruler], _, onCleanup) => {
        if (!container || !ruler) return
        let pendingWidth = availableWidth.value
        let pendingUnit = unitWidth.value
        let frame: number | undefined
        const observer = new ResizeObserver(entries => {
            for (const { target, contentRect } of entries) {
                if (target === container) pendingWidth = contentRect.width
                if (target === ruler) pendingUnit = contentRect.width
            }
            // 按内容取宽时，列数和字号会反过来改变容器宽度，下一帧再应用测量值。
            if (frame !== undefined) return
            frame = requestAnimationFrame(() => {
                frame = undefined
                availableWidth.value = pendingWidth
                unitWidth.value = pendingUnit
            })
        })
        observer.observe(container)
        observer.observe(ruler)
        onCleanup(() => {
            observer.disconnect()
            if (frame !== undefined) cancelAnimationFrame(frame)
        })
    }, { flush: 'post' })

    return { availableWidth: readonly(availableWidth), unitWidth: readonly(unitWidth) }
}
