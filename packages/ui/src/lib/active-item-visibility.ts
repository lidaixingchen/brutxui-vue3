import { watch, type WatchSource } from 'vue'
import { getResizeObserverCtor } from './env'
import { revealHorizontalItem } from './horizontal-visibility'

/** 只移动导航列表自身，让焦点或当前项在切换、换向和尺寸变化时保持可见。 */
export function useActiveItemVisibility(
    viewport: () => HTMLElement | null | undefined,
    resolveItem: (list: HTMLElement) => Element | null,
    sources: WatchSource[],
) {
    function reveal() {
        const list = viewport()
        if (!list) return
        const target = resolveItem(list)
        if (!target) return
        revealHorizontalItem(list, target)
        if (list.scrollHeight <= list.clientHeight) return
        const bounds = list.getBoundingClientRect()
        const item = target.getBoundingClientRect()
        if (item.top <= bounds.top || item.bottom >= bounds.bottom) {
            list.scrollTop += (item.top + item.bottom - bounds.top - bounds.bottom) / 2
        }
    }

    watch([viewport, ...sources], reveal, { flush: 'post' })
    watch(viewport, (list, _, onCleanup) => {
        if (!list) return
        const Observer = getResizeObserverCtor()
        const observer = Observer && new Observer(reveal)
        function onFocusOut(event: FocusEvent) {
            const Node = list?.ownerDocument.defaultView?.Node
            if (Node && event.relatedTarget instanceof Node && list?.contains(event.relatedTarget)) return
            reveal()
        }
        observer?.observe(list)
        list.addEventListener('focusin', reveal)
        list.addEventListener('focusout', onFocusOut)
        onCleanup(() => {
            observer?.disconnect()
            list.removeEventListener('focusin', reveal)
            list.removeEventListener('focusout', onFocusOut)
        })
    }, { flush: 'post' })
}
