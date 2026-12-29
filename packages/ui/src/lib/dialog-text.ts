import { injectDialogRootContext } from 'reka-ui'
import { h, type Component } from 'vue'
import { withSlotContent } from './slot-utils'

const dialogTextParts = {
    title: { key: 'titleId', marker: 'data-dialog-title' },
    description: { key: 'descriptionId', marker: 'data-dialog-description' },
} as const

type DialogTextPart = keyof typeof dialogTextParts

export function dialogTextId(panel: HTMLElement, part: DialogTextPart, generated: string) {
    const member = panel.querySelector<HTMLElement>(`[${dialogTextParts[part].marker}]`)
    if (member) return member.id || null
    // 插槽也可直接使用 Reka 的标题与说明原语。
    return panel.contains(panel.ownerDocument.getElementById(generated)) ? generated : null
}

export function useDialogTextElement(
    primitive: Component,
    part: DialogTextPart,
    options: { optional?: boolean, fallback?: () => string } = {},
) {
    const dialog = injectDialogRootContext(null)
    const { key, marker } = dialogTextParts[part]

    return withSlotContent(({ nodes, present, attrs }) => {
        if (!present && options.optional) return null
        const text = !present && options.fallback ? options.fallback() : nodes
        const generated = dialog?.[key]
        const id = attrs.id || generated

        // Reka 在面板创建时已引用原语 ID。自定义 ID 属于标题或段落本身，
        // 原语 ID 指向同一份可见内容，切换 ID 时保持插槽实例。
        const textId = id === generated ? undefined : generated
        return h(primitive, { ...attrs, id, [marker]: '' }, () =>
            h('span', { class: 'contents', id: textId }, text),
        )
    })
}
