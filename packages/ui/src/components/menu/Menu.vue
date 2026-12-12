<script setup lang="ts">
import { computed, provide, ref, watch, getCurrentInstance, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { MENU_KEY, SUB_MENU_KEY, type MenuItemEntry, type MenuRuntimeContext, type SubMenuBranch } from './menu-types'
import { cn } from '@/lib/utils'
import { menuLayoutVariants } from './menu-variants'

interface MenuProps {
    /** Layout mode: horizontal or vertical */
    mode?: 'horizontal' | 'vertical'
    /** Unique key of the default active menu item */
    defaultActive?: string
    /** Whether to enable vue-router pushing */
    router?: boolean
    /** Custom class list */
    class?: string
}

const props = withDefaults(defineProps<MenuProps>(), {
    mode: 'vertical',
    defaultActive: '',
    router: false,
    class: undefined,
})

const emit = defineEmits<{
    select: [index: string]
}>()

const activeIndex = ref(props.defaultActive)
const focusedIndex = ref<string | null>(null)
const openedMenus = ref<Set<string>>(new Set())
const instance = getCurrentInstance()
const rootRef = ref<HTMLElement | null>(null)

const registeredItems = ref<MenuItemEntry[]>([])
const subMenuChildren = new Map<string, ReadonlySet<string>>()
const childToParent = new Map<string, Set<string>>()
const subMenuBranches = new Map<string, SubMenuBranch>()
let pendingNavigation: { canUpdateActive: boolean } | undefined

const MENU_LEVEL_SELECTOR = '[role="menubar"], [role="menu"]'

function registerItem(entry: MenuItemEntry) {
    const previous = registeredItems.value.find((item) => item.index === entry.index)
    const hadFocus = previous ? isElementFocused(previous.el) : false
    const list = registeredItems.value.filter((i) => i.index !== entry.index)
    list.push(entry)
    registeredItems.value = list

    if (entry.disabled && (focusedIndex.value === entry.index || hadFocus)) {
        const next = getNearestAvailableItem(previous?.el ?? entry.el)
        focusedIndex.value = next?.index ?? null
        if (hadFocus && next) focusItem(next.index)
    }
}

function unregisterItem(index: string, restoreFocus = true) {
    const previous = registeredItems.value.find((item) => item.index === index)
    const hadFocus = previous ? isElementFocused(previous.el) : false
    registeredItems.value = registeredItems.value.filter((i) => i.index !== index)

    if (restoreFocus && (focusedIndex.value === index || hadFocus)) {
        const next = getNearestAvailableItem(previous?.el)
        focusedIndex.value = next?.index ?? null
        if (hadFocus && next) focusItem(next.index)
    }
}

function isElementFocused(element: HTMLElement): boolean {
    const activeElement = element.ownerDocument.activeElement
    return activeElement === element || (activeElement !== null && element.contains(activeElement))
}

function isItemVisible(index: string): boolean {
    const parents = childToParent.get(index)
    if (!parents || parents.size === 0) return true
    for (const parent of parents) {
        if (!openedMenus.value.has(parent)) return false
    }
    return true
}

function getAvailableItems(): MenuItemEntry[] {
    const visible = registeredItems.value.filter((item) => !item.disabled && isItemVisible(item.index))
    visible.sort((a, b) => {
        if (a.el === b.el) return 0
        const pos = a.el.compareDocumentPosition(b.el)
        return (pos & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1
    })
    return visible
}

function getNearestAvailableItem(anchor?: HTMLElement): MenuItemEntry | undefined {
    const available = getAvailableItems()
    if (!anchor) return available[0]

    const next = available.find((item) =>
        (anchor.compareDocumentPosition(item.el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
    )
    return next ?? available[available.length - 1]
}

const firstEnabledIndex = computed(() => getAvailableItems()[0]?.index ?? null)

const tabStopIndex = computed(() => {
    const available = getAvailableItems()
    if (focusedIndex.value !== null && available.some((item) => item.index === focusedIndex.value)) {
        return focusedIndex.value
    }
    if (available.some((item) => item.index === activeIndex.value)) {
        return activeIndex.value
    }
    return available[0]?.index ?? null
})

function focusItem(index: string) {
    focusedIndex.value = index
    const target = registeredItems.value.find((i) => i.index === index)
    if (target && target.el) {
        target.el.focus()
        target.el.scrollIntoView?.({ block: 'nearest' })
    }
}

function getKeyboardItems(current?: string): MenuItemEntry[] {
    const available = getAvailableItems()
    if (current === undefined) return available

    const owner = registeredItems.value.find(item => item.index === current)?.el.closest(MENU_LEVEL_SELECTOR)
    return owner ? available.filter(item => item.el.closest(MENU_LEVEL_SELECTOR) === owner) : available
}

function focusKeyboardItem(item: MenuItemEntry) {
    focusItem(item.index)
    if (props.mode !== 'horizontal' || item.el.closest(MENU_LEVEL_SELECTOR) !== rootRef.value) return

    for (const [index, branch] of subMenuBranches) {
        if (index !== item.index) branch.dismiss()
    }
}

function focusNextItem(current: string) {
    const available = getKeyboardItems(current)
    if (available.length === 0) return
    const currentIndex = available.findIndex((i) => i.index === current)
    const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % available.length
    focusKeyboardItem(available[nextIndex])
}

function focusPrevItem(current: string) {
    const available = getKeyboardItems(current)
    if (available.length === 0) return
    const currentIndex = available.findIndex((i) => i.index === current)
    const prevIndex = currentIndex === -1 ? available.length - 1 : (currentIndex - 1 + available.length) % available.length
    focusKeyboardItem(available[prevIndex])
}

function focusFirstItem(current?: string) {
    const available = getKeyboardItems(current)
    if (available.length > 0) {
        focusKeyboardItem(available[0])
    }
}

function focusLastItem(current?: string) {
    const available = getKeyboardItems(current)
    if (available.length > 0) {
        focusKeyboardItem(available[available.length - 1])
    }
}

function setSubMenuOpen(index: string, open: boolean) {
    if (openedMenus.value.has(index) === open) return
    const next = new Set(openedMenus.value)
    if (open) next.add(index)
    else next.delete(index)
    openedMenus.value = next
}

function openSubMenu(index: string, focusLast = false) {
    setSubMenuOpen(index, true)
    const trigger = registeredItems.value.find((item) => item.index === index)?.el
    nextTick(() => {
        if (!trigger || !isElementFocused(trigger) || !openedMenus.value.has(index)) return
        const submenuId = trigger.getAttribute('aria-controls')
        const children = getAvailableItems().filter((item) => item.el.closest(MENU_LEVEL_SELECTOR)?.id === submenuId)
        const child = focusLast ? children.at(-1) : children[0]
        if (child) focusItem(child.index)
    })
}

function closeSubMenu(index: string) {
    if (props.mode === 'horizontal') {
        const root = subMenuBranches.get(index)?.root
        for (const branch of subMenuBranches.values()) {
            if (root?.contains(branch.root)) branch.dismiss()
        }
    } else {
        setSubMenuOpen(index, false)
    }
    focusItem(index)
}

function registerSubMenuBranch(index: string, branch: SubMenuBranch) {
    subMenuBranches.set(index, branch)
}

function setHorizontalSubMenuOpen(index: string, open: boolean) {
    const wasOpen = openedMenus.value.has(index)
    setSubMenuOpen(index, open)
    if (open || !wasOpen) return

    const branch = subMenuBranches.get(index)
    const trigger = registeredItems.value.find((item) => item.index === index)
    if (!branch || !trigger || !isElementFocused(branch.root) || isElementFocused(trigger.el)) return

    const destination = trigger.disabled ? getNearestAvailableItem(trigger.el) : trigger
    if (destination) focusItem(destination.index)
}

function getMenuOwner(target: EventTarget | null): Element | null {
    return target instanceof Element ? target.closest('[role="menubar"]') : null
}

function handleEscape() {
    const root = rootRef.value
    if (!root || props.mode !== 'horizontal') return false

    const activeElement = root.ownerDocument.activeElement
    let focusedBranch: SubMenuBranch | undefined
    if (getMenuOwner(activeElement) === root) {
        for (const [index, branch] of subMenuBranches) {
            if (
                openedMenus.value.has(index) && branch.root.contains(activeElement) &&
                (!focusedBranch || focusedBranch.root.contains(branch.root))
            ) {
                focusedBranch = branch
            }
        }
    }

    for (const branch of subMenuBranches.values()) {
        if (!focusedBranch || focusedBranch.root.contains(branch.root)) branch.dismiss()
        else branch.cancelPendingOpen()
    }
    return Boolean(focusedBranch)
}

function handleMenuKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || getMenuOwner(event.target) !== rootRef.value) return
    if (handleEscape()) {
        event.preventDefault()
        event.stopPropagation()
    }
}

function handleDocumentKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented || getMenuOwner(event.target)) return
    const focusedMenu = getMenuOwner(rootRef.value?.ownerDocument.activeElement ?? null)
    if (!focusedMenu || focusedMenu === rootRef.value) handleEscape()
}

function handleDocumentClick(event: MouseEvent) {
    if (props.mode !== 'horizontal' || !(event.target instanceof Node)) return
    for (const branch of subMenuBranches.values()) {
        if (!branch.root.contains(event.target)) branch.dismiss()
    }
}

function registerSubMenu(index: string, children: ReadonlySet<string>) {
    const previousChildren = subMenuChildren.get(index)
    if (previousChildren) {
        for (const child of previousChildren) {
            if (!children.has(child)) unregisterSubMenuChild(index, child)
        }
    }
    subMenuChildren.set(index, children)
    for (const child of children) {
        const parents = childToParent.get(child)
        if (parents) parents.add(index)
        else childToParent.set(child, new Set([index]))
    }
    if (activeIndex.value) expandActiveSubMenuChain(activeIndex.value)
}

function unregisterSubMenuChild(parent: string, child: string) {
    const parents = childToParent.get(child)
    if (!parents) return
    parents.delete(parent)
    if (parents.size === 0) childToParent.delete(child)
}

function unregisterSubMenu(index: string) {
    const children = subMenuChildren.get(index)
    if (children) {
        for (const child of children) unregisterSubMenuChild(index, child)
    }
    subMenuChildren.delete(index)
    subMenuBranches.delete(index)
}

function expandActiveSubMenuChain(target: string) {
    if (props.mode !== 'vertical') return
    const toOpen = new Set(openedMenus.value)
    let changed = false
    const stack = [target]
    while (stack.length > 0) {
        const current = stack.pop()!
        const parents = childToParent.get(current)
        if (!parents) continue
        for (const parent of parents) {
            if (!toOpen.has(parent)) {
                toOpen.add(parent)
                stack.push(parent)
                changed = true
            }
        }
    }
    if (changed) openedMenus.value = toOpen
}

watch(() => props.defaultActive, (val) => {
    if (pendingNavigation) pendingNavigation.canUpdateActive = false
    setActiveItem(val)
})

function setActiveItem(index: string) {
    activeIndex.value = index
    if (index) expandActiveSubMenuChain(index)
}

function selectItem(index: string, route?: string | Record<string, unknown>) {
    pendingNavigation = undefined
    const to = props.router ? route || index : undefined
    interface GlobalRouterProperties {
        $router?: {
            push: (to: string | Record<string, unknown>) => Promise<unknown> | void
        }
    }
    const router = (instance?.proxy as unknown as GlobalRouterProperties | undefined)?.$router ||
        (instance?.appContext.config.globalProperties as GlobalRouterProperties | undefined)?.$router

    if (!to || !router) {
        setActiveItem(index)
        emit('select', index)
        if (to) console.warn('[BrutxUI Menu] router is true but vue-router was not found or is not available.')
        return undefined
    }

    const selectedElement = registeredItems.value.find(item => item.index === index)?.el
    const navigation = { canUpdateActive: true }
    pendingNavigation = navigation
    emit('select', index)

    return (async () => {
        let navigated = false
        try {
            const result = await router.push(to)
            navigated = !(result instanceof Error)
        } catch {
            // 被拒绝的导航保留当前高亮项。
        }

        await nextTick()
        if (pendingNavigation !== navigation) return false
        pendingNavigation = undefined

        const currentItem = registeredItems.value.find(item => item.el === selectedElement)
        if (!currentItem) return false
        if (navigated && navigation.canUpdateActive && props.router) setActiveItem(currentItem.index)
        return true
    })()
}

function toggleSubMenu(index: string) {
    setSubMenuOpen(index, !openedMenus.value.has(index))
}

const menuContext: MenuRuntimeContext = {
    activeIndex,
    focusedIndex,
    firstEnabledIndex,
    tabStopIndex,
    mode: computed(() => props.mode),
    router: computed(() => props.router),
    openedMenus,
    registerItem,
    unregisterItem,
    focusItem,
    focusNextItem,
    focusPrevItem,
    focusFirstItem,
    focusLastItem,
    selectItem,
    toggleSubMenu,
    openSubMenu,
    closeSubMenu,
    registerSubMenu,
    unregisterSubMenu,
    registerSubMenuBranch,
    setHorizontalSubMenuOpen,
}

provide(MENU_KEY, menuContext)
provide(SUB_MENU_KEY, null)

onMounted(() => {
    if (activeIndex.value) expandActiveSubMenuChain(activeIndex.value)
    const ownerDocument = rootRef.value?.ownerDocument
    ownerDocument?.addEventListener('click', handleDocumentClick)
    ownerDocument?.addEventListener('keydown', handleDocumentKeydown)
})

onBeforeUnmount(() => {
    const ownerDocument = rootRef.value?.ownerDocument
    ownerDocument?.removeEventListener('click', handleDocumentClick)
    ownerDocument?.removeEventListener('keydown', handleDocumentKeydown)
})

const menuClasses = computed(() => {
    return cn(
        'flex border-3 border-brutal shadow-brutal bg-brutal-bg p-2 rounded-brutal',
        menuLayoutVariants({ mode: props.mode }),
        props.class
    )
})
</script>

<template>
    <ul ref="rootRef" :class="menuClasses" role="menubar" :aria-orientation="props.mode" @keydown="handleMenuKeydown">
        <slot />
    </ul>
</template>
