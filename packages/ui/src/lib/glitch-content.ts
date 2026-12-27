import { onActivated, onBeforeUnmount, onDeactivated, onMounted, onUpdated, type Ref } from 'vue'
import { getMutationObserverCtor } from './env'

interface GlitchContentOptions {
    enabled?: Readonly<Ref<boolean>>
    text?: () => string
}

/** 子组件可独立更新文字，重影从已渲染的根节点取值，避免再次执行作用域插槽。 */
export function useGlitchContent(
    element: () => HTMLElement | null | undefined,
    options: GlitchContentOptions = {},
) {
    let observer: MutationObserver | undefined
    let observed: HTMLElement | undefined
    let inactive = false

    function release() {
        observer?.disconnect()
        observer = undefined
        observed = undefined
    }

    function sync() {
        if (inactive) return
        const root = element()
        const explicit = options.text?.()
        const enabled = options.enabled?.value ?? true
        if (observed !== root || explicit || !enabled) release()
        if (!(root instanceof HTMLElement)) return
        if (!enabled) {
            root.removeAttribute('data-text')
            return
        }

        const text = explicit || root.textContent?.trim() || ''
        if (root.getAttribute('data-text') !== text) root.setAttribute('data-text', text)
        if (explicit || observer) return
        const Observer = getMutationObserverCtor()
        if (!Observer) return
        observed = root
        observer = new Observer(sync)
        observer.observe(root, { characterData: true, childList: true, subtree: true })
    }

    onMounted(sync)
    onUpdated(sync)
    onDeactivated(() => {
        inactive = true
        release()
    })
    onActivated(() => {
        if (!inactive) return
        inactive = false
        sync()
    })
    onBeforeUnmount(release)
}
