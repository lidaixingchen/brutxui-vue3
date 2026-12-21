import { readonly, ref, watch, type Ref } from 'vue'
import { getMutationObserverCtor } from './env'

/** 读取实际排版方向，祖先通过 dir、样式或类名切换方向时同步更新。 */
export function observeElementDirection(element: HTMLElement, update: (rtl: boolean) => void): (() => void) | undefined {
    const view = element.ownerDocument.defaultView
    if (!view) return
    const sync = () => update(view.getComputedStyle(element).direction === 'rtl')
    sync()
    const Observer = getMutationObserverCtor()
    if (!Observer) return
    const observer = new Observer(sync)
    for (let node: HTMLElement | null = element; node; node = node.parentElement) {
        observer.observe(node, { attributeFilter: ['dir', 'class', 'style'] })
    }
    return () => observer.disconnect()
}

export function useElementRtl(element: Readonly<Ref<HTMLElement | null | undefined>>): Readonly<Ref<boolean>> {
    const rtl = ref(false)
    watch(element, (target, _, onCleanup) => {
        if (!target) {
            rtl.value = false
            return
        }
        const stop = observeElementDirection(target, value => { rtl.value = value })
        if (stop) onCleanup(stop)
    }, { flush: 'post', immediate: true })
    return readonly(rtl)
}
