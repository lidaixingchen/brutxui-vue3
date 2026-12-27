import { onBeforeUpdate, onUpdated, type Ref } from 'vue'

type FocusContainer = Readonly<Ref<HTMLElement | null>>
type FocusPreparation = (group: HTMLElement, active: HTMLElement) => (() => void) | undefined
type FocusTarget = () => HTMLElement | null | undefined

/** 仅当焦点留在原控件或随 DOM 更新丢失时，才执行该次更新准备的恢复动作。 */
export function prepareFocusRestore(container: FocusContainer, prepare: FocusPreparation) {
    const group = container.value
    if (!group) return
    const doc = group.ownerDocument
    const active = doc.activeElement
    const view = doc.defaultView
    if (!view || !(active instanceof view.HTMLElement) || active === group || !group.contains(active)) return

    const apply = prepare(group, active)
    if (!apply) return
    return () => {
        if (group !== container.value || !group.isConnected) return
        if (doc.activeElement !== active && doc.activeElement !== doc.body) return
        apply()
    }
}

function useFocusAfterUpdate(container: FocusContainer, prepare: FocusPreparation) {
    let restore: (() => void) | undefined
    onBeforeUpdate(() => {
        restore = prepareFocusRestore(container, prepare)
    })
    onUpdated(() => {
        const apply = restore
        restore = undefined
        apply?.()
    })
}

/** 更新前记录所在操作组，更新后只接管因移除或禁用而丢失的焦点。 */
export function useControlFocus(
    container: FocusContainer,
    prepare: (group: HTMLElement, active: HTMLElement) => FocusTarget | undefined,
) {
    useFocusAfterUpdate(container, (group, active) => {
        const target = prepare(group, active)
        if (!target) return
        return () => {
            if (active.isConnected && !active.matches(':disabled')) return
            target()?.focus({ preventScroll: true })
        }
    })
}

/** 带键的列表项跨位置移动时浏览器会释放焦点。仅跟随仍在同一项内的原控件。 */
export function useReorderFocus(container: FocusContainer) {
    useFocusAfterUpdate(container, (group, active) => {
        const items = group.children
        let index = 0
        while (index < items.length && !items[index].contains(active)) index++
        const item = items[index]
        if (!item) return
        return () => {
            if (group.ownerDocument.activeElement !== group.ownerDocument.body) return
            if (item !== items[index] && item.parentElement === group && item.contains(active)) active.focus()
        }
    })
}
