import { readonly, shallowRef, watch } from 'vue'

export interface CalendarRange {
    start: Date
    end: Date
}

export function isSameCalendarRange(a: CalendarRange, b: CalendarRange) {
    return a.start.getTime() === b.start.getTime() && a.end.getTime() === b.end.getTime()
}

export function useCalendarRangePreview(
    getModelValue: () => CalendarRange | null,
    cancelCalendarDrag: (value: CalendarRange | null) => void,
) {
    const modelValue = shallowRef(getModelValue())
    let preview: CalendarRange | undefined

    function hasPreview() {
        return preview !== undefined
    }

    function finishPreview() {
        preview = undefined
    }

    function cancelPreview(value = getModelValue()) {
        finishPreview()
        // 直接同步选区并结束拖动，保留现有日历网格和当前焦点。
        cancelCalendarDrag(value)
        modelValue.value = value
    }

    function recordPreview(value: CalendarRange) {
        preview = value
    }

    watch(getModelValue, (value) => {
        // 接受拖动预览时保留日历的原选区，拖动状态继续由日历维护。
        if (value && preview && isSameCalendarRange(value, preview)) return

        cancelPreview(value)
    })

    return {
        modelValue: readonly(modelValue),
        hasPreview,
        finishPreview,
        cancelPreview,
        recordPreview,
    }
}
