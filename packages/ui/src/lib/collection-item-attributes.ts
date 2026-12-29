import type { NativeElementAttributes } from './native-element-attributes'

interface CollectionItemState {
    highlighted: boolean
    focusVisible: boolean
    disabled?: boolean
}

/** 禁用行保留自己的样式，悬停高亮与键盘焦点各自独立。 */
export function collectionItemAttrs({ highlighted, focusVisible, disabled }: CollectionItemState) {
    return {
        'data-highlighted': highlighted && !disabled ? '' : undefined,
        'data-focus-visible': focusVisible && !disabled ? '' : undefined,
        'data-disabled': disabled ? '' : undefined,
    } satisfies NativeElementAttributes
}
