<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { useCalendar } from 'v-calendar'
import { useLocale } from '@/composables/useLocale'
import { formatYear } from '@/lib/date'
import Button from '../button/Button.vue'
import { fromCalendarDate, fromCalendarYear, toCalendarYear } from './calendar-year'

const { firstPage, locale, canMove, move } = useCalendar()
const { t } = useLocale()
const YEARS_PER_GROUP = 12
const page = firstPage.value
const year = ref(page ? fromCalendarYear(page.year) : new Date().getFullYear())
const groupStart = ref(yearGroupStart(year.value))
const selectingYear = ref(false)
const nav = useTemplateRef<HTMLElement>('nav')

function yearGroupStart(value: number): number {
    return Math.floor(value / YEARS_PER_GROUP) * YEARS_PER_GROUP
}

function focusFirstItem() {
    void nextTick(() => nav.value?.querySelector<HTMLElement>('.vc-nav-item:not(:disabled)')?.focus())
}

onMounted(focusFirstItem)

watch(() => firstPage.value?.year, (value) => {
    if (value === undefined) return
    year.value = fromCalendarYear(value)
    groupStart.value = yearGroupStart(year.value)
    focusFirstItem()
})

function canMoveTo(month: number, value: number): boolean {
    return canMove({ month, year: toCalendarYear(value) })
}

function canMoveToYear(value: number): boolean {
    return locale.value.monthNames.some((_, index) => canMoveTo(index + 1, value))
}

const heading = computed(() => selectingYear.value
    ? `${formatYear(groupStart.value)} - ${formatYear(groupStart.value + YEARS_PER_GROUP - 1)}`
    : formatYear(year.value))

function step(direction: number) {
    if (selectingYear.value) {
        groupStart.value += direction * YEARS_PER_GROUP
    } else {
        year.value += direction
        groupStart.value = yearGroupStart(year.value)
    }
}

function canStep(direction: number) {
    if (!selectingYear.value) return canMoveToYear(year.value + direction)
    const start = groupStart.value + direction * YEARS_PER_GROUP
    return Array.from({ length: YEARS_PER_GROUP }, (_, index) => start + index).some(canMoveToYear)
}

const months = computed(() => locale.value.monthNames.map((name, index) => {
    const month = index + 1
    const date = fromCalendarDate(new Date(toCalendarYear(year.value), index, 1))
    return { value: month, name, label: locale.value.formatDate(date, locale.value.masks.navMonths), disabled: !canMoveTo(month, year.value) }
}))
const years = computed(() => Array.from({ length: YEARS_PER_GROUP }, (_, index) => {
    const value = groupStart.value + index
    return { value, label: formatYear(value), disabled: !canMoveToYear(value) }
}))

function chooseYear(value: number) {
    year.value = value
    groupStart.value = yearGroupStart(value)
    selectingYear.value = false
    focusFirstItem()
}

function chooseMonth(month: number) {
    void move({ month, year: toCalendarYear(year.value) })
}
</script>

<template>
    <div ref="nav" class="vc-nav-container">
        <div class="vc-nav-header">
            <Button type="button" size="sm" class="vc-nav-arrow" :aria-label="t('datePicker.previousYear')" :disabled="!canStep(-1)" @click="step(-1)">
                <ChevronLeft class="w-4 h-4" />
            </Button>
            <Button type="button" size="sm" class="vc-nav-title" :pressed="selectingYear" @click="selectingYear = !selectingYear">
                {{ heading }}
            </Button>
            <Button type="button" size="sm" class="vc-nav-arrow" :aria-label="t('datePicker.nextYear')" :disabled="!canStep(1)" @click="step(1)">
                <ChevronRight class="w-4 h-4" />
            </Button>
        </div>
        <div class="vc-nav-items">
            <template v-if="selectingYear">
                <Button v-for="item in years" :key="item.value" type="button" size="sm" class="vc-nav-item" :disabled="item.disabled" @click="chooseYear(item.value)">
                    {{ item.label }}
                </Button>
            </template>
            <template v-else>
                <Button
                    v-for="item in months"
                    :key="item.value"
                    type="button"
                    size="sm"
                    class="vc-nav-item"
                    :aria-label="item.name"
                    :disabled="item.disabled"
                    :pressed="item.value === firstPage?.month && toCalendarYear(year) === firstPage?.year"
                    @click="chooseMonth(item.value)"
                >
                    {{ item.label }}
                </Button>
            </template>
        </div>
    </div>
</template>
