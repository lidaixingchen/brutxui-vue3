<script setup lang="ts">
import { computed, watch, defineAsyncComponent, useTemplateRef } from 'vue'
import { type ClassValue } from 'clsx'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'
import TooltipContent from '../tooltip/TooltipContent.vue'
import TooltipProvider from '../tooltip/TooltipProvider.vue'
import { useLocale } from '@/composables/useLocale'
import { zhCN } from '@/locales/zh-CN'

const DatePicker = defineAsyncComponent(async () => {
    try {
        const mod = await import('v-calendar')
        await import('v-calendar/style.css')
        return mod.DatePicker
    } catch {
        console.warn('[BrutxUI] Calendar component requires v-calendar. Install it: pnpm add v-calendar')
        return { render: () => null }
    }
})
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { parseFormattedDate } from '@/lib/date'
import { brutalPress } from '@/lib/brutal-interaction-variants'
import { handleCalendarHeaderKeydown, hideDepartingCalendarPages, useCalendarHeaderLabels } from '@/lib/calendar-header'

export interface CalendarEvent {
    date: Date | string
    title: string
    [key: string]: unknown
}

interface CalendarProps {
    modelValue?: Date | Date[] | null
    isRange?: boolean
    disabled?: boolean
    class?: string
    events?: CalendarEvent[]
    eventRenderer?: (event: CalendarEvent) => unknown
    mode?: 'default' | 'card'
    /** v-calendar 使用的语言代码；未指定时读取 useLocale() 的语言包代码。 */
    locale?: string
    /** 复古挂历头装饰：双金属打孔环 + 红色粗横条（纯装饰层） */
    retroHeader?: boolean
}

interface DateRangeValue {
    start: Date
    end: Date
}

const props = withDefaults(defineProps<CalendarProps>(), {
    modelValue: undefined,
    isRange: false,
    disabled: false,
    class: undefined,
    events: () => [],
    eventRenderer: undefined,
    retroHeader: false,
    mode: 'default',
    locale: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: Date | Date[] | null]
}>()

const { locale: globalLocale } = useLocale()
const datePickerLocale = computed(() => props.locale ?? globalLocale.value.code ?? zhCN.code)
const headerLabels = useCalendarHeaderLabels(() => props.locale)
const root = useTemplateRef<HTMLFieldSetElement>('root')

function handleTransitionStart() {
    hideDepartingCalendarPages(root.value?.querySelector<HTMLElement>(':scope > .brutx-calendar'))
}

function guardDisabledActivation(event: Event) {
    if (!props.disabled) return
    event.preventDefault()
    event.stopPropagation()
}

function handleKeydown(event: KeyboardEvent) {
    if (!props.disabled) {
        handleCalendarHeaderKeydown(event)
    } else if (event.target instanceof HTMLButtonElement && event.key !== 'Tab') {
        guardDisabledActivation(event)
    }
}

const rootClasses = computed(() =>
    cn(
        'brutx-calendar',
        props.mode === 'card'
            ? 'mode-card w-full [--brutx-calendar-card-min-day-width:--spacing(20)]'
            : 'w-fit max-w-full overflow-x-auto',
        'p-2 sm:p-3',
        'bg-brutal-bg text-brutal-fg',
        'border-3 border-brutal',
        'shadow-brutal',
        props.disabled && 'opacity-50',
        props.class
    )
)

const vCalendarModelValue = computed<Date | DateRangeValue | null>(() => {
    if (props.isRange) {
        if (Array.isArray(props.modelValue)) {
            if (props.modelValue.length === 2) {
                return { start: props.modelValue[0], end: props.modelValue[1] }
            }
            // 边界输入：单元素数组按 [start, start] 归一化，避免首次渲染无选中态且交互后 emit null 反向清空父级
            if (props.modelValue.length === 1 && props.modelValue[0] instanceof Date) {
                const date = props.modelValue[0]
                return { start: date, end: date }
            }
        }
        return null
    }
    if (props.modelValue instanceof Date) return props.modelValue
    return null
})

function handleUpdate(value: Date | DateRangeValue | null) {
    if (props.disabled) return
    if (props.isRange) {
        if (value && typeof value === 'object' && 'start' in value && 'end' in value) {
            emit('update:modelValue', [value.start, value.end])
        } else {
            emit('update:modelValue', null)
        }
    } else {
        if (value instanceof Date || value === null) {
            emit('update:modelValue', value)
        } else {
            emit('update:modelValue', null)
        }
    }
}

function handleDrag(value: DateRangeValue) {
    // 非 range 模式拖拽事件（如误触 drag-attribute 命中）不得破坏 update:modelValue 的单日期契约
    if (props.disabled || !props.isRange) return
    if (value && typeof value === 'object' && 'start' in value && 'end' in value) {
        const [start, end] = [value.start, value.end].sort((a, b) => a.getTime() - b.getTime())
        emit('update:modelValue', [start, end])
    }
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

const dayBaseClasses = computed(() => {
    const isCard = props.mode === 'card'
    return cn(
        // 日格子期望 hover 平滑（背景/文字/位移/阴影），用 breadcrumb 模型的显式过渡属性列表；
        // 过渡统一由本行显式声明，brutalPress 不含 transition
        'flex font-semibold transition-[transform,box-shadow,background-color,color] duration-100 hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-bold hover:shadow-brutal-sm cursor-pointer border-3 border-brutal/10 relative',
        isCard
            ? 'h-auto min-h-16 flex-col items-stretch justify-start p-1 text-[10px] sm:text-xs'
            : 'h-6 w-6 sm:h-8 sm:w-8 items-center justify-center text-[10px] sm:text-xs',
        brutalPress
    )
})
const dayOutsideClasses = computed(() => 'text-brutal-muted-foreground opacity-40')
const dayDisabledClasses = computed(() => 'opacity-40 cursor-not-allowed pointer-events-none')

const DAY_CLASSES_CACHE_LIMIT = 128
const dayClassesCache = new Map<string, string>()

watch([dayBaseClasses, dayOutsideClasses, dayDisabledClasses], () => {
    dayClassesCache.clear()
})

function getDayClasses(day: { isToday?: boolean; isDisabled?: boolean; inMonth?: boolean }, dayPropsClass?: ClassValue) {
    // JSON.stringify 稳定序列化：dayPropsClass 可能为数组/对象，模板字符串拼接会碰撞成 [object Object]
    const key = `${day.isToday}-${day.isDisabled}-${day.inMonth}-${JSON.stringify(dayPropsClass ?? '')}`
    const cached = dayClassesCache.get(key)
    if (cached !== undefined) return cached

    if (dayClassesCache.size >= DAY_CLASSES_CACHE_LIMIT) {
        dayClassesCache.clear()
    }

    const isOutside = !day.inMonth
    const result = cn(
        dayBaseClasses.value,
        dayPropsClass,
        day.isToday ? 'bg-brutal-secondary text-brutal-secondary-foreground font-black border-3 border-brutal' : '',
        isOutside ? dayOutsideClasses.value : '',
        day.isDisabled ? dayDisabledClasses.value : '',
    )

    dayClassesCache.set(key, result)
    return result
}

function parseEventDate(date: Date | string): Date | null {
    if (typeof date === 'string') {
        const parsed = date.includes('T')
            ? new Date(date)
            : (parseFormattedDate(date, 'YYYY-MM-DD') ?? new Date(date))
        return parsed instanceof Date && !isNaN(parsed.getTime()) ? parsed : null
    }
    return date instanceof Date && !isNaN(date.getTime()) ? date : null
}

function toDayKey(date: Date): string {
    return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

// 预按日期分组，避免每个日格多次全量 filter（O(日格数 × 事件数)）
const eventsByDay = computed(() => {
    const map = new Map<string, CalendarEvent[]>()
    // withDefaults 默认值仅在值为 undefined 时生效，父组件显式传 null 时需兜底，避免 for...of 抛 TypeError
    const events = props.events ?? []
    for (const event of events) {
        const date = parseEventDate(event.date)
        if (!date) continue
        const key = toDayKey(date)
        const list = map.get(key)
        if (list) list.push(event)
        else map.set(key, [event])
    }
    return map
})

function getDayEvents(day: { date?: Date; startDate?: Date }) {
    const dayDate = day.date || day.startDate
    if (!dayDate) return []
    return eventsByDay.value.get(toDayKey(dayDate)) ?? []
}

function getDayContentProps<T extends object>(dayProps: T) {
    return props.disabled
        ? { ...dayProps, role: 'group', tabindex: undefined, 'aria-disabled': undefined }
        : dayProps
}
</script>

<template>
    <!-- card 模式契约要求 w-full 填满父容器，仅默认模式收缩为内容宽度 -->
    <fieldset
        ref="root"
        class="m-0 min-w-0 border-0 p-0"
        :class="props.mode === 'card' ? 'w-full' : 'w-fit max-w-full'"
        :disabled="disabled"
        @click.capture="guardDisabledActivation"
        @keydown.capture="handleKeydown"
    >
        <!-- 复古挂历头：双金属打孔环 + 红色粗横条（纯装饰层） -->
        <div v-if="retroHeader" aria-hidden="true" class="relative flex justify-center gap-16 pb-1">
            <span
                v-for="ring in 2"
                :key="ring"
                class="block size-3 rounded-full border-3 border-brutal bg-brutal-bg shadow-brutal-sm"
            />
            <span class="absolute inset-x-0 bottom-0 h-2.5 border-3 border-brutal bg-brutal-destructive" />
        </div>
        <DatePicker
            :model-value="vCalendarModelValue"
            mode="date"
            :is-range="isRange"
            :locale="datePickerLocale"
            :class="rootClasses"
            :select-attribute="selectAttribute"
            :drag-attribute="dragAttribute"
            trim-weeks
            :first-day-of-week="2"
            :popover="false"
            @update:model-value="handleUpdate"
            @drag="handleDrag"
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
            <!-- Default mode with events: render with Tooltip and a Dot -->
            <template v-if="!disabled && mode === 'default' && getDayEvents(day).length > 0">
                <TooltipProvider :delay-duration="100">
                    <Tooltip>
                        <TooltipTrigger as-child>
                            <div
                                v-bind="dayProps"
                                :class="getDayClasses(day, dayProps.class)"
                                v-on="dayEvents"
                            >
                                <span>{{ day.label }}</span>
                                <span
                                    class="absolute top-0.5 right-0.5 block h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full bg-brutal-primary border border-brutal"
                                    data-testid="calendar-event-dot"
                                />
                            </div>
                        </TooltipTrigger>
                        <TooltipContent>
                            <div class="flex flex-col gap-1 text-xs">
                                <div
                                    v-for="(event, index) in getDayEvents(day)"
                                    :key="`${event.title}-${index}`"
                                    class="font-bold"
                                    data-testid="calendar-tooltip-event-title"
                                >
                                    {{ event.title }}
                                </div>
                            </div>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            </template>
            <!-- Default mode without events OR Card mode -->
            <template v-else>
                <div
                    v-bind="getDayContentProps(dayProps)"
                    :class="getDayClasses(day, dayProps.class)"
                    v-on="disabled ? {} : dayEvents"
                >
                    <template v-if="mode === 'card'">
                        <div class="flex items-center justify-between w-full mb-1">
                            <span
                                :aria-hidden="disabled || undefined"
                                :class="day.isToday ? 'underline decoration-2 font-black' : ''"
                            >
                                {{ day.label }}
                            </span>
                        </div>
                        <div class="flex flex-col gap-1 w-full items-stretch" data-testid="calendar-event-list">
                            <template v-for="(event, index) in getDayEvents(day)" :key="`${event.title}-${index}`">
                                <KeepAlive v-if="eventRenderer">
                                    <component :is="eventRenderer(event)" v-if="!disabled" />
                                </KeepAlive>
                                <div
                                    v-if="!eventRenderer || disabled"
                                    class="text-xs leading-snug px-1.5 py-0.5 bg-brutal-bg text-brutal-fg border border-brutal shadow-brutal-sm rounded-brutal font-mono wrap-anywhere text-left"
                                    :title="event.title"
                                    data-testid="calendar-card-event-badge"
                                >
                                    {{ event.title }}
                                </div>
                            </template>
                        </div>
                    </template>
                    <template v-else>
                        <span :aria-hidden="disabled || undefined">{{ day.label }}</span>
                        <template v-if="getDayEvents(day).length">
                            <span
                                aria-hidden="true"
                                class="absolute top-0.5 right-0.5 block h-1 w-1 sm:h-1.5 sm:w-1.5 rounded-full bg-brutal-primary border border-brutal"
                                data-testid="calendar-event-dot"
                            />
                            <span v-for="(event, index) in getDayEvents(day)" :key="index" class="sr-only">
                                {{ event.title }}
                            </span>
                        </template>
                    </template>
                </div>
            </template>
        </template>
    </DatePicker>
    </fieldset>
</template>

<style>
/* 提高特异性以替代 !important，允许下游覆盖 */
.brutx-calendar .brutal-selected {
    background-color: var(--brutal-primary, #FF6B6B);
    border: 3px solid var(--brutal-border-color, #000000);
    border-radius: var(--brutal-radius, 0px);
    box-shadow: var(--brutal-shadow-offset-x, 4px) var(--brutal-shadow-offset-y, 4px) 0 var(--brutal-shadow-color, #000000);
}

.brutx-calendar .brutal-selected-content {
    color: var(--brutal-primary-foreground, #000000);
    font-weight: 900;
}

.brutx-calendar .brutal-range {
    background-color: var(--brutal-accent, #FFE66D);
    border-radius: var(--brutal-radius, 0px);
}

.brutx-calendar .brutal-range-content {
    color: var(--brutal-accent-foreground, #000000);
}

.brutx-calendar {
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
}

.brutx-calendar.vc-container {
    background: var(--brutal-bg, #ffffff);
    color: var(--brutal-fg, #000000);
    border: var(--brutal-border-width, 3px) solid var(--brutal-border-color, #000000);
}

.brutx-calendar .vc-container {
    background: var(--brutal-bg, #ffffff);
    color: var(--brutal-fg, #000000);
    border: none;
}

.brutx-calendar .vc-pane-container,
.brutx-calendar .vc-pane-layout,
.brutx-calendar .vc-pane,
.brutx-calendar .vc-header,
.brutx-calendar .vc-arrows-container,
.brutx-calendar .vc-weeks,
.brutx-calendar .vc-week {
    background: transparent;
    color: var(--brutal-fg, #000000);
}

.brutx-calendar .vc-day-layer.vc-day-box-center-center {
    display: flex;
    align-items: center;
    justify-content: center;
}

.brutx-calendar .vc-highlights .vc-highlight,
.brutx-calendar .vc-highlight-bg-solid,
.brutx-calendar .vc-highlight-bg-light,
.brutx-calendar .vc-highlight-bg-outline {
    border-radius: var(--brutal-radius, 0px);
}

.brutx-calendar .vc-title {
    font-weight: 900;
    font-size: 0.75rem;
    letter-spacing: -0.025em;
    text-transform: uppercase;
    color: var(--brutal-fg, #000000);
    background: none;
    border: none;
    padding: 0;
}

.brutx-calendar .vc-title:hover {
    color: var(--brutal-primary, #FF6B6B);
}

fieldset:disabled > .brutx-calendar :is(.vc-title, .vc-day-content) {
    pointer-events: none;
}

.brutx-calendar .vc-weekday {
    font-weight: 900;
    font-size: 0.625rem;
    text-transform: uppercase;
    color: var(--brutal-fg, #000000);
    padding: 0.25rem 0;
    border-bottom: 3px solid var(--brutal-border-color, #000000);
}

.brutx-calendar .vc-pane,
.brutx-calendar .vc-weeks {
    min-width: 0;
}

.brutx-calendar .vc-day {
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: center;
}

/* Mode card custom overrides to make weeks stretch and days auto-resize */
.brutx-calendar.mode-card {
    width: 100%;
    max-width: 100%;
}

.brutx-calendar.mode-card .vc-weeks {
    width: 100%;
    overflow-x: auto;
}

.brutx-calendar.mode-card :is(.vc-weekdays, .vc-week) {
    grid-template-columns: repeat(7, minmax(var(--brutx-calendar-card-min-day-width), 1fr));
}

.brutx-calendar.mode-card .vc-day {
    height: auto;
    min-height: 4rem; /* 4rem = min-h-16 */
    align-items: stretch;
    justify-content: flex-start;
}

.brutx-calendar.mode-card .vc-day-content {
    width: 100%;
    height: auto;
}
</style>
