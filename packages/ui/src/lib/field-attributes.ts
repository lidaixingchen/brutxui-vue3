import type { HTMLAttributes, InputHTMLAttributes } from 'vue'

/** 通过 $attrs 传给原生输入元素的字段属性和事件。 */
export type NativeFieldAttributes = Pick<InputHTMLAttributes,
    | 'dir' | 'lang' | 'title' | 'form' | 'tabindex' | 'inputmode'
    | 'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'aria-errormessage'
    | 'onFocus' | 'onBlur' | 'onFocusin' | 'onFocusout' | 'onChange' | 'onInput' | 'onInvalid'
    | 'onKeydown' | 'onKeyup' | 'onCompositionstart' | 'onCompositionend' | 'onCompositionupdate'
>

export interface TextFieldAttributes extends NativeFieldAttributes {
    'aria-invalid'?: boolean
    'aria-required'?: boolean
}

/** 控件与内容容器通过原生属性关联名称和说明。 */
export type ElementLabelAttributes = Pick<HTMLAttributes, 'id' | 'aria-label' | 'aria-labelledby' | 'aria-describedby'>

export type FieldNameAttributes = Pick<ElementLabelAttributes, 'aria-label' | 'aria-labelledby'>

export type LabelledContentAttributes = ElementLabelAttributes & Pick<HTMLAttributes, 'dir' | 'lang'>

export type FormControlAttributes = ElementLabelAttributes & Pick<NativeFieldAttributes, 'form'>

export interface FieldNameSource {
    ariaLabel?: string
    ariaLabelledby?: string
}

/** 关联标签优先，空白属性留给控件自身的命名方式处理。 */
export function resolveFieldName(source: FieldNameSource, fallback?: string) {
    const reference = source.ariaLabelledby?.trim()
    if (reference) return { 'aria-labelledby': reference }
    const label = source.ariaLabel?.trim() || fallback
    return label ? { 'aria-label': label } : undefined
}

/** 字段优先朗读当前错误，按传入顺序保留其余说明。 */
export function fieldDescriptionIds(errorId: string | undefined, describedBy: unknown) {
    const description = typeof describedBy === 'string' ? describedBy : undefined
    if (!errorId) return description
    const ids = description?.split(/\s+/).filter(Boolean) ?? []
    return [...new Set([errorId, ...ids])].join(' ')
}
