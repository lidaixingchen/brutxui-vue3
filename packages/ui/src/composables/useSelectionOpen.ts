import { computed, ref, toValue, watch, type MaybeRefOrGetter } from 'vue'

interface SelectionOpenOptions {
    openProp?: MaybeRefOrGetter<boolean | undefined>
    defaultOpen?: boolean
    disabled?: MaybeRefOrGetter<boolean>
    emitUpdateOpen?: (open: boolean) => void
    onCancel?: () => void
}

export function getSelectionArrow(event: KeyboardEvent, source: 'trigger' | 'search') {
    if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (event.altKey && (source !== 'trigger' || event.key !== 'ArrowDown')) return
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    return event.key
}

export function useSelectionOpen(options: SelectionOpenOptions) {
    const controlled = computed(() => toValue(options.openProp))
    const disabled = computed(() => Boolean(toValue(options.disabled)))
    const internalOpen = ref(options.defaultOpen ?? false)
    const awaitingClose = ref(false)
    const panelBlocked = computed(() => disabled.value || awaitingClose.value)

    const open = computed({
        get: () => !panelBlocked.value && (controlled.value ?? internalOpen.value),
        set: (value: boolean) => {
            if (panelBlocked.value) return
            if (controlled.value === undefined) internalOpen.value = value
            options.emitUpdateOpen?.(value)
        },
    })

    watch([disabled, controlled], ([blocked, requested]) => {
        // 禁用取消本次展开。受控面板等待父级确认关闭或解除绑定，避免恢复可用时自动重开。
        if (requested !== true) awaitingClose.value = false
        if (requested !== undefined) internalOpen.value = requested && !awaitingClose.value
        if (!blocked || !internalOpen.value) return

        awaitingClose.value = requested === true
        internalOpen.value = false
        options.onCancel?.()
        options.emitUpdateOpen?.(false)
    }, { immediate: true })

    function handleTriggerArrow(event: KeyboardEvent) {
        if (panelBlocked.value || open.value || !getSelectionArrow(event, 'trigger')) return
        event.preventDefault()
        open.value = true
    }

    return { open, panelBlocked, handleTriggerArrow }
}
