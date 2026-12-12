// 由浏览器在交互校验时选择首个失败项。焦点代理只在该字段获得焦点时转移焦点。
export function isRekaProxyFocus(event: FocusEvent): event is FocusEvent & {
    target: HTMLInputElement
    currentTarget: HTMLElement
} {
    return event.currentTarget instanceof HTMLElement
        && event.target instanceof HTMLInputElement
        && event.target.parentElement === event.currentTarget
        && event.target.hasAttribute('data-hidden')
}

export function focusNativeFormControl(proxy: HTMLInputElement, control?: HTMLElement | null) {
    control?.focus()
    if (proxy.matches(':focus')) proxy.blur()
}
