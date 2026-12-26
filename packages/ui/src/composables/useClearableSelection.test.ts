import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import { useClearableSelection } from './useClearableSelection'

describe('useClearableSelection', () => {
    let scope: ReturnType<typeof effectScope>

    beforeEach(() => {
        scope = effectScope(true)
    })

    afterEach(() => {
        scope.stop()
    })

    function createClearableSelection<TValue = unknown>(
        options: Parameters<typeof useClearableSelection<TValue>>[0],
    ) {
        return scope.run(() => useClearableSelection<TValue>(options))!
    }

    it('有值时直接提供清除操作，随清空、禁用和配置变化同步', () => {
        const modelValue = ref(['one'])
        const clearable = ref(true)
        const disabled = ref(false)
        const { showClear } = createClearableSelection({
            modelValue, clearable, disabled,
            emptyValue: () => [],
            onClear: vi.fn(),
        })
        expect(showClear.value).toBe(true)
        disabled.value = true
        expect(showClear.value).toBe(false)
        disabled.value = false
        clearable.value = false
        expect(showClear.value).toBe(false)
        clearable.value = true
        modelValue.value = []
        expect(showClear.value).toBe(false)
    })

    it('clears to the configured empty value', () => {
        const onClear = vi.fn()
        const clearableSelection = createClearableSelection<string[] | undefined>({
            modelValue: () => ['one'],
            clearable: () => true,
            emptyValue: () => [],
            onClear,
        })
        const event = new Event('click')

        const emptyValue = clearableSelection.clearSelection(event)

        expect(emptyValue).toEqual([])
        expect(onClear).toHaveBeenCalledWith([], event)
    })

    it('uses the latest empty value', () => {
        const onClear = vi.fn()
        const emptyValue = ref<string[] | undefined>([])
        const clearableSelection = createClearableSelection<string[] | undefined>({
            modelValue: () => ['one'],
            clearable: () => true,
            emptyValue,
            onClear,
        })
        emptyValue.value = undefined
        const event = new Event('click')

        clearableSelection.clearSelection(event)

        expect(onClear).toHaveBeenCalledWith(undefined, event)
    })

    it('清除动作阻止默认行为和冒泡，完成后回焦触发器', () => {
        const focusTrigger = vi.fn()
        const onClear = vi.fn()
        const clearableSelection = createClearableSelection({
            modelValue: () => 'one',
            clearable: () => true,
            emptyValue: () => undefined,
            focusTrigger,
            onClear,
        })
        const event = new Event('click', { cancelable: true })
        vi.spyOn(event, 'stopPropagation')

        clearableSelection.handleClear(event)

        expect(event.stopPropagation).toHaveBeenCalled()
        expect(event.defaultPrevented).toBe(true)
        expect(focusTrigger).toHaveBeenCalledAfter(onClear)
        expect(onClear).toHaveBeenCalledWith(undefined, event)
    })
})
