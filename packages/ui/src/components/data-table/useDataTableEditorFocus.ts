import { nextTick, onBeforeUnmount } from 'vue'

const EDITOR_SELECTOR = 'input:not([type="hidden"]), textarea, [contenteditable]'
const ROW_SELECTOR = '[data-table-row-key]'
const COLUMN_SELECTOR = '[data-table-column-id]'

function isEditor(element: Element): element is HTMLElement {
    return element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement
        || (element instanceof HTMLElement && element.isContentEditable)
}

function findEditors(cell: HTMLElement) {
    return Array.from(cell.querySelectorAll(EDITOR_SELECTOR)).filter(isEditor)
}

function hasSameEditorKind(editor: HTMLElement, source: HTMLElement) {
    return editor.tagName === source.tagName
        && (!(editor instanceof HTMLInputElement) || !(source instanceof HTMLInputElement) || editor.type === source.type)
}

function nodePath(root: Node, node: Node) {
    const path: number[] = []
    for (let current = node; current !== root; ) {
        const parent = current.parentNode
        if (!parent) return undefined
        path.unshift(Array.from(parent.childNodes).indexOf(current as ChildNode))
        current = parent
    }
    return path
}

function nodeAt(root: Node, path: number[]) {
    return path.reduce<Node | undefined>((node, index) => node?.childNodes[index], root)
}

function maxSelectionOffset(node: Node) {
    return node instanceof CharacterData ? node.length : node.childNodes.length
}

function captureSelection(editor: HTMLElement): ((target: HTMLElement) => void) | undefined {
    if (editor instanceof HTMLInputElement || editor instanceof HTMLTextAreaElement) {
        const { selectionStart, selectionEnd, selectionDirection } = editor
        if (selectionStart === null || selectionEnd === null) return
        return (target) => {
            if ((target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)
                && target.selectionStart !== null && target.selectionEnd !== null
                && (target.selectionStart !== selectionStart || target.selectionEnd !== selectionEnd || target.selectionDirection !== selectionDirection)) {
                target.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? undefined)
            }
        }
    }

    const selection = editor.ownerDocument.getSelection()
    const anchor = selection?.anchorNode
    const focus = selection?.focusNode
    if (!anchor || !focus || !editor.contains(anchor) || !editor.contains(focus)) return
    const anchorPath = nodePath(editor, anchor)
    const focusPath = nodePath(editor, focus)
    if (!anchorPath || !focusPath) return
    const { anchorOffset, focusOffset } = selection
    return (target) => {
        if (!target.isContentEditable) return
        const anchorNode = nodeAt(target, anchorPath)
        const focusNode = nodeAt(target, focusPath)
        if (!anchorNode || !focusNode) return
        const targetAnchorOffset = Math.min(anchorOffset, maxSelectionOffset(anchorNode))
        const targetFocusOffset = Math.min(focusOffset, maxSelectionOffset(focusNode))
        if (selection.anchorNode === anchorNode && selection.focusNode === focusNode
            && selection.anchorOffset === targetAnchorOffset && selection.focusOffset === targetFocusOffset) return
        selection.setBaseAndExtent(anchorNode, targetAnchorOffset, focusNode, targetFocusOffset)
    }
}

interface EditorFocus {
    grid: HTMLElement
    source: HTMLElement
    rowKey: string
    columnId: string
    editorId: string
    editorName: string | null
    matchingEditorCount: number
    rowIndex: number
    restoreSelection: ReturnType<typeof captureSelection>
}

function findRemountedEditor(cell: HTMLElement, request: EditorFocus) {
    const editors = findEditors(cell)
    if (request.editorId) {
        const matches = editors.filter(editor => editor.id === request.editorId)
        if (matches.length === 1) return matches[0]
    }
    if (request.editorName) {
        const matches = editors.filter(editor => editor.getAttribute('name') === request.editorName)
        return matches.length === 1 ? matches[0] : undefined
    }
    // 自动生成的 ID 可随挂载变化。没有持久标识时，需要更新前后都只有一个同类候选。
    if (request.matchingEditorCount !== 1) return
    const sameKind = editors.filter(editor => hasSameEditorKind(editor, request.source))
    return sameKind.length === 1 && !sameKind[0]?.getAttribute('name') ? sameKind[0] : undefined
}

export function useDataTableEditorFocus(scrollToIndex: (index: number) => boolean) {
    let pending: EditorFocus | undefined
    let scrollFrame: number | undefined

    function cancel() {
        const document = pending?.grid.ownerDocument
        document?.removeEventListener('focusin', cancelOnFocusChange)
        if (scrollFrame !== undefined) document?.defaultView?.cancelAnimationFrame(scrollFrame)
        scrollFrame = undefined
        pending = undefined
    }

    function cancelOnFocusChange(event: FocusEvent) {
        if (event.target !== pending?.source) cancel()
    }

    function restore(request: EditorFocus, row?: HTMLElement): boolean {
        if (pending !== request) return true
        const { grid, source } = request
        const active = grid.ownerDocument.activeElement
        if (active !== source && active !== grid.ownerDocument.body) {
            cancel()
            return true
        }

        const targetRow = row ?? Array.from(grid.querySelectorAll<HTMLElement>(ROW_SELECTOR))
            .find(candidate => candidate.dataset.tableRowKey === request.rowKey && candidate.closest('[role="grid"]') === grid)
        if (!targetRow) return false

        const cell = Array.from(targetRow.children).find(child =>
            child instanceof HTMLElement && child.dataset.tableColumnId === request.columnId,
        )
        cancel()
        if (!(cell instanceof HTMLElement) || cell.hidden || cell.style.display === 'none') return true

        const target = cell.contains(source) ? source : findRemountedEditor(cell, request)
        if (!target) return true
        if (active !== target) target.focus()
        if (grid.ownerDocument.activeElement === target) request.restoreSelection?.(target)
        return true
    }

    function preserveEditorFocus(grid: HTMLElement, rowIndexFor: (key: string) => number) {
        const source = grid.ownerDocument.activeElement
        const cell = source?.closest<HTMLElement>(COLUMN_SELECTOR)
        const row = cell?.closest<HTMLElement>(ROW_SELECTOR)
        const rowKey = row?.dataset.tableRowKey
        const columnId = cell?.dataset.tableColumnId
        if (source && isEditor(source) && rowKey !== undefined && cell && columnId !== undefined && source.closest('[role="grid"]') === grid) {
            cancel()
            pending = {
                grid,
                source,
                rowKey,
                columnId,
                editorId: source.id,
                editorName: source.getAttribute('name'),
                matchingEditorCount: findEditors(cell).filter(editor => hasSameEditorKind(editor, source)).length,
                rowIndex: rowIndexFor(rowKey),
                restoreSelection: captureSelection(source),
            }
            grid.ownerDocument.addEventListener('focusin', cancelOnFocusChange)
        } else if (pending) {
            pending.rowIndex = rowIndexFor(pending.rowKey)
        }

        const request = pending
        if (!request) return
        if (request.rowIndex < 0) {
            cancel()
            return
        }

        void nextTick(() => {
            if (restore(request) || scrollFrame !== undefined) return
            // 输入事件的原生光标滚动结束后，再移动到重排后的虚拟行。
            scrollFrame = request.grid.ownerDocument.defaultView?.requestAnimationFrame(() => {
                scrollFrame = undefined
                if (!restore(request) && !scrollToIndex(request.rowIndex)) cancel()
            })
        })
    }

    function restoreMountedEditor(element: HTMLElement) {
        const request = pending
        if (request && element.dataset.tableRowKey === request.rowKey) {
            void nextTick(() => {
                if (element.isConnected) restore(request, element)
            })
        }
    }

    onBeforeUnmount(cancel)
    return { preserveEditorFocus, restoreMountedEditor }
}
