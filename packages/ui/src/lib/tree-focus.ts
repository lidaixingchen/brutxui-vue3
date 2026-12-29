import { computed, inject, nextTick, provide, readonly, ref, watch, type InjectionKey, type Ref } from 'vue'
import type { NativeElementAttributes } from './native-element-attributes'
import { useElementRtl } from './element-direction'
import { canHandleSelectionKey } from './selection-keyboard'
import { isStationaryPointer, observePointerPosition } from './pointer-position'

const TREE_SELECTOR = '[role="tree"]'
const ITEM_SELECTOR = '[role="treeitem"]'

export function treeItemAttrs(id: string, hidden?: boolean) {
    return {
        role: 'treeitem',
        'data-tree-node-id': id,
        'data-hidden': hidden ? 'true' : undefined,
    } satisfies NativeElementAttributes
}

export const treeRtlKey: InjectionKey<Readonly<Ref<boolean>>> = Symbol('treeDirection')

/** 独立挂载的首个节点负责观察方向，所有子节点共用这份状态。 */
export function useTreeNodeRtl(element: Readonly<Ref<HTMLElement | null>>): Readonly<Ref<boolean>> {
    const inherited = inject(treeRtlKey, null)
    if (inherited) return inherited
    const rtl = useElementRtl(element)
    provide(treeRtlKey, rtl)
    return rtl
}

export function getTreeNavigationKey(key: string, rtl: boolean): string {
    if (key !== 'ArrowRight' && key !== 'ArrowLeft') return key
    return (key === 'ArrowRight') !== rtl ? 'expand' : 'collapse'
}

export function getOwnedTreeItem(tree: Element, target: Element | null): HTMLElement | null {
    if (target?.closest(TREE_SELECTOR) !== tree) return null
    const item = target.closest<HTMLElement>(ITEM_SELECTOR)
    return item?.closest(TREE_SELECTOR) === tree ? item : null
}

export function getVisibleTreeItems(tree: Element): HTMLElement[] {
    return Array.from(tree.querySelectorAll<HTMLElement>(ITEM_SELECTOR)).filter(
        item => item.closest(TREE_SELECTOR) === tree && isVisibleTreeItem(item),
    )
}

export function isEnabledTreeItem(item: HTMLElement): boolean {
    return item.getAttribute('aria-disabled') !== 'true'
}

function isVisibleTreeItem(item: HTMLElement): boolean {
    return !item.closest('[data-hidden="true"], [inert]')
}

export function useTreePointerHighlight(
    treeRef: Readonly<Ref<HTMLElement | null>>,
    query: Readonly<Ref<string>>,
) {
    const hoveredId = ref<string>()
    const pointerActive = ref(false)
    const pointerHighlightedId: Readonly<Ref<string | undefined>> = readonly(computed(() =>
        pointerActive.value ? hoveredId.value : undefined,
    ))

    function handleNodePointerEnter(id: string) {
        hoveredId.value = id
    }

    function handleNodePointerLeave(id: string) {
        if (hoveredId.value === id) hoveredId.value = undefined
    }

    function followFocus() {
        pointerActive.value = false
    }

    function handleKeydown(event: KeyboardEvent) {
        if (canHandleSelectionKey(event)) followFocus()
    }

    function followPointer() {
        pointerActive.value = true
    }

    // 滚动和筛选都会让静止的指针进入另一行。记录所在行，等用户真正移动指针再恢复悬停。
    function handlePointer(event: PointerEvent) {
        if (event.pointerType !== 'touch' && !isStationaryPointer(event)) followPointer()
    }

    watch(query, followFocus)
    watch(treeRef, (tree, _, onCleanup) => {
        hoveredId.value = undefined
        followFocus()
        if (!tree) return
        const release = observePointerPosition(tree.ownerDocument)
        tree.addEventListener('focusin', followFocus)
        // 节点会拦截导航键，焦点停留在原行时仍须恢复键盘高亮。
        tree.addEventListener('keydown', handleKeydown, true)
        tree.addEventListener('pointerenter', handlePointer, true)
        tree.addEventListener('pointermove', handlePointer)
        tree.addEventListener('wheel', followPointer, { passive: true })
        onCleanup(() => {
            release()
            tree.removeEventListener('focusin', followFocus)
            tree.removeEventListener('keydown', handleKeydown, true)
            tree.removeEventListener('pointerenter', handlePointer, true)
            tree.removeEventListener('pointermove', handlePointer)
            tree.removeEventListener('wheel', followPointer)
        })
    })

    return { pointerHighlightedId, handleNodePointerEnter, handleNodePointerLeave }
}

export function useTreeFocusContinuity(
    treeRef: Ref<HTMLElement | null>,
    source: () => unknown,
    options: { enabled?: () => boolean; getEmptyTarget?: () => HTMLElement | null } = {},
): void {
    let pending: symbol | undefined
    watch(source, async () => {
        const tree = treeRef.value
        if (!tree || options.enabled?.() === false) {
            pending = undefined
            return
        }
        const doc = tree.ownerDocument
        const active = doc.activeElement
        // 同一轮渲染还可能有后续更新，沿用节点移除前捕获的焦点。
        if (active === doc.body && pending) return
        pending = undefined
        const item = getOwnedTreeItem(tree, active)
        const id = item?.dataset.treeNodeId
        if (!item || id === undefined) return

        const previousItems = getVisibleTreeItems(tree)
        const index = previousItems.indexOf(item)
        const ancestorIds: string[] = []
        for (let parent = getOwnedTreeItem(tree, item.parentElement); parent; parent = getOwnedTreeItem(tree, parent.parentElement)) {
            const parentId = parent.dataset.treeNodeId
            if (parentId !== undefined) ancestorIds.push(parentId)
        }
        const nearbyItems = index < 0 ? previousItems
            : [...previousItems.slice(index + 1), ...previousItems.slice(0, index).reverse()]
        const preferredIds = [id, ...ancestorIds, ...nearbyItems.flatMap(node => node.dataset.treeNodeId ?? [])]

        const update = Symbol()
        pending = update
        // 等待 DOM 更新及使用方的更新钩子，保留已转移到其他控件的焦点。
        await nextTick()
        if (pending !== update) return
        pending = undefined
        if (tree !== treeRef.value || options.enabled?.() === false) return
        if (doc.activeElement !== active && doc.activeElement !== doc.body) return

        const retainsFocus = doc.activeElement === active && getOwnedTreeItem(tree, active) === item && isVisibleTreeItem(item)
        if (retainsFocus && (isEnabledTreeItem(item) || !options.getEmptyTarget)) return

        const items = getVisibleTreeItems(tree).filter(isEnabledTreeItem)
        // 保留仍有 DOM 焦点的禁用项，方向键仍可从该位置继续导航。
        if (retainsFocus && items.length > 0) return
        const itemsById = new Map(items.map(node => [node.dataset.treeNodeId, node]))
        const replacementId = preferredIds.find(nodeId => itemsById.has(nodeId))
        const target = itemsById.get(replacementId) ?? items[0] ?? options.getEmptyTarget?.()
        target?.focus({ preventScroll: true })
    }, { flush: 'pre' })
}
