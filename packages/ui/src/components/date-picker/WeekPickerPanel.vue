<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { defineAsyncCalendar } from './calendar-component'
import { cn } from '@/lib/utils'
import { calendarDayProps } from '@/lib/calendar-day-variants'
import { useLocale } from '@/composables/useLocale'
import { zhCN } from '@/locales/zh-CN'
import { getWeekStartDate } from '@/lib/date'
import { handleCalendarHeaderKeydown, hideDepartingCalendarPages, useCalendarHeaderLabels } from '@/lib/calendar-header'
import { datePickerPanelVariants } from './date-picker-variants'
import { type DatePickerShortcut } from './types'
import DatePickerShortcuts from './DatePickerShortcuts.vue'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'
import { useCalendarDayEvents } from './calendar-day-events'
import './panel-styles.css'

const DatePicker = defineAsyncCalendar(async () => {
    const [calendar] = await Promise.all([import('v-calendar'), import('v-calendar/style.css')])
    return calendar.DatePicker
})

interface WeekPickerPanelProps {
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

const panelClasses = computed(() => cn(datePickerPanelVariants()))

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

const rootClasses = computed(() => cn('brutx-calendar', 'p-2 sm:p-3', 'bg-brutal-bg text-brutal-fg'))
</script>

<template>
    <div :class="panelClasses" role="dialog" :aria-label="$attrs.role === 'presentation' ? undefined : resolvedAriaLabel">
        <DatePickerShortcuts
            v-if="shortcuts.length"
            :shortcuts="shortcuts"
            :model-value="modelValue"
            :week-starts-on="weekStartsOn"
            :min-date="minDate"
            :max-date="maxDate"
            @select="handleUpdate"
        />

        <div class="flex flex-col">
            <div ref="calendarRoot" :class="rootClasses">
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
                    <template #header-title="{ title }">
                        <span class="font-black text-xs sm:text-sm tracking-tight uppercase text-brutal-fg">
                            {{ title }}
                        </span>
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

<style>
.brutx-calendar .brutal-week-range {
    background-color: var(--brutal-accent, #FFE66D);
    border-radius: var(--brutal-radius, 0px);
}

.brutx-calendar .brutal-week-range-content {
    color: var(--brutal-accent-foreground, #000000);
}

.brutx-calendar .vc-container {
    --vc-color: var(--brutal-fg, #000000);
    --vc-bg: var(--brutal-bg, #ffffff);
    --vc-border: var(--brutal-border-color, #000000);
    --vc-rounded-lg: var(--brutal-radius, 0px);
    --vc-rounded-full: var(--brutal-radius, 0px);
    --vc-highlight-solid-bg: var(--brutal-primary, #FF6B6B);
    --vc-highlight-light-bg: var(--brutal-accent, #FFE66D);
    --vc-highlight-outline-bg: var(--brutal-bg, #ffffff);
    --vc-highlight-outline-border: var(--brutal-border-color, #000000);
    --vc-highlight-solid-content-color: var(--brutal-primary-foreground, #000000);
    --vc-highlight-light-content-color: var(--brutal-accent-foreground, #000000);
    --vc-highlight-outline-content-color: var(--brutal-fg, #000000);
    background: transparent;
    color: var(--brutal-fg, #000000);
    border: none;
}

.brutx-calendar .vc-day-layer.vc-day-box-center-center {
    display: flex;
    align-items: center;
    justify-content: center;
}

.brutx-calendar .vc-highlights .vc-highlight,
.brutx-calendar .vc-highlight-bg-solid,
.brutx-calendar .vc-highlight-bg-light {
    border-radius: var(--brutal-radius, 0px) !important;
}

.brutx-calendar .vc-container .vc-title {
    font-weight: 900;
    font-size: 0.75rem;
    letter-spacing: -0.025em;
    text-transform: uppercase;
    color: var(--brutal-fg, #000000);
    background: none;
    border: none;
    padding: 0;
}

.brutx-calendar .vc-container .vc-title:hover {
    color: var(--brutal-primary, #FF6B6B);
}

.brutx-calendar .vc-container .vc-weekday {
    font-weight: 900;
    font-size: 0.625rem;
    text-transform: uppercase;
    color: var(--brutal-fg, #000000);
    padding: 0.25rem 0;
    border-bottom: 3px solid var(--brutal-border-color, #000000);
}

.brutx-calendar .vc-container .vc-weeks {
    min-width: 0;
}

.brutx-calendar .vc-container .vc-day {
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
}
</style>
