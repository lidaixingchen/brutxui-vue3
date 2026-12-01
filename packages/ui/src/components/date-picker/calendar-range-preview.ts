import { readonly, shallowRef, watch } from 'vue'

export interface CalendarRange {
    start: Date
    end: Date
}

export function useCalendarRangePreview(
    getModelValue: () => CalendarRange | null,
    cancelCalendarDrag: (value: CalendarRange | null) => void,
) {
    const modelValue = shallowRef(getModelValue())
    const previews: CalendarRange[] = []

    function hasPreview() {
        return previews.length > 0
    }

    function finishPreview() {
        previews.length = 0
    }

    function cancelPreview(value = getModelValue()) {
        finishPreview()
        // 直接同步选区并结束拖动，保留现有日历网格和当前焦点。
        cancelCalendarDrag(value)
        modelValue.value = value
    }

    function recordPreview(value: CalendarRange) {
        previews.push(value)
    }

    watch(getModelValue, (value) => {
        // 接受拖动预览时保留日历的原选区，拖动状态继续由日历维护。
        if (value && previews.some(({ start, end }) =>
            start.getTime() === value.start.getTime() && end.getTime() === value.end.getTime(),
        )) return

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
