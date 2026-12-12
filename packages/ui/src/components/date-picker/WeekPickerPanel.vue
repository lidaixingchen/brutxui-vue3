<script setup lang="ts">
import { computed, defineAsyncComponent, h, useTemplateRef } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'

const DatePicker = defineAsyncComponent(async () => {
    try {
        const mod = await import('v-calendar')
        await import('v-calendar/style.css')
        return mod.DatePicker
    } catch {
        console.warn('[BrutxUI] Calendar component requires v-calendar. Install it: pnpm add v-calendar')
        // 可见错误占位：避免静默渲染空白日历区域
        return {
            name: 'CalendarUnavailable',
            render: () =>
                h('div', { class: 'p-4 text-sm font-bold text-brutal-destructive' },
                    '[BrutxUI] v-calendar is not installed: pnpm add v-calendar'),
        }
    }
})
import { cn } from '@/lib/utils'
import { brutalPress } from '@/lib/brutal-interaction-variants'
import { useLocale } from '@/composables/useLocale'
import { zhCN } from '@/locales/zh-CN'
import { getWeekStartDate } from '@/lib/date'
import { handleCalendarHeaderKeydown, hideDepartingCalendarPages, useCalendarHeaderLabels } from '@/lib/calendar-header'
import { datePickerPanelVariants, datePickerShortcutListVariants, datePickerShortcutVariants } from './date-picker-variants'
import { type DatePickerShortcut } from './types'
import { isDateWithinBounds, resolveShortcutValue } from './date-picker-utils'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'
import { useCalendarDayEvents } from './calendar-day-events'
import './panel-styles.css'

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
const resolvedShortcutsLabel = computed(() => t('datePicker.shortcuts'))

const hasShortcuts = computed(() => props.shortcuts.length > 0)

const panelClasses = computed(() => cn(datePickerPanelVariants()))
const shortcutListClasses = computed(() => cn(datePickerShortcutListVariants()))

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

function handleShortcutSelect(shortcut: DatePickerShortcut) {
    const value = resolveShortcutValue(shortcut)
    if (!isDateWithinBounds(value, props.minDate, props.maxDate)) return
    const weekStart = getWeekStartDate(value, props.weekStartsOn)
    emit('update:modelValue', weekStart)
}

function isShortcutActive(shortcut: DatePickerShortcut): boolean {
    if (!props.modelValue) return false
    const value = resolveShortcutValue(shortcut)
    const shortcutWeekStart = getWeekStartDate(value, props.weekStartsOn)
    const modelWeekStart = getWeekStartDate(props.modelValue, props.weekStartsOn)
    return modelWeekStart.toDateString() === shortcutWeekStart.toDateString()
}

function handleConfirm() {
    emit('confirm', props.modelValue)
}

function handleClear() {
    emit('clear')
    emit('update:modelValue', null)
}

const dayBaseClasses = computed(() =>
    cn(
        // 日格子期望 hover 平滑：breadcrumb 模型显式过渡属性列表，过渡由本行显式声明
        'flex h-6 w-6 sm:h-8 sm:w-8 items-center justify-center text-[10px] sm:text-xs font-semibold transition-[transform,box-shadow,background-color,color] duration-100 hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-bold hover:shadow-brutal-sm cursor-pointer border-3 border-brutal/10',
        brutalPress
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

function getShortcutClasses(shortcut: DatePickerShortcut): string {
    return cn(datePickerShortcutVariants({ active: isShortcutActive(shortcut) }))
}
</script>

<template>
    <div :class="panelClasses" role="dialog" :aria-label="$attrs.role === 'presentation' ? undefined : resolvedAriaLabel">
        <div
            v-if="hasShortcuts"
            role="listbox"
            :aria-label="resolvedShortcutsLabel"
            :class="shortcutListClasses"
        >
            <button
                v-for="(shortcut, index) in shortcuts"
                :key="`week-shortcut-${index}`"
                type="button"
                role="option"
                :aria-selected="isShortcutActive(shortcut)"
                :class="getShortcutClasses(shortcut)"
                @click="handleShortcutSelect(shortcut)"
            >
                {{ shortcut.label }}
            </button>
        </div>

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
                            v-bind="dayProps"
                            :class="getDayClasses(day, dayProps.class)"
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

.brutx-calendar .vc-container .vc-arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border: 3px solid var(--brutal-border-color, #000000);
    border-radius: var(--brutal-radius, 0px);
    background-color: var(--brutal-bg, #ffffff);
    box-shadow: var(--brutal-shadow-offset-x, 4px) var(--brutal-shadow-offset-y, 4px) 0 var(--brutal-shadow-color, #000000);
    transition: all 0.15s ease;
    color: var(--brutal-fg, #000000);
}

.brutx-calendar .vc-container .vc-arrow:hover {
    box-shadow: calc(var(--brutal-shadow-offset-x, 4px) + 2px) calc(var(--brutal-shadow-offset-y, 4px) + 2px) 0 var(--brutal-shadow-color, #000000);
    transform: translate(-1px, -1px);
}

.brutx-calendar .vc-container .vc-arrow:active {
    transform: translate(var(--brutal-shadow-offset-x, 4px), var(--brutal-shadow-offset-y, 4px));
    box-shadow: none !important;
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
