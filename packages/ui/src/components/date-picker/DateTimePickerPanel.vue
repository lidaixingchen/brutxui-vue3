<script setup lang="ts">
import { computed, provide } from 'vue'
import { cn } from '@/lib/utils'
import { brutalSurfacePress } from '@/lib/brutal-interaction-variants'
import { useLocale } from '@/composables/useLocale'
import { dateTimePickerPanelVariants, datePickerFooterVariants } from './date-picker-variants'
import { type DatePickerShortcut } from './types'
import DatePickerShortcuts from './DatePickerShortcuts.vue'
import { isDateWithinBounds, timeOptionAvailabilityKey, withLocalTime } from './date-picker-utils'
import TimePicker from './TimePicker.vue'
import Button from '../button/Button.vue'
import { useCalendarDayEvents } from './calendar-day-events'
import { CalendarComponent } from './calendar-component'
import './panel-styles.css'

interface DateTimePickerPanelProps {
    modelValue?: Date | null
    minDate?: Date
    maxDate?: Date
    shortcuts?: DatePickerShortcut[]
    clearable?: boolean
    showSeconds?: boolean
    timeStep?: { hour?: number; minute?: number; second?: number }
    ariaLabel?: string
}

const props = withDefaults(defineProps<DateTimePickerPanelProps>(), {
    modelValue: null,
    minDate: undefined,
    maxDate: undefined,
    shortcuts: () => [],
    clearable: true,
    showSeconds: false,
    timeStep: () => ({ hour: 1, minute: 1, second: 1 }),
    ariaLabel: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: Date | null]
    confirm: [value: Date | null]
    clear: []
}>()

const { t } = useLocale()
const { dayListeners, fromDayEvent } = useCalendarDayEvents()
const onCalendarUpdate = fromDayEvent(handleCalendarUpdate)

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.dateTimePlaceholder'))
const resolvedClearLabel = computed(() => t('datePicker.clear'))
const resolvedConfirmLabel = computed(() => t('datePicker.confirm'))

const panelClasses = computed(() => cn(dateTimePickerPanelVariants()))

// 合并后的结果收敛到 [minDate, maxDate]：日历禁用日期但时间部分可能绕过边界。
// 天粒度边界（maxDate 时分秒为 00:00）时按"日"钳制：仅日期跨界才收敛到边界日，
// 保留用户选中的时分秒，避免边界日的时间选择被静默丢弃。
// minDate 无需特判：同日且边界为午夜时，当天任意时刻天然满足 >= minDate
function clampToBounds(date: Date): Date {
    if (props.minDate && date < props.minDate) {
        return new Date(props.minDate)
    }
    if (props.maxDate && date > props.maxDate) {
        if (isMidnightBoundary(props.maxDate) && isSameCalendarDay(date, props.maxDate)) {
            return new Date(date.getTime())
        }
        return new Date(props.maxDate)
    }
    return date
}

function isMidnightBoundary(boundary: Date): boolean {
    return boundary.getHours() === 0 && boundary.getMinutes() === 0 && boundary.getSeconds() === 0
}

function isSameCalendarDay(a: Date, b: Date): boolean {
    return (
        a.getFullYear() === b.getFullYear()
        && a.getMonth() === b.getMonth()
        && a.getDate() === b.getDate()
    )
}

const isSelectedDayWithinBounds = computed(() => {
    const { modelValue, minDate, maxDate } = props
    return !!modelValue && Number.isFinite(modelValue.getTime()) && isDateWithinBounds(modelValue, minDate, maxDate)
})

provide(timeOptionAvailabilityKey, (candidate, part) => {
    if (!isSelectedDayWithinBounds.value) return true
    const bounded = clampToBounds(candidate)
    // 下级时间仍可收敛到边界，但不能跨出用户当前选择的时间分段。
    if (!isSameCalendarDay(candidate, bounded) || candidate.getHours() !== bounded.getHours()) return false
    if (part === 'hour') return true
    if (candidate.getMinutes() !== bounded.getMinutes()) return false
    return part === 'minute' || candidate.getSeconds() === bounded.getSeconds()
})

function handleCalendarUpdate(value: Date | null) {
    if (value instanceof Date) {
        if (props.modelValue) {
            const merged = withLocalTime(
                value,
                props.modelValue.getHours(),
                props.modelValue.getMinutes(),
                props.modelValue.getSeconds(),
                props.modelValue.getTimezoneOffset(),
            )
            emit('update:modelValue', clampToBounds(merged))
        } else {
            emit('update:modelValue', clampToBounds(value))
        }
    } else if (value === null) {
        emit('update:modelValue', null)
    }
}

function handleTimeUpdate(value: Date | null) {
    emit('update:modelValue', value === null ? null : clampToBounds(value))
}

function handleConfirm() {
    emit('confirm', props.modelValue)
}

function handleClear() {
    emit('clear')
    emit('update:modelValue', null)
}

const selectAttribute = computed(() => ({
    highlight: {
        class: 'brutal-selected',
        contentClass: 'brutal-selected-content',
    },
}))

const dayBaseClasses = computed(() =>
    cn(
        // 日格子期望 hover 平滑：breadcrumb 模型显式过渡属性列表，过渡由本行显式声明
        'flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center text-[10px] sm:text-xs font-semibold transition-[transform,box-shadow,background-color,color] duration-100 hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-bold hover:shadow-brutal-sm cursor-pointer border-3 border-brutal/10',
        brutalSurfacePress
    )
)
const dayOutsideClasses = computed(() => 'text-brutal-muted-foreground opacity-40')
const dayDisabledClasses = computed(() => 'opacity-40 cursor-not-allowed pointer-events-none')

function getDayClasses(day: { isToday?: boolean; isDisabled?: boolean; inMonth?: boolean }, dayPropsClass?: string) {
    const isOutside = !day.inMonth
    return cn(
        dayBaseClasses.value,
        dayPropsClass,
        day.isToday ? 'bg-brutal-secondary text-brutal-secondary-foreground font-black border-3 border-brutal' : '',
        isOutside ? dayOutsideClasses.value : '',
        day.isDisabled ? dayDisabledClasses.value : '',
    )
}

const rootClasses = computed(() => cn('brutx-calendar', 'p-2 sm:p-3', 'bg-brutal-bg text-brutal-fg'))
const footerClasses = cn(datePickerFooterVariants(), 'shrink-0')
</script>

<template>
    <div :class="panelClasses" role="dialog" :aria-label="$attrs.role === 'presentation' ? undefined : resolvedAriaLabel">
        <DatePickerShortcuts
            v-if="shortcuts.length"
            :shortcuts="shortcuts"
            :model-value="modelValue"
            :min-date="minDate"
            :max-date="maxDate"
            @select="handleCalendarUpdate"
        />

        <div class="flex min-h-0 flex-1 flex-col">
            <div :class="rootClasses" class="min-h-28 flex-1 overflow-y-auto">
                <CalendarComponent
                    :model-value="modelValue"
                    mode="date"
                    :min-date="minDate"
                    :max-date="maxDate"
                    :select-attribute="selectAttribute"
                    trim-weeks
                    :first-day-of-week="2"
                    :popover="false"
                    @update:model-value="onCalendarUpdate"
                >
                    <template #day-content="{ day, dayProps, dayEvents }">
                        <div
                            v-bind="dayProps"
                            :class="getDayClasses(day, dayProps.class)"
                            v-on="dayListeners(dayEvents)"
                        >
                            {{ day.label }}
                        </div>
                    </template>
                </CalendarComponent>
            </div>

            <TimePicker
                :model-value="modelValue"
                :show-seconds="showSeconds"
                :time-step="timeStep"
                :embedded="true"
                class="shrink-0"
                :aria-label="t('datePicker.timePlaceholder')"
                @update:model-value="handleTimeUpdate"
            />

            <div :class="footerClasses">
                <Button v-if="clearable" variant="default" size="sm" type="button" @click="handleClear">
                    {{ resolvedClearLabel }}
                </Button>
                <Button variant="primary" size="sm" type="button" @click="handleConfirm">
                    {{ resolvedConfirmLabel }}
                </Button>
            </div>
        </div>
    </div>
</template>

<style>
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
.brutx-calendar .vc-highlight-bg-solid {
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
