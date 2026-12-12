<script setup lang="ts">
import { computed, defineComponent, h, nextTick, useTemplateRef, watch } from 'vue'
import { DatePicker, useCalendar, type createDatePicker } from 'v-calendar'
import 'v-calendar/style.css'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { useLocale } from '@/composables/useLocale'
import { zhCN } from '@/locales/zh-CN'
import { handleCalendarHeaderKeydown, hideDepartingCalendarPages, useCalendarHeaderLabels } from '@/lib/calendar-header'
import CalendarNavigation from './CalendarNavigation.vue'
import { isSameCalendarRange, type CalendarRange } from './calendar-range-preview'
import { fromCalendarDate, mapCalendarValue, toCalendarDate } from './calendar-year'

const props = defineProps<{
    modelValue: Date | CalendarRange | null
    minDate?: Date
    maxDate?: Date
}>()

const emit = defineEmits<{
    'update:modelValue': [value: Date | CalendarRange | null]
    drag: [value: CalendarRange]
}>()

type CalendarContext = ReturnType<typeof createDatePicker>
type CalendarInstance = Pick<CalendarContext, 'move' | 'updateValue'> & {
    isDragging: boolean
    calendarRef: CalendarContext['calendarRef']['value']
    dateParts: CalendarContext['dateParts']['value']
    locale: CalendarContext['locale']['value']
}
const calendar = useTemplateRef<CalendarInstance>('calendar')
const selection = computed(() => mapCalendarValue(props.modelValue, toCalendarDate))

function selectionDate(value: Date | CalendarRange | null) {
    const date = value instanceof Date ? value : value?.start
    return date && Number.isFinite(date.getTime()) ? date : undefined
}

function pageForDate(date: Date) {
    return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

function isSameMonth(a: Date, b: Date | undefined) {
    return a.getFullYear() === b?.getFullYear() && a.getMonth() === b.getMonth()
}

const initialPage = computed(() => pageForDate(selectionDate(selection.value) ?? toCalendarDate(new Date())))
let completedRange: CalendarRange | undefined
let pendingDayFocus: HTMLElement | undefined

function focusSelectionDay(container: HTMLElement, date: Date, locale: CalendarInstance['locale']) {
    const firstDay = new Date(date)
    firstDay.setDate(1)
    const pane = container.querySelector(
        `.vc-pane-layout:not([class*="-leave-active"]) .vc-day.in-month.id-${locale.getDayId(firstDay)}`,
    )?.closest('.vc-pane-layout')
    const enabledDay = '.vc-day-content[aria-disabled="false"]'
    const selected = pane?.querySelector<HTMLElement>(`.vc-day.in-month.id-${locale.getDayId(date)} ${enabledDay}`)
    const fallback = pane?.querySelector<HTMLElement>(`.vc-day.in-month ${enabledDay}`)
    const target = selected ?? fallback
    target?.focus({ preventScroll: true })
}

watch(selection, async (value, previous) => {
    const echoedRange = value && !(value instanceof Date) && completedRange
        && isSameCalendarRange(value, completedRange)
    completedRange = undefined
    const date = selectionDate(value)
    // 范围完成时保留结束日期所在的页面，外部跨月更新定位到范围起点。
    if (echoedRange || !date || isSameMonth(date, selectionDate(previous))) return
    await nextTick()
    const instance = calendar.value
    if (!instance || !isSameMonth(date, selectionDate(selection.value))) return

    const calendarElement = instance.calendarRef?.containerRef
    const container = calendarElement instanceof HTMLElement ? calendarElement : undefined
    const active = container?.ownerDocument.activeElement
    if (active instanceof HTMLElement && container?.contains(active) && active.matches('.vc-day-content')) {
        pendingDayFocus = active
    } else if (active !== container?.ownerDocument.body) {
        pendingDayFocus = undefined
    }

    const moved = await instance.move(pageForDate(date), { transition: 'none' })
    await nextTick()
    const currentDate = selectionDate(selection.value)
    if (currentDate && !isSameMonth(date, currentDate)) return

    const previousDay = pendingDayFocus
    pendingDayFocus = undefined
    if (!moved || !currentDate || !previousDay || !container?.isConnected) return
    const { activeElement, body } = container.ownerDocument
    // 网格替换时只延续当前实例原本持有的日期焦点。
    if (activeElement === previousDay || (activeElement === body && !previousDay.isConnected)) {
        focusSelectionDay(container, currentDate, instance.locale)
    }
})

const { locale } = useLocale()
const datePickerLocale = computed(() => locale.value.code ?? zhCN.code)
const headerLabels = useCalendarHeaderLabels()
const minDate = computed(() => props.minDate && toCalendarDate(props.minDate))
const maxDate = computed(() => props.maxDate && toCalendarDate(props.maxDate))

function handleTransitionStart() {
    const element = calendar.value?.calendarRef?.containerRef
    if (element instanceof HTMLElement) hideDepartingCalendarPages(element)
}

const dateLabel = computed(() => new Intl.DateTimeFormat(calendar.value?.locale.id, {
    weekday: 'long',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
}))

function daySlotProps<T extends { date: Date; isToday: boolean }, TProps extends object>(day: T, dayProps: TProps) {
    const date = fromCalendarDate(day.date)
    const today = new Date()
    return {
        day: { ...day, date, isToday: today.toDateString() === date.toDateString() },
        dayProps: { ...dayProps, 'aria-label': dateLabel.value.format(date) },
    }
}

const MIDDLE_OF_MONTH = 15
const CalendarTitle = defineComponent({
    setup() {
        const { firstPage, locale } = useCalendar()
        return () => {
            const page = firstPage.value
            if (!page) return null
            const date = fromCalendarDate(page.monthComps.firstDayOfMonth)
            date.setDate(MIDDLE_OF_MONTH)
            return h('span', { class: 'font-black text-xs sm:text-sm tracking-tight uppercase text-brutal-fg' },
                locale.value.formatDate(date, locale.value.masks.title))
        }
    },
})

function handleUpdate(value: Date | CalendarRange | null) {
    completedRange = value && !(value instanceof Date) ? value : undefined
    emit('update:modelValue', mapCalendarValue(value, fromCalendarDate))
}

function handleDrag(value: CalendarRange | null) {
    completedRange = undefined
    if (value) emit('drag', { start: fromCalendarDate(value.start), end: fromCalendarDate(value.end) })
}

const isDragging = computed(() => calendar.value?.isDragging)
const selectedRange = computed(() => {
    const [start, end] = calendar.value?.dateParts ?? []
    return start && end ? { start: fromCalendarDate(start.date), end: fromCalendarDate(end.date) } : null
})

function finishDrag(value: CalendarRange | null) {
    void calendar.value?.updateValue(mapCalendarValue(value, toCalendarDate), { dragging: false })
    completedRange = undefined
}

defineExpose({ isDragging, selectedRange, finishDrag })
</script>

<template>
    <DatePicker
        ref="calendar"
        :model-value="selection"
        :locale="datePickerLocale"
        :min-date="minDate"
        :max-date="maxDate"
        :initial-page="initialPage"
        @keydown.capture="handleCalendarHeaderKeydown"
        @update:model-value="handleUpdate"
        @drag="handleDrag"
        @transition-start="handleTransitionStart"
    >
        <template #header-prev-button>
            <ChevronLeft aria-hidden="true" class="w-4 h-4" />
            <span class="sr-only">{{ headerLabels.previousMonth }}</span>
        </template>
        <template #header-title>
            <CalendarTitle />
        </template>
        <template #header-next-button>
            <ChevronRight aria-hidden="true" class="w-4 h-4" />
            <span class="sr-only">{{ headerLabels.nextMonth }}</span>
        </template>
        <template #nav>
            <CalendarNavigation />
        </template>
        <template #day-content="{ day, dayProps, dayEvents }">
            <slot name="day-content" v-bind="daySlotProps(day, dayProps)" :day-events="dayEvents" />
        </template>
    </DatePicker>
</template>
