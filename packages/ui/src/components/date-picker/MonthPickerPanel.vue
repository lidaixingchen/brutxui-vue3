<script setup lang="ts">
import type { DatePickerPanelAttributes } from './types'
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { useYearPage } from './calendar-page'
import { clampDateToBounds } from './date-picker-utils'
import { datePickerPanelVariants } from './date-picker-variants'
import Button from '../button/Button.vue'
import CalendarGrid from '../calendar/CalendarGrid.vue'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'

interface MonthPickerPanelProps extends /* @vue-ignore */ DatePickerPanelAttributes {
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

const monthOptions = computed(() => months.value.map((label, value) => {
    const selected = isMonthActive(value)
    const disabled = isMonthDisabled(value)
    return {
        value,
        label,
        selected,
        disabled,
    }
}))
</script>

<template>
    <div :class="panelClasses" role="dialog" :aria-label="$attrs.role === 'presentation' ? undefined : resolvedAriaLabel">
        <div class="flex flex-col">
            <div class="flex items-center justify-between p-2 border-b-3 border-brutal bg-brutal-bg">
                <Button
                    variant="default"
                    size="icon"
                    class="w-7 h-7 p-0"
                    :disabled="!canGoBack"
                    :aria-label="t('datePicker.previousYear')"
                    @click="previousPage"
                >
                    <ChevronLeft class="w-4 h-4 stroke-[3]" aria-hidden="true" />
                </Button>
                <span class="font-black text-sm tracking-tight uppercase text-brutal-fg">
                    {{ yearTitle }}
                </span>
                <Button
                    variant="default"
                    size="icon"
                    class="w-7 h-7 p-0"
                    :disabled="!canGoForward"
                    :aria-label="t('datePicker.nextYear')"
                    @click="nextPage"
                >
                    <ChevronRight class="w-4 h-4 stroke-[3]" aria-hidden="true" />
                </Button>
            </div>

            <CalendarGrid month :label="resolvedAriaLabel" :options="monthOptions" @select="handleMonthSelect" />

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
