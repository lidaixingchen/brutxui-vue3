<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { PopoverRoot } from 'reka-ui'
import { useCalendar } from 'v-calendar'
import { formatYear } from '@/lib/date'
import { useCalendarHeaderLabels } from '@/lib/calendar-header'
import Button from '../button/Button.vue'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import PopoverContent from '../popover/PopoverContent.vue'
import CalendarGrid from './CalendarGrid.vue'
import { focusCalendarGrid, GRID_ENTRY } from './calendar-focus'

const props = withDefaults(defineProps<{
    locale?: string
    yearOffset?: number
    disabled?: boolean
}>(), {
    locale: undefined,
    yearOffset: 0,
    disabled: false,
})

const YEARS_PER_GROUP = 12
const MIDDLE_OF_MONTH = 15
const { pages, locale: calendarLocale, canMove, move, containerRef } = useCalendar()
const caption = useTemplateRef<HTMLSpanElement>('caption')
const pageIndex = ref(0)
const currentPage = computed(() => pages.value[pageIndex.value])

onMounted(() => {
    // 多栏标题插槽共享日历上下文，按所在格定位并保留翻页时的列位置。
    const pane = caption.value?.closest('.vc-pane')
    if (pane?.parentElement) pageIndex.value = Array.from(pane.parentElement.children).indexOf(pane)
})

const labels = useCalendarHeaderLabels(() => props.locale)
const open = ref(false)
const selectingYear = ref(false)
const nav = useTemplateRef<HTMLDivElement>('nav')
const currentYear = computed(() => currentPage.value ? currentPage.value.year - props.yearOffset : new Date().getFullYear())
const year = ref(currentYear.value)
const groupStart = ref(yearGroupStart(year.value))

const title = computed(() => {
    const page = currentPage.value
    if (!page) return ''
    if (!props.yearOffset) return page.title
    const date = new Date(page.monthComps.firstDayOfMonth)
    date.setFullYear(currentYear.value, page.month - 1, MIDDLE_OF_MONTH)
    return calendarLocale.value.formatDate(date, calendarLocale.value.masks.title)
})

const compactTitle = computed(() => {
    const page = currentPage.value
    if (!page) return undefined
    const { monthNames, monthNamesShort } = calendarLocale.value
    const index = page.month - 1
    const fullName = monthNames[index]
    const abbreviation = monthNamesShort[index]
    if (!fullName || !abbreviation || fullName === abbreviation) return undefined
    return title.value.replace(fullName, abbreviation)
})

function yearGroupStart(value: number) {
    return Math.floor(value / YEARS_PER_GROUP) * YEARS_PER_GROUP
}

function groupLabel(start: number) {
    return `${formatYear(start)} – ${formatYear(start + YEARS_PER_GROUP - 1)}`
}

watch(open, (visible) => {
    if (!visible) return
    year.value = currentYear.value
    groupStart.value = yearGroupStart(year.value)
    selectingYear.value = false
})

watch(() => props.disabled, (disabled) => {
    if (disabled) open.value = false
})

const heading = computed(() => selectingYear.value ? groupLabel(groupStart.value) : formatYear(year.value))

function canMoveTo(month: number, value: number) {
    return canMove({ month, year: value + props.yearOffset }, { position: pageIndex.value + 1 })
}

function canMoveToYear(value: number) {
    return calendarLocale.value.monthNames.some((_, index) => canMoveTo(index + 1, value))
}

function canStep(direction: number) {
    if (!selectingYear.value) return canMoveToYear(year.value + direction)
    const start = groupStart.value + direction * YEARS_PER_GROUP
    return Array.from({ length: YEARS_PER_GROUP }, (_, index) => start + index).some(canMoveToYear)
}

async function step(direction: number, event: MouseEvent) {
    const button = event.currentTarget as HTMLButtonElement
    const focused = button.matches(':focus')
    if (selectingYear.value) {
        groupStart.value += direction * YEARS_PER_GROUP
    } else {
        year.value += direction
        groupStart.value = yearGroupStart(year.value)
    }
    await nextTick()
    if (focused && button.disabled) focusEntry()
}

const months = computed(() => calendarLocale.value.monthNames.map((name, index) => {
    const month = index + 1
    const date = new Date(year.value + props.yearOffset, index, 1)
    return {
        value: month,
        label: calendarLocale.value.formatDate(date, calendarLocale.value.masks.navMonths),
        ariaLabel: name,
        disabled: !canMoveTo(month, year.value),
        selected: month === currentPage.value?.month && year.value === currentYear.value,
    }
}))
const years = computed(() => Array.from({ length: YEARS_PER_GROUP }, (_, index) => {
    const value = groupStart.value + index
    return { value, label: formatYear(value), disabled: !canMoveToYear(value), selected: value === year.value }
}))

function focusEntry() {
    nav.value?.querySelector<HTMLElement>(GRID_ENTRY)?.focus()
}

async function choose(value: number) {
    if (selectingYear.value) {
        year.value = value
        selectingYear.value = false
        await nextTick()
        focusEntry()
        return
    }

    const container = containerRef.value
    const trigger = caption.value?.closest('button')
    const panel = nav.value
    const position = pageIndex.value + 1
    open.value = false
    if (value === currentPage.value?.month && year.value === currentYear.value) return
    await move({ month: value, year: year.value + props.yearOffset }, { transition: 'none', position })
    await nextTick()
    // 跨月会替换整页及其标题，只有原焦点随旧页消失时才接续到新标题。
    if (!(container instanceof HTMLElement) || !container.isConnected) return
    const { activeElement, body } = container.ownerDocument
    if (activeElement !== body && activeElement !== trigger && !panel?.contains(activeElement)) return
    const titles = container.querySelectorAll<HTMLElement>('.vc-pane-layout:not([inert], [class*="-leave-active"]) .vc-title')
    titles[position - 1]?.focus({ preventScroll: true })
}
</script>

<template>
    <PopoverRoot v-model:open="open">
        <PopoverTrigger
            type="button"
            class="vc-title inline-flex items-center"
            :disabled="disabled"
            :aria-label="title"
            v-bind="{ 'data-compact-title': compactTitle }"
        >
            <span ref="caption" class="font-black text-xs sm:text-sm tracking-tight uppercase text-brutal-fg">{{ title }}</span>
        </PopoverTrigger>
        <PopoverContent class="w-64 p-0" v-bind="{ 'data-slot': 'calendar-navigation' }" @open-auto-focus="focusCalendarGrid">
            <div ref="nav">
                <div class="flex items-center justify-between gap-1 border-b-3 border-brutal bg-brutal-bg p-2">
                    <Button
                        type="button"
                        size="icon"
                        class="size-7 shrink-0 p-0"
                        :aria-label="selectingYear ? groupLabel(groupStart - YEARS_PER_GROUP) : labels.previousYear"
                        :disabled="!canStep(-1)"
                        @click="step(-1, $event)"
                    >
                        <ChevronLeft class="size-4 stroke-3" aria-hidden="true" />
                    </Button>
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        class="h-auto min-h-7 min-w-0 whitespace-normal wrap-anywhere px-1 py-0.5"
                        :pressed="selectingYear"
                        @click="selectingYear = !selectingYear"
                    >
                        {{ heading }}
                    </Button>
                    <Button
                        type="button"
                        size="icon"
                        class="size-7 shrink-0 p-0"
                        :aria-label="selectingYear ? groupLabel(groupStart + YEARS_PER_GROUP) : labels.nextYear"
                        :disabled="!canStep(1)"
                        @click="step(1, $event)"
                    >
                        <ChevronRight class="size-4 stroke-3" aria-hidden="true" />
                    </Button>
                </div>
                <CalendarGrid
                    :key="String(selectingYear)"
                    :label="heading"
                    :options="selectingYear ? years : months"
                    :month="!selectingYear"
                    @select="choose"
                />
            </div>
        </PopoverContent>
    </PopoverRoot>
</template>
