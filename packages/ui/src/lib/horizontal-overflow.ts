import { readonly, ref, watch, type Ref } from 'vue'
import { getMutationObserverCtor, getResizeObserverCtor } from './env'

/** 横向滚动区只在内容超宽时进入键盘顺序。直接子项可能独立变宽或被插槽替换。 */
export function useHorizontalOverflow(
    viewport: Readonly<Ref<HTMLElement | null>>,
    enabled: () => boolean = () => true,
): Readonly<Ref<boolean>> {
    const overflow = ref(false)

    watch([viewport, enabled], ([root, active], _, onCleanup) => {
        if (!root || !active) {
            overflow.value = false
            return
        }

        const measure = () => {
            overflow.value = root.scrollWidth > root.clientWidth
        }
        const ResizeObserver = getResizeObserverCtor()
        const MutationObserver = getMutationObserverCtor()
        const sizes = ResizeObserver && new ResizeObserver(measure)
        const observeItems = () => {
            sizes?.disconnect()
            sizes?.observe(root)
            for (const item of root.children) sizes?.observe(item)
            measure()
        }
        const items = MutationObserver && new MutationObserver(observeItems)
        items?.observe(root, { childList: true })
        observeItems()
        onCleanup(() => {
            sizes?.disconnect()
            items?.disconnect()
        })
    }, { flush: 'post' })

    return readonly(overflow)
}
