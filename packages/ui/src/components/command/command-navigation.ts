import type { injectListboxRootContext } from 'reka-ui'
import { firstVisibleIndex } from '@/lib/option-viewport'

type Listbox = NonNullable<ReturnType<typeof injectListboxRootContext>>

export function createCommandNavigation() {
    let current: { viewport: HTMLElement, listbox: Listbox } | undefined
    let browsing = false

    function reset() {
        browsing = false
    }

    function observeList(viewport: HTMLElement, listbox: Listbox) {
        current = { viewport, listbox }
        function handleScroll() {
            const active = listbox.highlightedElement.value
            if (listbox.focusable.value || !active || !viewport.contains(active)) return
            // 搜索框持有焦点时，滚出列表的旧高亮不能继续响应回车。
            const row = active.getBoundingClientRect()
            const bounds = viewport.getBoundingClientRect()
            if (row.bottom <= bounds.top || row.top >= bounds.bottom) {
                listbox.highlightedElement.value = null
                browsing = true
            }
        }

        viewport.addEventListener('scroll', handleScroll)
        return () => {
            viewport.removeEventListener('scroll', handleScroll)
            if (current?.viewport === viewport) {
                current = undefined
                reset()
            }
        }
    }

    function handleKeydown(event: KeyboardEvent) {
        if (!current || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
        const { key } = event
        const paging = key === 'PageUp' || key === 'PageDown'
        if (!paging && !browsing) return
        if (!(event.target as Element).matches('[role="searchbox"]')) return
        const { viewport, listbox } = current
        if (paging) {
            if (viewport.scrollHeight <= viewport.clientHeight) return
            event.preventDefault()
            const previous = viewport.scrollTop
            viewport.scrollTop += key === 'PageUp' ? -viewport.clientHeight : viewport.clientHeight
            if (viewport.scrollTop !== previous) {
                listbox.highlightedElement.value = null
                browsing = true
            }
            return
        }
        if (listbox.highlightedElement.value) return
        if (key === 'Enter') {
            event.preventDefault()
            return
        }
        if (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== 'End') return

        // 方向键从可见区域接续，End 始终取末项。原语用同一元素同步高亮与虚拟焦点。
        const items = Array.from(viewport.querySelectorAll<HTMLElement>('[data-slot="command-item"]:not([data-disabled])'))
        if (key !== 'ArrowDown') items.reverse()
        const index = key === 'End' ? 0 : firstVisibleIndex(viewport, items, key === 'ArrowDown')
        const next = items[index]
        if (!next) return
        event.preventDefault()
        event.stopPropagation()
        listbox.changeHighlight(next)
    }

    return { observeList, handleKeydown, reset }
}
