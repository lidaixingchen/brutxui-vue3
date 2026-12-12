<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { brutalSurfacePress } from '@/lib/brutal-interaction-variants'
import { useLocale } from '@/composables/useLocale'
import { clampDateToBounds } from './date-picker-utils'
import { datePickerPanelVariants } from './date-picker-variants'
import Button from '../button/Button.vue'
import DatePickerGrid from './DatePickerGrid.vue'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'

const DEFAULT_YEAR_RANGE = 12
const YEARS_PER_DECADE = 10

interface YearPickerPanelProps {
    modelValue?: Date | null
    minDate?: Date
    maxDate?: Date
    clearable?: boolean
    yearRange?: number
    ariaLabel?: string
}

const props = withDefaults(defineProps<YearPickerPanelProps>(), {
    modelValue: null,
    minDate: undefined,
    maxDate: undefined,
    clearable: true,
    yearRange: DEFAULT_YEAR_RANGE,
    ariaLabel: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: Date | null]
    confirm: [value: Date | null]
    clear: []
}>()

const { t } = useLocale()

const normalizedYearRange = computed(() => {
    const range = Math.floor(props.yearRange)
    return Number.isFinite(range) && range >= 1 ? range : DEFAULT_YEAR_RANGE
})

function getPageStart(year: number): number {
    const decadeStart = Math.floor(year / YEARS_PER_DECADE) * YEARS_PER_DECADE
    const pageSize = normalizedYearRange.value
    return decadeStart + Math.floor((year - decadeStart) / pageSize) * pageSize
}

function getModelYear(value: Date | null): number | undefined {
    const year = value?.getFullYear()
    return year !== undefined && Number.isFinite(year) ? year : undefined
}

const viewPageStart = ref(getPageStart(getModelYear(props.modelValue) ?? new Date().getFullYear()))

watch([() => props.modelValue, normalizedYearRange], ([value, pageSize]) => {
    const year = getModelYear(value)
    if (year !== undefined && viewPageStart.value <= year && year < viewPageStart.value + pageSize) return
    viewPageStart.value = getPageStart(year ?? new Date().getFullYear())
})

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.yearPlaceholder'))
const resolvedClearLabel = computed(() => t('datePicker.clear'))
const resolvedConfirmLabel = computed(() => t('datePicker.confirm'))

const panelClasses = computed(() => cn(datePickerPanelVariants()))

const years = computed(() => {
    const result: number[] = []
    for (let i = 0; i < normalizedYearRange.value; i++) {
        result.push(viewPageStart.value + i)
    }
    return result
})

function formatYearPage(start: number) {
    const end = start + normalizedYearRange.value - 1
    return start === end ? String(start) : t('datePicker.yearRange', { start, end })
}

const pageRange = computed(() => formatYearPage(viewPageStart.value))
const previousPageLabel = computed(() => normalizedYearRange.value === YEARS_PER_DECADE
    ? t('datePicker.previousDecade')
    : `${t('pagination.previousPage')} ${formatYearPage(viewPageStart.value - normalizedYearRange.value)}`)
const nextPageLabel = computed(() => normalizedYearRange.value === YEARS_PER_DECADE
    ? t('datePicker.nextDecade')
    : `${t('pagination.nextPage')} ${formatYearPage(viewPageStart.value + normalizedYearRange.value)}`)

function isYearActive(year: number): boolean {
    if (!props.modelValue) return false
    return props.modelValue.getFullYear() === year
}

function isYearDisabled(year: number): boolean {
    const { minDate, maxDate } = props
    if (minDate && year < minDate.getFullYear()) return true
    if (maxDate && year > maxDate.getFullYear()) return true
    if (minDate && maxDate && minDate > maxDate) return true
    return false
}

function dateForYear(year: number): Date {
    const base = props.modelValue && Number.isFinite(props.modelValue.getTime())
        ? props.modelValue
        : new Date()
    const date = new Date(base)
    date.setHours(0, 0, 0, 0)
    date.setFullYear(year)
    // 2 月 29 日切换到平年时会滚到 3 月 1 日，取上个月最后一天。
    if (date.getDate() !== base.getDate()) {
        date.setDate(0)
    }
    return clampDateToBounds(date, props.minDate, props.maxDate)
}

function handleYearSelect(year: number) {
    if (isYearDisabled(year)) return
    emit('update:modelValue', dateForYear(year))
}

function handlePrevPage() {
    viewPageStart.value -= normalizedYearRange.value
}

function handleNextPage() {
    viewPageStart.value += normalizedYearRange.value
}

function handleConfirm() {
    const { modelValue, minDate, maxDate } = props
    if (!modelValue) {
        emit('confirm', null)
        return
    }
    const year = modelValue.getFullYear()
    if (years.value.includes(year) && !isYearDisabled(year)) {
        emit('confirm', clampDateToBounds(modelValue, minDate, maxDate))
        return
    }
    const firstAvailableYear = years.value.find((visibleYear) => !isYearDisabled(visibleYear))
    if (firstAvailableYear !== undefined) {
        emit('confirm', dateForYear(firstAvailableYear))
    }
}

function handleClear() {
    emit('clear')
    emit('update:modelValue', null)
}

function getYearClasses(year: number): string {
    return cn(
        'h-10 w-full flex items-center justify-center text-xs font-bold tracking-tight cursor-pointer',
        'border-3 border-brutal/10 transition-all duration-100',
        'hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-black hover:shadow-brutal-sm hover:border-brutal',
        brutalSurfacePress,
        isYearActive(year) && 'bg-brutal-primary text-brutal-primary-foreground border-brutal shadow-brutal-sm font-black',
        isYearDisabled(year) && 'opacity-40 cursor-not-allowed hover:bg-brutal-bg hover:text-brutal-fg hover:shadow-none hover:border-brutal/10 hover:font-bold',
    )
}

const yearOptions = computed(() => years.value.map(value => ({
    value,
    label: value,
    selected: isYearActive(value),
    disabled: isYearDisabled(value),
    class: getYearClasses(value),
})))
</script>

<template>
    <div :class="panelClasses" role="dialog" :aria-label="$attrs.role === 'presentation' ? undefined : resolvedAriaLabel">
        <div class="flex flex-col">
            <div class="flex items-center justify-between p-2 border-b-3 border-brutal bg-brutal-bg">
                <Button
                    variant="default"
                    size="sm"
                    class="w-7 h-7 p-0"
                    :aria-label="previousPageLabel"
                    @click="handlePrevPage"
                >
                    <ChevronLeft class="w-4 h-4 stroke-[3]" />
                </Button>
                <span class="font-black text-sm tracking-tight uppercase text-brutal-fg">
                    {{ pageRange }}
                </span>
                <Button
                    variant="default"
                    size="sm"
                    class="w-7 h-7 p-0"
                    :aria-label="nextPageLabel"
                    @click="handleNextPage"
                >
                    <ChevronRight class="w-4 h-4 stroke-[3]" />
                </Button>
            </div>

            <DatePickerGrid :label="resolvedAriaLabel" :options="yearOptions" @select="handleYearSelect" />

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
