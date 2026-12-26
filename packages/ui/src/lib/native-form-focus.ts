import { requestAnimationFrame, scrollIntoView } from './env'

type NativeFormProxy = HTMLInputElement | HTMLSelectElement

// 校验会先滚动到代理字段。让其静态位置跟随控件，并避开容器顶部的负外边距。
export function positionNativeFormProxy(proxy: NativeFormProxy) {
    proxy.style.inset = 'auto'
    proxy.style.marginBlock = '0'
}

export function isRekaProxyFocus(event: FocusEvent): event is FocusEvent & {
    target: HTMLInputElement
    currentTarget: HTMLElement
} {
    return event.currentTarget instanceof HTMLElement
        && event.target instanceof HTMLInputElement
        && event.target.parentElement === event.currentTarget
        && event.target.hasAttribute('data-hidden')
}

export function focusNativeFormControl(proxy: NativeFormProxy, control?: HTMLElement | null) {
    // 原生提示框以校验字段为锚点。提示框定位时将它贴在可见控件底边。
    if (control && !proxy.validity.valid) {
        proxy.style.removeProperty('translate')
        const field = proxy.getBoundingClientRect()
        const target = control.getBoundingClientRect()
        proxy.style.translate = `${target.left - field.left}px ${target.bottom - field.bottom}px`
        requestAnimationFrame(() => proxy.style.removeProperty('translate'))
        const root = proxy.getRootNode() as Document | ShadowRoot
        // 先让浏览器完成校验字段的 focusin，保证下次提交仍能触发原生聚焦。
        queueMicrotask(() => {
            // Select 注册选项时可能重建代理，此时仅在焦点回落到根节点时继续转交。
            const replaced = !proxy.isConnected && (!root.activeElement || root.activeElement === proxy.ownerDocument.body)
            if (!replaced && !proxy.matches(':focus')) return
            control.focus({ preventScroll: true })
            if (control.matches(':focus')) scrollIntoView(control, { block: 'nearest', inline: 'nearest', behavior: 'instant' })
            if (proxy.matches(':focus')) proxy.blur()
        })
        return
    }
    control?.focus()
    if (proxy.matches(':focus')) proxy.blur()
}
