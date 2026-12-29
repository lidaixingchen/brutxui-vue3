<script setup lang="ts">
import { computed, defineAsyncComponent, useTemplateRef } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { defineAsyncCalendar } from './calendar-component'
import { pickerPanelAttrs, type PickerPanelAttributes } from '@/lib/selection-panel-name'
import { cn } from '@/lib/utils'
import { calendarDayProps } from '@/lib/calendar-day-variants'
import { useLocale } from '@/composables/useLocale'
import { zhCN } from '@/locales/zh-CN'
import { getWeekStartDate } from '@/lib/date'
import { handleCalendarHeaderKeydown, hideDepartingCalendarPages, useCalendarHeaderLabels } from '@/lib/calendar-header'
import {
    datePickerCalendarClasses,
    datePickerCalendarColumnClasses,
    datePickerCalendarPanelVariants,
} from './date-picker-variants'
import { type DatePickerShortcut } from './types'
import DatePickerShortcuts from './DatePickerShortcuts.vue'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'
import { useCalendarDayEvents } from './calendar-day-events'
import './panel-styles.css'

const CalendarNavigation = defineAsyncComponent(() => import('../calendar/CalendarNavigation.vue'))
const DatePicker = defineAsyncCalendar(async () => {
    const [calendar] = await Promise.all([import('v-calendar'), import('v-calendar/style.css')])
    return calendar.DatePicker
})

interface WeekPickerPanelProps extends /* @vue-ignore */ PickerPanelAttributes {
    modelValue?: Date | null
    weekStartsOn?: 0 | 1
    minDate?: Date
    maxDate?: Date
    shortcuts?: DatePickerShortcut[]
    clearable?: boolean
    ariaLabel?: string
}

const props = withDefaults(defineProps<WeekPickerPanelProps>(), {
    modelValue: null,
    weekStartsOn: 1,
    minDate: undefined,
    maxDate: undefined,
    shortcuts: () => [],
    clearable: true,
    ariaLabel: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: Date | null]
    confirm: [value: Date | null]
    clear: []
}>()

const { locale, t } = useLocale()
const datePickerLocale = computed(() => locale.value.code ?? zhCN.code)
const headerLabels = useCalendarHeaderLabels()
const calendarRoot = useTemplateRef<HTMLDivElement>('calendarRoot')
const { dayListeners, fromDayEvent } = useCalendarDayEvents()

function handleTransitionStart() {
    hideDepartingCalendarPages(calendarRoot.value?.querySelector<HTMLElement>(':scope > .vc-container'))
}
const onCalendarUpdate = fromDayEvent(handleUpdate)

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.weekPlaceholder'))
const resolvedClearLabel = computed(() => t('datePicker.clear'))
const resolvedConfirmLabel = computed(() => t('datePicker.confirm'))

const panelClasses = computed(() => cn(datePickerCalendarPanelVariants()))

const vCalendarFirstDayOfWeek = computed<1 | 2>(() => (props.weekStartsOn === 0 ? 1 : 2))

const weekAttributes = computed(() => {
    if (!props.modelValue) return []
    const start = getWeekStartDate(props.modelValue, props.weekStartsOn)
    const end = new Date(start)
    end.setDate(end.getDate() + 6)
    return [{
        key: 'week-range',
        highlight: {
            class: 'brutal-week-range',
            contentClass: 'brutal-week-range-content',
        },
        dates: { start, end },
    }]
})

const selectAttribute = computed(() => ({
    highlight: {
        class: 'brutal-selected',
        contentClass: 'brutal-selected-content',
    },
}))

function handleUpdate(value: Date | null) {
    if (value instanceof Date) {
        const weekStart = getWeekStartDate(value, props.weekStartsOn)
        emit('update:modelValue', weekStart)
    } else if (value === null) {
        emit('update:modelValue', null)
    }
}

function handleConfirm() {
    emit('confirm', props.modelValue)
}

function handleClear() {
    emit('clear')
    emit('update:modelValue', null)
}
</script>

<template>
    <div :class="panelClasses" v-bind="pickerPanelAttrs($attrs, resolvedAriaLabel)">
        <DatePickerShortcuts
            v-if="shortcuts.length"
            :shortcuts="shortcuts"
            :model-value="modelValue"
            :week-starts-on="weekStartsOn"
            :min-date="minDate"
            :max-date="maxDate"
            @select="handleUpdate"
        />

        <div :class="datePickerCalendarColumnClasses">
            <div ref="calendarRoot" :class="datePickerCalendarClasses">
                <DatePicker
                    :model-value="modelValue"
                    :locale="datePickerLocale"
                    mode="date"
                    :min-date="minDate"
                    :max-date="maxDate"
                    :attributes="weekAttributes"
                    :select-attribute="selectAttribute"
                    trim-weeks
                    :first-day-of-week="vCalendarFirstDayOfWeek"
                    :popover="false"
                    @keydown.capture="handleCalendarHeaderKeydown"
                    @update:model-value="onCalendarUpdate"
                    @transition-start="handleTransitionStart"
                >
                    <template #header-prev-button>
                        <ChevronLeft aria-hidden="true" class="w-4 h-4" />
                        <span class="sr-only">{{ headerLabels.previousMonth }}</span>
                    </template>
                    <template #header-title-wrapper>
                        <CalendarNavigation />
                    </template>
                    <template #header-next-button>
                        <ChevronRight aria-hidden="true" class="w-4 h-4" />
                        <span class="sr-only">{{ headerLabels.nextMonth }}</span>
                    </template>
                    <template #day-content="{ day, dayProps, dayEvents }">
                        <div
                            v-bind="calendarDayProps(day, dayProps)"
                            v-on="dayListeners(dayEvents)"
                        >
                            {{ day.label }}
                        </div>
                    </template>
                </DatePicker>
            </div>

            <DatePickerPanelFooter
                v-if="clearable"
                :clear-label="resolvedClearLabel"
                :confirm-label="resolvedConfirmLabel"
                @clear="handleClear"
                @confirm="handleConfirm"
            />
        </div>
    </div>
</template>
