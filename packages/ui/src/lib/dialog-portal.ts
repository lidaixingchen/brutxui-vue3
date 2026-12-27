import { injectDialogRootContext, type DialogContentEmits } from 'reka-ui'
import { shallowRef, toRef, useTemplateRef, watch, type HTMLAttributes, type Ref } from 'vue'
import { getMutationObserverCtor } from './env'
import { beginModalFocus } from './focus-visibility'
import { useModalOverlayLayer } from './overlay-layer'
import { bindPanelTrigger } from './panel-trigger'
import { usePortalThemeInheritance } from './portal-theme'

/** 面板原语处理交互事件，原生属性经 $attrs 透传给实际内容节点。 */
export type DialogPanelAttributes = Omit<HTMLAttributes, 'class'> & {
    [Name in keyof DialogContentEmits as `on${Capitalize<Name>}`]?: (...args: DialogContentEmits[Name]) => void
}

/** 仅接管原语生成的引用，显式指定的外部关联由调用方维护。 */
function bindReference(element: HTMLElement, name: string, generated: string, read: () => string | null) {
    let assigned: string | null | undefined
    return {
        sync() {
            const current = element.getAttribute(name)
            if (current !== generated && current !== assigned) return
            const next = read()
            if (next === current) return
            if (next) element.setAttribute(name, next)
            else element.removeAttribute(name)
            assigned = next
        },
        release() {
            if (element.getAttribute(name) === assigned) element.setAttribute(name, generated)
        },
    }
}

function memberId(panel: HTMLElement, selector: string, generated: string) {
    const member = panel.querySelector<HTMLElement>(selector)
    if (member) return member.id || null
    // 插槽也可直接使用 Reka 的标题与说明原语。
    return panel.contains(panel.ownerDocument.getElementById(generated)) ? generated : null
}

// 对话框原语会把打开时的焦点元素登记为本次的回焦目标。
// 面板关联始终跟随声明的入口，下一次打开时再由原语选择新的回焦目标。
function useDialogTrigger(dialog: NonNullable<ReturnType<typeof injectDialogRootContext>>) {
    const trigger = shallowRef(dialog.triggerElement.value)
    watch(dialog.triggerElement, (element) => {
        if (dialog.open.value && element?.matches(':focus')
            && element.getAttribute('aria-controls') !== dialog.contentId) return
        trigger.value = element
    }, { flush: 'sync' })

    watch(dialog.open, open => {
        if (open) dialog.triggerElement.value = trigger.value?.isConnected ? trigger.value : undefined
    }, { flush: 'sync' })

    // asChild 替换按钮时，只有指向旧按钮的回焦位置需要同步更新。
    watch(trigger, (element, previous) => {
        if (dialog.triggerElement.value === previous) dialog.triggerElement.value = element
    }, { flush: 'sync' })
    return trigger
}

export function useDialogPortal(zIndex?: Readonly<Ref<number | undefined>>) {
    const layer = useModalOverlayLayer({ zIndex })
    const dialog = injectDialogRootContext(null)
    const portal = useTemplateRef<{ $el: Node }>('themePortal')
    const host = useTemplateRef<HTMLElement>('themeHost')
    if (dialog) {
        const triggerElement = useDialogTrigger(dialog)
        // 受控弹层可以直接打开。传送占位节点留在声明位置，可读取该位置的局部主题。
        const anchor = toRef(() => dialog.triggerElement.value ?? portal.value?.$el?.parentElement)
        usePortalThemeInheritance(anchor, host, element => element)

        watch([layer.element, triggerElement, dialog.open], ([panel, trigger, open], _, onCleanup) => {
            if (!open || !panel) return
            const links = [
                bindReference(panel, 'aria-labelledby', dialog.titleId,
                    () => memberId(panel, '[data-dialog-title]', dialog.titleId)),
                bindReference(panel, 'aria-describedby', dialog.descriptionId,
                    () => memberId(panel, '[data-dialog-description]', dialog.descriptionId)),
            ]
            if (trigger) links.push(bindPanelTrigger({ triggerElement, open: dialog.open, contentId: dialog.contentId }, trigger, () => panel.id))

            const sync = () => links.forEach(link => link.sync())
            const Observer = getMutationObserverCtor()
            const observer = Observer ? new Observer(sync) : undefined
            observer?.observe(panel, {
                subtree: true,
                childList: true,
                attributeFilter: ['id', 'aria-labelledby', 'aria-describedby'],
            })
            sync()
            onCleanup(() => {
                observer?.disconnect()
                links.forEach(link => link.release())
            })
        }, { flush: 'post' })
    }

    return { ...layer, openAutoFocus: (event: Event) => beginModalFocus(event, layer.ref) }
}
