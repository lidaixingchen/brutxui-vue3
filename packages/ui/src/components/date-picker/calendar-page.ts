import { computed, nextTick, readonly, ref, watch } from 'vue'
import { revealCalendarFocus } from './calendar-focus'
import { clampDateToBounds } from './date-picker-utils'

interface YearBounds {
    modelValue?: Date | null
    minDate?: Date
    maxDate?: Date
}

const GRID_ENTRY = '[role="gridcell"][tabindex="0"]:enabled'

export function focusCalendarGrid(event: Event) {
    if (!(event.target instanceof HTMLElement)) return
    const entry = event.target.querySelector<HTMLElement>(GRID_ENTRY)
    if (!entry) return
    event.preventDefault()
    entry.focus({ preventScroll: true })
    revealCalendarFocus(entry)
}

export function useYearPage(
    props: YearBounds,
    pageSize: () => number = () => 1,
    pageStart: (year: number) => number = year => year,
) {
    function targetYear() {
        const model = props.modelValue
        const date = model && Number.isFinite(model.getTime()) ? model : new Date()
        return clampDateToBounds(date, props.minDate, props.maxDate).getFullYear()
    }

    const start = ref(pageStart(targetYear()))
    const end = computed(() => start.value + pageSize() - 1)
    const valid = computed(() => !props.minDate || !props.maxDate || props.minDate <= props.maxDate)
    const canGoBack = computed(() => valid.value && (!props.minDate || start.value > props.minDate.getFullYear()))
    const canGoForward = computed(() => valid.value && (!props.maxDate || end.value < props.maxDate.getFullYear()))

    watch([() => props.modelValue, pageSize], () => {
        const year = targetYear()
        if (props.modelValue && start.value <= year && year <= end.value) return
        start.value = pageStart(year)
    })

    // 范围调整时保留仍有可选项的当前页。
    watch([() => props.minDate, () => props.maxDate], () => {
        if ((props.minDate && end.value < props.minDate.getFullYear())
            || (props.maxDate && start.value > props.maxDate.getFullYear())) {
            start.value = pageStart(targetYear())
        }
    })

    async function move(event: MouseEvent, years: number) {
        const button = event.currentTarget as HTMLButtonElement
        const hadFocus = button.ownerDocument.activeElement === button
        start.value += years
        if (!hadFocus) return
        await nextTick()
        // 翻页按钮到达边界后被禁用，键盘操作接续到本页可选项。
        const { activeElement, body } = button.ownerDocument
        if (button.disabled && (activeElement === body || activeElement === button)) {
            button.closest('[role="dialog"]')?.querySelector<HTMLElement>(GRID_ENTRY)?.focus()
        }
    }

    function previousPage(event: MouseEvent) {
        if (canGoBack.value) void move(event, -pageSize())
    }

    function nextPage(event: MouseEvent) {
        if (canGoForward.value) void move(event, pageSize())
    }

    return { start: readonly(start), canGoBack, canGoForward, previousPage, nextPage }
}
