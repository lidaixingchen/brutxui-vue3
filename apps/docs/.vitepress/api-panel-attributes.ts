import { elementAttributes } from './api-native-attributes'
import type { ApiSemantic } from './api-types'

export const panelAttributes = {
    ...elementAttributes,
    onOpenAutoFocus: { zh: '通过 `@open-auto-focus` 监听初始聚焦。调用 `preventDefault()` 可自行选择焦点。', en: 'Use `@open-auto-focus` to handle initial focus. Call `preventDefault()` to choose a focus target.' },
    onCloseAutoFocus: { zh: '通过 `@close-auto-focus` 监听面板关闭时的焦点恢复。', en: 'Use `@close-auto-focus` to observe focus restoration when the panel closes.' },
    onEscapeKeyDown: { zh: '通过 `@escape-key-down` 处理 Escape。阻止默认行为可保持面板打开。', en: 'Use `@escape-key-down` to handle Escape. Prevent the default action to keep the panel open.' },
    onPointerDownOutside: { zh: '通过 `@pointer-down-outside` 监听面板外部的指针按下。', en: 'Use `@pointer-down-outside` to handle a pointer press outside the panel.' },
    onFocusOutside: { zh: '通过 `@focus-outside` 监听焦点移到面板外部。', en: 'Use `@focus-outside` to handle focus moving outside the panel.' },
    onInteractOutside: { zh: '通过 `@interact-outside` 统一监听面板外的指针或焦点交互。', en: 'Use `@interact-outside` to handle both pointer and focus interactions outside the panel.' },
} satisfies Record<string, ApiSemantic>
