import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { hasSelectionValue } from '@/lib/selection-value'

export interface UseClearableSelectionOptions<TValue = unknown> {
    modelValue?: MaybeRefOrGetter<TValue | null | undefined>
    clearable?: MaybeRefOrGetter<boolean>
    disabled?: MaybeRefOrGetter<boolean>
    emptyValue: MaybeRefOrGetter<TValue>
    focusTrigger?: () => void
    /** 消费方回写空值后，清除按钮随选中状态隐藏。 */
    onClear: (value: TValue, event: Event) => void
}

export interface UseClearableSelectionReturn<TValue = unknown> {
    showClear: ComputedRef<boolean>
    handleClear: (event: Event) => void
    clearSelection: (event: Event) => TValue
}

export function useClearableSelection<TValue = unknown>(
    options: UseClearableSelectionOptions<TValue>
): UseClearableSelectionReturn<TValue> {
    const showClear = computed(() =>
        !!toValue(options.clearable) && !toValue(options.disabled) && hasSelectionValue(toValue(options.modelValue))
    )

    function clearSelection(event: Event): TValue {
        const emptyValue = toValue(options.emptyValue)
        try {
            options.onClear(emptyValue, event)
        } catch (err) {
            // 回调异常不应中断所在的原生事件处理链（尤其经 handleClear 触发时），记录日志便于排查
            console.error('[useClearableSelection] onClear callback threw:', err)
        }
        return emptyValue
    }

    function handleClear(event: Event) {
        event.preventDefault()
        event.stopPropagation()
        clearSelection(event)
        options.focusTrigger?.()
    }

    return { showClear, handleClear, clearSelection }
}
