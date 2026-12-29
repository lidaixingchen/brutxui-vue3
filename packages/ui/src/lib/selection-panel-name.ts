import { computed, shallowRef, watch, type HTMLAttributes, type Ref } from 'vue'
import { getMutationObserverCtor } from './env'
import { resolveFieldName, type FieldNameAttributes, type FieldNameSource } from './field-attributes'

export type PickerPanelAttributes = Pick<HTMLAttributes, 'role' | 'aria-label'>

/** 嵌入弹层时由外层对话框提供名称，独立面板自行命名。 */
export function pickerPanelAttrs(attrs: HTMLAttributes, label: string): PickerPanelAttributes {
    const role = attrs.role ?? 'dialog'
    return { role, 'aria-label': role === 'presentation' ? undefined : label }
}

// title 作为最后一级回退，保留关联原生标签对控件的命名。
export function resolveSelectionTriggerName(source: FieldNameSource, fallback: string) {
    return resolveFieldName(source) ?? { title: fallback }
}

export function selectionTriggerAttrs(source: FieldNameSource & { id?: string }, fallback: string) {
    const id = source.id?.trim()
    return {
        ...(id ? { id } : {}),
        ...resolveSelectionTriggerName(source, fallback),
    }
}

// 外部标签需关联到名称来源，避免二次引用时读到选中值。
function readName(trigger: HTMLElement, labels: HTMLLabelElement[]): FieldNameAttributes | undefined {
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
    const name = shallowRef<FieldNameAttributes>()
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
    return computed<FieldNameAttributes>(() => name.value ?? { 'aria-label': fallback() })
}
