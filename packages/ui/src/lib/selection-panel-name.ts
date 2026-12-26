import { computed, shallowRef, watch, type Ref } from 'vue'
import { getMutationObserverCtor } from './env'

interface PanelName {
    'aria-label'?: string
    'aria-labelledby'?: string
}

// 组合框的值与名称相互独立，弹层直接关联命名来源，避免引用触发器时读到选中值。
function readName(trigger: HTMLElement, labels: HTMLLabelElement[]): PanelName | undefined {
    const labelledby = trigger.getAttribute('aria-labelledby')?.trim()
    if (labelledby) return { 'aria-labelledby': labelledby }
    const explicit = trigger.getAttribute('aria-label')?.trim()
    if (explicit) return { 'aria-label': explicit }
    if (labels.length && labels.every(label => label.id)) {
        return { 'aria-labelledby': labels.map(label => label.id).join(' ') }
    }
    const text = labels.map(label => label.textContent?.trim()).filter(Boolean).join(' ')
    const name = text || trigger.title.trim()
    return name ? { 'aria-label': name } : undefined
}

export function useSelectionPanelName(
    trigger: Readonly<Ref<HTMLElement | null | undefined>>,
    open: Readonly<Ref<boolean>>,
    fallback: () => string,
) {
    const name = shallowRef<PanelName>()
    watch(() => open.value ? trigger.value : null, (element, _, onCleanup) => {
        name.value = undefined
        if (!element) return
        const control = element
        const Observer = getMutationObserverCtor()
        const observer = Observer ? new Observer(sync) : undefined
        function sync() {
            // 控件 ID 动态切换时，部分浏览器的 button.labels 仍保留原关联。
            const root = control.getRootNode() as ParentNode
            const labels = Array.from(root.querySelectorAll('label')).filter(label => label.control === control)
            name.value = readName(control, labels)
            observer?.disconnect()
            observer?.observe(control, { attributeFilter: ['aria-label', 'aria-labelledby', 'title', 'id'] })
            // 带 ID 的标签由浏览器跟踪文本。原生匿名标签需要同步其内容。
            const copyText = labels.some(label => !label.id)
            for (const label of labels) {
                observer?.observe(label, {
                    attributeFilter: ['id', 'for'], childList: copyText, characterData: copyText, subtree: copyText,
                })
            }
        }
        sync()
        onCleanup(() => observer?.disconnect())
    }, { immediate: true, flush: 'post' })
    return computed<PanelName>(() => name.value ?? { 'aria-label': fallback() })
}
