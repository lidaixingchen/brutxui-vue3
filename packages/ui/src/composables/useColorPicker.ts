import { ref, readonly, computed, watch, toValue, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { formatColor, parseColor } from '../lib/color'
import type { ColorPickerFormat } from '../components/color-picker/types'

type ColorPickerEmit = ((event: 'open') => void)
    & ((event: 'close') => void)
    & ((event: 'change', value: string | null) => void)
    & ((event: 'update:modelValue', value: string | null) => void)

export interface UseColorPickerOptions {
    modelValue?: MaybeRefOrGetter<string | null | undefined>
    format?: MaybeRefOrGetter<ColorPickerFormat>
    showAlpha?: MaybeRefOrGetter<boolean>
    disabled?: MaybeRefOrGetter<boolean>
    openProp?: MaybeRefOrGetter<boolean | undefined>
    emitUpdateOpen?: (value: boolean) => void
    emit: ColorPickerEmit
}

export interface UseColorPickerReturn {
    open: Ref<boolean>
    displayValue: Readonly<Ref<string | null>>
    normalizedDisplay: ComputedRef<string | null>
    swatchStyle: ComputedRef<{ backgroundColor: string }>
    handlePanelUpdate: (value: string | null) => void
    handlePanelConfirm: (value: string | null) => void
    handlePanelClear: () => void
    handleClearClick: (event: Event) => void
    handleTriggerKeydown: (event: KeyboardEvent) => void
}

export function useColorPicker(options: UseColorPickerOptions): UseColorPickerReturn {
    const internalOpen = ref(false)
    const controlledOpen = computed(() => toValue(options.openProp))
    const disabled = computed(() => Boolean(toValue(options.disabled)))
    const awaitingControlledClose = ref(false)
    const requestedOpen = computed(() => controlledOpen.value ?? internalOpen.value)
    const panelBlocked = computed(() => disabled.value || awaitingControlledClose.value)
    const open = computed<boolean>({
        get: () => !panelBlocked.value && requestedOpen.value,
        set: (val) => {
            if (panelBlocked.value) return
            if (controlledOpen.value === undefined) internalOpen.value = val
            options.emitUpdateOpen?.(val)
        },
    })

    watch([disabled, controlledOpen], ([isDisabled, controlled]) => {
        // 父级确认关闭或解除绑定前，已取消的面板保持关闭。
        if (controlled !== true) awaitingControlledClose.value = false
        if (!isDisabled || awaitingControlledClose.value || !requestedOpen.value) return
        awaitingControlledClose.value = controlled === true
        internalOpen.value = false
        options.emitUpdateOpen?.(false)
    }, { immediate: true })

    const displayValue = ref<string | null>(toValue(options.modelValue) || null)
    let committedValue = displayValue.value
    let previewValue: string | null | undefined

    // 面板内确认关闭（handlePanelConfirm）时跳过 displayValue 重置，
    // 避免父组件异步/延迟更新 modelValue 时用旧值覆盖刚确认的颜色
    let skipResetOnClose = false

    watch(open, (isOpen) => {
        if (isOpen) {
            skipResetOnClose = false
            options.emit('open')
        } else {
            if (!skipResetOnClose) {
                const currentModel = toValue(options.modelValue)
                displayValue.value = currentModel === undefined ? committedValue : currentModel || null
            }
            skipResetOnClose = false
            previewValue = undefined
            options.emit('close')
        }
    })

    watch(() => toValue(options.modelValue), (value) => {
        if (value !== undefined) committedValue = value || null
        displayValue.value = committedValue
        if (displayValue.value !== previewValue) previewValue = undefined
    })

    const normalizedDisplay = computed(() => {
        // 基于 displayValue 计算显示：面板内编辑未提交时，触发器文本同步展示待选颜色
        const value = displayValue.value
        if (!value) return null
        const hsv = parseColor(value)
        if (!hsv) return null
        return formatColor(hsv, toValue(options.format) ?? 'hex', toValue(options.showAlpha))
    })

    const swatchStyle = computed(() => ({
        backgroundColor: normalizedDisplay.value ?? 'transparent',
    }))

    function handlePanelUpdate(value: string | null) {
        if (panelBlocked.value) return
        displayValue.value = value
        previewValue = value
        options.emit('update:modelValue', value)
    }

    function commitValue(value: string | null) {
        const alreadyPublished = value === previewValue
        displayValue.value = value
        committedValue = value
        previewValue = undefined
        if (!alreadyPublished) options.emit('update:modelValue', value)
        options.emit('change', value)
    }

    function handlePanelConfirm(value: string | null) {
        if (panelBlocked.value) return
        skipResetOnClose = open.value
        commitValue(value)
        open.value = false
    }

    function handlePanelClear() {
        if (panelBlocked.value) return
        commitValue(null)
    }

    function handleClearClick(event: Event) {
        event.stopPropagation()
        if (disabled.value) return
        if (open.value) handlePanelConfirm(null)
        else commitValue(null)
    }

    function handleTriggerKeydown(event: KeyboardEvent) {
        if (panelBlocked.value) return
        if (open.value) {
            // 面板打开后按 Escape 关闭，未确认的值由 watch(open) 在关闭时回退到 modelValue
            if (event.key === 'Escape') {
                open.value = false
            }
            return
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            open.value = true
        }
    }

    return {
        open,
        displayValue: readonly(displayValue),
        normalizedDisplay,
        swatchStyle,
        handlePanelUpdate,
        handlePanelConfirm,
        handlePanelClear,
        handleClearClick,
        handleTriggerKeydown,
    }
}
