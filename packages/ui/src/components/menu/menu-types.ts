import type { ComputedRef, InjectionKey, Ref } from 'vue'

export interface MenuItemEntry {
    index: string
    el: HTMLElement
    disabled: boolean
    isSubMenuTrigger?: boolean
}

export const SUB_MENU_HOVER_DELAY_MS = 150

export interface MenuContext {
    activeIndex: Ref<string>
    focusedIndex: Ref<string | null>
    firstEnabledIndex: ComputedRef<string | null>
    mode: Ref<'horizontal' | 'vertical'>
    router: Ref<boolean>
    openedMenus: Ref<Set<string>>
    registerItem: (entry: MenuItemEntry) => void
    unregisterItem: (index: string) => void
    focusItem: (index: string) => void
    focusNextItem: (current: string) => void
    focusPrevItem: (current: string) => void
    focusFirstItem: () => void
    focusLastItem: () => void
    selectItem: (index: string, route?: string | Record<string, unknown>) => void
    toggleSubMenu: (index: string) => void
    openSubMenu: (index: string) => void
    closeSubMenu: (index: string) => void
    registerSubMenu: (index: string, children: ReadonlySet<string>) => void
    unregisterSubMenu: (index: string) => void
}

export interface MenuRuntimeContext extends MenuContext {
    tabStopIndex: ComputedRef<string | null>
    focusFirstItem: (current?: string) => void
    focusLastItem: (current?: string) => void
    openSubMenu: (index: string, focusLast?: boolean) => void
    unregisterItem: (index: string, restoreFocus?: boolean) => void
    selectItem: (index: string, route?: string | Record<string, unknown>) => Promise<boolean> | undefined
    registerSubMenuBranch: (index: string, branch: SubMenuBranch) => void
    setHorizontalSubMenuOpen: (index: string, open: boolean) => void
}

export interface SubMenuBranch {
    root: HTMLElement
    dismiss: () => void
    cancelPendingOpen: () => void
}

export interface SubMenuContext {
    registerChild: (index: string) => void
    unregisterChild: (index: string) => void
    notifyItemSelected: () => void
    closeAndFocusTrigger: () => void
}

export const MENU_KEY: InjectionKey<MenuContext> = Symbol.for('BrutxMenu')
export const SUB_MENU_KEY: InjectionKey<SubMenuContext | null> = Symbol('BrutxSubMenu')
