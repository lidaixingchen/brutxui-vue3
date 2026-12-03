<script setup lang="ts">
import { computed, defineComponent, h, nextTick, useTemplateRef, watch } from 'vue'
import { DatePicker, useCalendar, type createDatePicker } from 'v-calendar'
import 'v-calendar/style.css'
import { useLocale } from '@/composables/useLocale'
import { zhCN } from '@/locales/zh-CN'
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
    dateParts: CalendarContext['dateParts']['value']
    locale: CalendarContext['locale']['value']
}
const calendar = useTemplateRef<CalendarInstance>('calendar')
const selection = computed(() => mapCalendarValue(props.modelValue, toCalendarDate))

function selectionPage(value: Date | CalendarRange | null) {
    const date = value instanceof Date ? value : value?.start
    if (!date || !Number.isFinite(date.getTime())) return undefined
    return { year: date.getFullYear(), month: date.getMonth() + 1 }
}

const initialPage = computed(() => selectionPage(selection.value) ?? selectionPage(toCalendarDate(new Date())))
let completedRange: CalendarRange | undefined

watch(selection, async (value, previous) => {
    const echoedRange = value && !(value instanceof Date) && completedRange
        && isSameCalendarRange(value, completedRange)
    completedRange = undefined
    const page = selectionPage(value)
    const previousPage = selectionPage(previous)
    // 范围完成时保留结束日期所在的页面，外部跨月更新定位到范围起点。
    if (echoedRange || !page || (page.year === previousPage?.year && page.month === previousPage.month)) return
    await nextTick()
    const currentPage = selectionPage(selection.value)
    if (page.year === currentPage?.year && page.month === currentPage.month) {
        void calendar.value?.move(page, { transition: 'none' })
    }
})

const { locale } = useLocale()
const datePickerLocale = computed(() => locale.value.code ?? zhCN.code)
const minDate = computed(() => props.minDate && toCalendarDate(props.minDate))
const maxDate = computed(() => props.maxDate && toCalendarDate(props.maxDate))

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
        @update:model-value="handleUpdate"
        @drag="handleDrag"
    >
        <template #header-prev-button>
            <slot name="header-prev-button" />
        </template>
        <template #header-title>
            <CalendarTitle />
        </template>
        <template #header-next-button>
            <slot name="header-next-button" />
        </template>
        <template #nav>
            <CalendarNavigation />
        </template>
        <template #day-content="{ day, dayProps, dayEvents }">
            <slot name="day-content" v-bind="daySlotProps(day, dayProps)" :day-events="dayEvents" />
        </template>
    </DatePicker>
</template>
