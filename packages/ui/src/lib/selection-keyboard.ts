/** 触发器可用 Alt + ↓ 展开。面板内的组合键留给输入法、浏览器和外层快捷键。 */
export function canHandleSelectionKey(event: KeyboardEvent, source: 'trigger' | 'panel' = 'panel') {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.shiftKey) return false
    return !event.altKey || (source === 'trigger' && event.key === 'ArrowDown')
}
