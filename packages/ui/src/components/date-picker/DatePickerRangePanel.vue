<script setup lang="ts">
import { computed, defineAsyncComponent, h, ref, useTemplateRef, watch } from 'vue'
import type { createDatePicker } from 'v-calendar'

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
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { brutalPress } from '@/lib/brutal-interaction-variants'
import { useLocale } from '@/composables/useLocale'
import { datePickerPanelVariants, datePickerShortcutListVariants, datePickerShortcutVariants } from './date-picker-variants'
import { type DatePickerRangeShortcut, type DateRange } from './types'
import { isDateWithinBounds, resolveRangeShortcutValue } from './date-picker-utils'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'
import { useCalendarDayEvents } from './calendar-day-events'
import { type CalendarRange, useCalendarRangePreview } from './calendar-range-preview'
import './panel-styles.css'

interface DatePickerRangePanelProps {
    modelValue?: DateRange | null
    minDate?: Date
    maxDate?: Date
    shortcuts?: DatePickerRangeShortcut[]
    clearable?: boolean
    ariaLabel?: string
}

const props = withDefaults(defineProps<DatePickerRangePanelProps>(), {
    modelValue: null,
    minDate: undefined,
    maxDate: undefined,
    shortcuts: () => [],
    clearable: true,
    ariaLabel: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: DateRange | null]
    confirm: [value: DateRange | null]
    clear: []
}>()

const { t } = useLocale()
const { dayListeners, fromDayEvent } = useCalendarDayEvents()
const onCalendarUpdate = fromDayEvent(handleUpdate)
const onCalendarDrag = fromDayEvent(handleDrag)

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.rangeLabel'))
const resolvedClearLabel = computed(() => t('datePicker.clear'))
const resolvedConfirmLabel = computed(() => t('datePicker.confirm'))
const resolvedShortcutsLabel = computed(() => t('datePicker.shortcuts'))

const hasShortcuts = computed(() => props.shortcuts.length > 0)

const panelClasses = computed(() => cn(datePickerPanelVariants()))
const shortcutListClasses = computed(() => cn(datePickerShortcutListVariants()))

const vCalendarModelValue = computed<CalendarRange | null>(() => {
    if (!props.modelValue || props.modelValue.length !== 2) return null
    return { start: props.modelValue[0], end: props.modelValue[1] }
})

type CalendarContext = ReturnType<typeof createDatePicker>
type CalendarPicker = Pick<CalendarContext, 'updateValue'> & {
    isDragging: boolean
    dateParts: CalendarContext['dateParts']['value']
}

const calendar = useTemplateRef<CalendarPicker>('calendar')
const { modelValue: calendarModelValue, hasPreview, finishPreview, cancelPreview, recordPreview } =
    useCalendarRangePreview(() => vCalendarModelValue.value, (value) => {
        if (calendar.value?.isDragging) {
            void calendar.value.updateValue(value, { dragging: false })
        }
    })

watch(() => calendar.value?.isDragging, (isDragging) => {
    if (isDragging === false) finishPreview()
})

function completeCalendarRange(dayDisabled: boolean) {
    if (dayDisabled || !hasPreview() || !calendar.value || calendar.value.isDragging) return
    const [start, end] = calendar.value.dateParts
    // v-calendar 仅在内部选区变化时通知，结束拖动时也可能选回原区间。
    if (start && end) onCalendarUpdate({ start: start.date, end: end.date })
}

function emitRange(value: CalendarRange | null) {
    if (value && 'start' in value && 'end' in value) {
        emit('update:modelValue', [value.start, value.end])
    } else {
        emit('update:modelValue', null)
    }
}

function handleUpdate(value: CalendarRange | null) {
    finishPreview()
    emitRange(value)
}

function handleDrag(value: CalendarRange) {
    recordPreview(value)
    emitRange(value)
}

// 解析结果按快捷键缓存：函数型快捷项每次调用会基于当前时间生成新 Date，
// 面板跨天保持打开时午夜前后会解析出不同日期导致 active 样式闪烁；
// handleShortcutSelect 选中后同步刷新对应条目，保证高亮与提交值一致
const shortcutResolvedValues = ref(new Map<DatePickerRangeShortcut, DateRange>())

function isRangeEqual(a: DateRange, b: DateRange | null | undefined): boolean {
    if (!b || b.length !== 2) return false
    return a[0].getTime() === b[0].getTime() && a[1].getTime() === b[1].getTime()
}

function buildShortcutMap(shortcuts: DatePickerRangeShortcut[]): Map<DatePickerRangeShortcut, DateRange> {
    const map = new Map<DatePickerRangeShortcut, DateRange>()
    for (const shortcut of shortcuts) {
        // 已提交的条目（缓存值 == 当前 modelValue）保留现有实例：
        // 避免 deep 重建时对函数型快捷项全量重新解析，覆盖掉 handleShortcutSelect 写入的、
        // 与 emit 值同一实例的缓存条目（父组件收到 update:modelValue 后改 shortcuts 的场景）
        const existing = shortcutResolvedValues.value.get(shortcut)
        if (existing && isRangeEqual(existing, props.modelValue)) {
            map.set(shortcut, existing)
        } else {
            map.set(shortcut, resolveRangeShortcutValue(shortcut))
        }
    }
    return map
}

// deep 监听：父组件原地修改 shortcuts 数组（push/splice）时缓存也能刷新
watch(
    () => props.shortcuts,
    () => {
        shortcutResolvedValues.value = buildShortcutMap(props.shortcuts)
    },
    { deep: true, immediate: true },
)

function refreshShortcutValue(shortcut: DatePickerRangeShortcut, value: DateRange): void {
    const next = new Map(shortcutResolvedValues.value)
    next.set(shortcut, value)
    shortcutResolvedValues.value = next
}

function handleShortcutSelect(shortcut: DatePickerRangeShortcut) {
    // 只解析一次：缓存值（决定 active 高亮）与 emit 的提交值必须是同一实例，
    // 避免函数型快捷项两次解析跨午夜产生不同日期
    const value = resolveRangeShortcutValue(shortcut)
    if (!value.every(date => isDateWithinBounds(date, props.minDate, props.maxDate))) return
    cancelPreview()
    refreshShortcutValue(shortcut, value)
    emit('update:modelValue', value)
}

function isShortcutActive(shortcut: DatePickerRangeShortcut): boolean {
    if (!props.modelValue || props.modelValue.length !== 2 || !props.modelValue[0] || !props.modelValue[1]) return false
    const value = shortcutResolvedValues.value.get(shortcut)
    if (!value) return false
    return (
        props.modelValue[0].toDateString() === value[0].toDateString() &&
        props.modelValue[1].toDateString() === value[1].toDateString()
    )
}

function handleConfirm() {
    emit('confirm', props.modelValue)
}

function handleClear() {
    cancelPreview()
    emit('clear')
    emit('update:modelValue', null)
}

const selectAttribute = computed(() => ({
    highlight: {
        class: 'brutal-selected',
        contentClass: 'brutal-selected-content',
    },
}))

const dragAttribute = computed(() => ({
    highlight: {
        class: 'brutal-range',
        contentClass: 'brutal-range-content',
    },
}))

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

function getShortcutClasses(shortcut: DatePickerRangeShortcut): string {
    return cn(datePickerShortcutVariants({ active: isShortcutActive(shortcut) }))
}
</script>

<template>
    <div :class="panelClasses" role="dialog" :aria-label="resolvedAriaLabel">
        <div
            v-if="hasShortcuts"
            role="listbox"
            :aria-label="resolvedShortcutsLabel"
            :class="shortcutListClasses"
        >
            <button
                v-for="(shortcut, index) in shortcuts"
                :key="`range-shortcut-${index}`"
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
            <div :class="rootClasses">
                <DatePicker
                    ref="calendar"
                    :model-value="calendarModelValue"
                    mode="date"
                    is-range
                    :min-date="minDate"
                    :max-date="maxDate"
                    :select-attribute="selectAttribute"
                    :drag-attribute="dragAttribute"
                    trim-weeks
                    :first-day-of-week="2"
                    :popover="false"
                    @update:model-value="onCalendarUpdate"
                    @drag="onCalendarDrag"
                >
                    <template #header-prev-button>
                        <ChevronLeft class="w-4 h-4" />
                    </template>
                    <template #header-title="{ title }">
                        <span class="font-black text-xs sm:text-sm tracking-tight uppercase text-brutal-fg">
                            {{ title }}
                        </span>
                    </template>
                    <template #header-next-button>
                        <ChevronRight class="w-4 h-4" />
                    </template>
                    <template #day-content="{ day, dayProps, dayEvents }">
                        <div
                            v-bind="dayProps"
                            :class="getDayClasses(day, dayProps.class)"
                            v-on="dayListeners(dayEvents, () => completeCalendarRange(day.isDisabled))"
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
.brutx-calendar .brutal-range {
    background-color: var(--brutal-accent, #FFE66D);
    border-radius: var(--brutal-radius, 0px);
}

.brutx-calendar .brutal-range-content {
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
