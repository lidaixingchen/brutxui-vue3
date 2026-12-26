/** 触发器可用 Alt + ↓ 展开。面板内的组合键留给输入法、浏览器和外层快捷键。 */
export function canHandleSelectionKey(event: KeyboardEvent, source: 'trigger' | 'panel' | 'search' | 'slider' = 'panel') {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey) return false
    if (event.altKey) return source === 'trigger' && !event.shiftKey && event.key === 'ArrowDown'
    if (!event.shiftKey) return true
    if (source === 'slider') return event.key.startsWith('Arrow')
    // 空搜索框可用 Shift + 方向键移动高亮，输入文字后交给浏览器选择文本。
    return source === 'search' && (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        && (event.target as HTMLInputElement).value === ''
}
