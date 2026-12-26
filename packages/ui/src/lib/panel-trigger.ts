import type { Ref } from 'vue'
import { getMutationObserverCtor } from './env'

interface PanelTriggerContext {
    triggerElement: Ref<HTMLElement | undefined>
    open: Readonly<Ref<boolean>>
    contentId: string
}

/** asChild 插槽可以在触发器实例存续期间替换实际按钮。只跟随同一入口或同一面板的展开按钮。 */
function observePanelTrigger(context: PanelTriggerContext, element: HTMLElement, sync: () => void) {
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

/** 组合框等调用方可以自行关联内部列表，面板只管理默认目标。 */
export function bindPanelTrigger(
    context: PanelTriggerContext,
    element: HTMLElement,
    readId: () => string | undefined,
    syncId?: () => void,
) {
    let assigned: string | undefined
    function releaseTarget() {
        if (assigned && element.getAttribute('aria-controls') === assigned) element.removeAttribute('aria-controls')
        assigned = undefined
    }

    function sync() {
        syncId?.()
        const target = element.getAttribute('aria-controls')
        if (target && target !== context.contentId && target !== assigned) {
            assigned = undefined
            return
        }
        // 以编程方式打开时，原语也可能将当前输入框登记为回焦位置。
        if (!target && element.getAttribute('aria-haspopup') !== 'dialog') return
        const id = context.open.value && readId()
        if (!id) {
            releaseTarget()
            return
        }
        if (target !== id) element.setAttribute('aria-controls', id)
        assigned = id
    }

    const observer = observePanelTrigger(context, element, sync)
    return {
        sync,
        release() {
            observer?.disconnect()
            releaseTarget()
        },
    }
}
