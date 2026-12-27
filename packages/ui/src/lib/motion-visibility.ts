import { onActivated, onDeactivated, readonly, ref, watch, type Ref } from 'vue'
import { getIntersectionObserverCtor } from './env'

/** 仅为可播放的内容订阅可见性，缓存页、后台页和视口外的装饰动效共用一个暂停条件。 */
export function useMotionVisibility(
    target: Readonly<Ref<Element | null>>,
    enabled: Readonly<Ref<boolean>>,
): Readonly<Ref<boolean>> {
    const active = ref(true)
    const visible = ref(false)

    onDeactivated(() => { active.value = false })
    onActivated(() => { active.value = true })

    watch([target, enabled, active], ([element, shouldPlay, connected], _, onCleanup) => {
        visible.value = false
        if (!element || !shouldPlay || !connected) return

        const doc = element.ownerDocument
        const Observer = doc.defaultView?.IntersectionObserver ?? getIntersectionObserverCtor()
        let intersects = !Observer
        const update = () => {
            visible.value = intersects && !doc.hidden
        }
        const observer = Observer && new Observer(entries => {
            const entry = entries.at(-1)
            if (!entry) return
            intersects = entry.isIntersecting
            update()
        })
        observer?.observe(element)
        doc.addEventListener('visibilitychange', update)
        update()

        onCleanup(() => {
            observer?.takeRecords()
            observer?.disconnect()
            doc.removeEventListener('visibilitychange', update)
        })
    }, { flush: 'post' })

    return readonly(visible)
}
