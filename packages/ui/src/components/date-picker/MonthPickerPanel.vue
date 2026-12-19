<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { brutalSurfacePress } from '@/lib/brutal-interaction-variants'
import { useLocale } from '@/composables/useLocale'
import { useYearPage } from './calendar-page'
import { clampDateToBounds } from './date-picker-utils'
import { datePickerPanelVariants } from './date-picker-variants'
import Button from '../button/Button.vue'
import DatePickerGrid from './DatePickerGrid.vue'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'

interface MonthPickerPanelProps {
    modelValue?: Date | null
    minDate?: Date
    maxDate?: Date
    clearable?: boolean
    ariaLabel?: string
}

const props = withDefaults(defineProps<MonthPickerPanelProps>(), {
    modelValue: null,
    minDate: undefined,
    maxDate: undefined,
    clearable: true,
    ariaLabel: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: Date | null]
    confirm: [value: Date | null]
    clear: []
}>()

const { locale, t } = useLocale()

const { start: viewYear, canGoBack, canGoForward, previousPage, nextPage } = useYearPage(props)

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.monthPlaceholder'))
const resolvedClearLabel = computed(() => t('datePicker.clear'))
const resolvedConfirmLabel = computed(() => t('datePicker.confirm'))

const panelClasses = computed(() => cn(datePickerPanelVariants()))

const months = computed(() => locale.value.datePicker.months)

const yearTitle = computed(() => String(viewYear.value))

function isMonthActive(monthIndex: number): boolean {
    if (!props.modelValue) return false
    return props.modelValue.getFullYear() === viewYear.value &&
        props.modelValue.getMonth() === monthIndex
}

function getMonthStart(monthIndex: number): Date {
    const date = new Date(0)
    date.setHours(0, 0, 0, 0)
    date.setFullYear(viewYear.value, monthIndex, 1)
    return date
}

function isMonthDisabled(monthIndex: number): boolean {
    const { minDate, maxDate } = props
    if (minDate && maxDate && minDate > maxDate) return true
    if (minDate && getMonthStart(monthIndex + 1) <= minDate) return true
    if (maxDate && getMonthStart(monthIndex) > maxDate) return true
    return false
}

function handleMonthSelect(monthIndex: number) {
    if (isMonthDisabled(monthIndex)) return
    const date = getMonthStart(monthIndex)
    emit('update:modelValue', clampDateToBounds(date, props.minDate, props.maxDate))
}

function handleConfirm() {
    const { modelValue, minDate, maxDate } = props
    if (!modelValue) {
        emit('confirm', null)
        return
    }
    if (minDate && maxDate && minDate > maxDate) return
    const date = modelValue.getFullYear() === viewYear.value ? modelValue : getMonthStart(modelValue.getMonth())
    emit('confirm', clampDateToBounds(date, minDate, maxDate))
}

function handleClear() {
    emit('clear')
    emit('update:modelValue', null)
}

const monthButtonClasses = computed(() =>
    cn(
        'h-10 w-full flex items-center justify-center text-xs font-bold uppercase tracking-tight cursor-pointer',
        'border-3 border-brutal/10 transition-all duration-100',
        'hover:bg-brutal-secondary hover:text-brutal-secondary-foreground hover:font-black hover:shadow-brutal-sm hover:border-brutal',
        brutalSurfacePress
    )
)

function getMonthClasses(monthIndex: number): string {
    return cn(
        monthButtonClasses.value,
        isMonthActive(monthIndex) && 'bg-brutal-primary text-brutal-primary-foreground border-brutal shadow-brutal-sm font-black',
        isMonthDisabled(monthIndex) && 'opacity-40 cursor-not-allowed hover:bg-brutal-bg hover:text-brutal-fg hover:shadow-none hover:border-brutal/10 hover:font-bold',
    )
}

const monthOptions = computed(() => months.value.map((label, value) => ({
    value,
    label,
    selected: isMonthActive(value),
    disabled: isMonthDisabled(value),
    class: getMonthClasses(value),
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
                    :disabled="!canGoBack"
                    :aria-label="t('datePicker.previousYear')"
                    @click="previousPage"
                >
                    <ChevronLeft class="w-4 h-4 stroke-[3]" />
                </Button>
                <span class="font-black text-sm tracking-tight uppercase text-brutal-fg">
                    {{ yearTitle }}
                </span>
                <Button
                    variant="default"
                    size="sm"
                    class="w-7 h-7 p-0"
                    :disabled="!canGoForward"
                    :aria-label="t('datePicker.nextYear')"
                    @click="nextPage"
                >
                    <ChevronRight class="w-4 h-4 stroke-[3]" />
                </Button>
            </div>

            <DatePickerGrid :label="resolvedAriaLabel" :options="monthOptions" @select="handleMonthSelect" />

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
