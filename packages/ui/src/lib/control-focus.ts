import { onBeforeUpdate, onUpdated, type Ref } from 'vue'

type FocusTarget = () => HTMLElement | null | undefined

/** 更新前记录所在操作组，更新后只接管因移除或禁用而丢失的焦点。 */
export function useControlFocus(
    container: Readonly<Ref<HTMLElement | null>>,
    prepare: (group: HTMLElement, active: HTMLElement) => FocusTarget | undefined,
) {
    let restore: (() => void) | undefined
    onBeforeUpdate(() => {
        restore = undefined
        const group = container.value
        if (!group) return
        const doc = group.ownerDocument
        const active = doc.activeElement
        const view = doc.defaultView
        if (!view || !(active instanceof view.HTMLElement) || active === group || !group.contains(active)) return

        const target = prepare(group, active)
        if (!target) return
        restore = () => {
            if (group !== container.value || !group.isConnected) return
            if (active.isConnected && !active.matches(':disabled')) return
            if (doc.activeElement !== active && doc.activeElement !== doc.body) return
            target()?.focus({ preventScroll: true })
        }
    })
    onUpdated(() => {
        const apply = restore
        restore = undefined
        apply?.()
    })
}
