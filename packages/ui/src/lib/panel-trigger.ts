import type { Ref } from 'vue'
import { getMutationObserverCtor } from './env'

interface PanelTriggerContext {
    triggerElement: Ref<HTMLElement | undefined>
    open: Readonly<Ref<boolean>>
    contentId: string
}

/** asChild 插槽可以在触发器实例存续期间替换实际按钮。只跟随同一入口或同一面板的展开按钮。 */
export function observePanelTrigger(context: PanelTriggerContext, element: HTMLElement, sync: () => void) {
    const Observer = getMutationObserverCtor()
    if (!Observer) return

    const observer = new Observer(records => {
        if (context.triggerElement.value !== element) return
        if (element.isConnected) {
            if (records.some(record => record.target === element)) sync()
            return
        }

        const replacement = records.flatMap(record => Array.from(record.addedNodes)).find((node): node is HTMLElement =>
            node instanceof HTMLElement && node.isConnected
            && node.getAttribute('aria-haspopup') === 'dialog' && node.getAttribute('aria-expanded') === 'true'
            && ((!!element.id && node.id === element.id) || node.getAttribute('aria-controls') === context.contentId)
        )
        if (replacement) context.triggerElement.value = replacement
    })
    observer.observe(element, { attributeFilter: ['id', 'aria-controls'] })
    if (context.open.value && element.parentNode) observer.observe(element.parentNode, { childList: true })
    return observer
}
