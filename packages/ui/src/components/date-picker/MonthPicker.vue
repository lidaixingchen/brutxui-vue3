<script setup lang="ts">
import { computed } from 'vue'
import { PopoverRoot } from 'reka-ui'
import DatePickerTrigger from './DatePickerTrigger.vue'
import { formatDate } from '@/lib/date'
import { useLocale } from '@/composables/useLocale'
import { useDatePicker } from '@/composables/useDatePicker'
import PopoverContent from '../popover/PopoverContent.vue'
import MonthPickerPanel from './MonthPickerPanel.vue'
import { focusCalendarGrid } from './calendar-page'
import { useDatePickerPanelEvents } from './date-picker-utils'
import { type MonthPickerEmits, type MonthPickerProps } from './types'

const props = withDefaults(defineProps<MonthPickerProps>(), {
    modelValue: null,
    displayFormat: 'YYYY-MM',
    placeholder: undefined,
    minDate: undefined,
    maxDate: undefined,
    disabled: false,
    readonly: false,
    clearable: false,
    open: undefined,
    size: 'default',
    variant: 'default',
    name: undefined,
    id: undefined,
    ariaLabel: undefined,
    class: undefined,
})

const emit = defineEmits<MonthPickerEmits>()

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('datePicker.monthPlaceholder'))
const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.monthPlaceholder'))

// 原生表单集成：name 经 hidden input 随表单提交；
// 月份选择语义是 YYYY-MM（min/max 收敛的日分量不稳定，不纳入提交值）
const hiddenInputValue = computed(() => {
    if (!props.name) return undefined
    if (!props.modelValue) return ''
    return formatDate(props.modelValue, 'YYYY-MM')
})

const {
    open,
    displayValue,
    formattedDisplay,
    handlePanelUpdate,
    handlePanelConfirm,
    handlePanelClear,
    handleClearClick,
    handleTriggerKeydown,
} = useDatePicker({
    modelValue: () => props.modelValue,
    displayFormat: () => props.displayFormat,
    disabled: () => props.disabled,
    readonly: () => props.readonly,
    openProp: () => props.open,
    emitUpdateOpen: (val) => emit('update:open', val),
    emit,
})
const { onPanelClear, onPanelUpdate } = useDatePickerPanelEvents(handlePanelUpdate, handlePanelClear)

defineExpose({ open })
</script>

<template>
    <PopoverRoot v-model:open="open">
        <input v-if="hiddenInputValue !== undefined" type="hidden" :name="name" :value="hiddenInputValue" :disabled="disabled">
        <DatePickerTrigger
            :field="props"
            :has-value="!!modelValue"
            :aria-label="resolvedAriaLabel"
            @keydown="handleTriggerKeydown"
            @clear="handleClearClick"
        >
            {{ formattedDisplay || resolvedPlaceholder }}
        </DatePickerTrigger>
        <PopoverContent
            class="w-auto p-0 border-none shadow-none bg-transparent"
            align="start"
            :title="resolvedAriaLabel"
            @open-auto-focus="focusCalendarGrid"
        >
            <MonthPickerPanel
                :model-value="displayValue"
                :min-date="minDate"
                :max-date="maxDate"
                :clearable="clearable"
                role="presentation"
                @update:model-value="onPanelUpdate"
                @confirm="handlePanelConfirm"
                @clear="onPanelClear"
            />
        </PopoverContent>
    </PopoverRoot>
</template>
