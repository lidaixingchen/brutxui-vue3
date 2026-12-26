<script setup lang="ts">
import { computed } from 'vue'
import { PopoverRoot } from 'reka-ui'
import DatePickerTrigger from './DatePickerTrigger.vue'
import { formatDate } from '@/lib/date'
import { useLocale } from '@/composables/useLocale'
import { useDatePicker } from '@/composables/useDatePicker'
import DatePickerContent from './DatePickerContent.vue'
import YearPickerPanel from './YearPickerPanel.vue'
import { useDatePickerPanelEvents } from './date-picker-utils'
import { type YearPickerEmits, type YearPickerProps } from './types'

const props = withDefaults(defineProps<YearPickerProps>(), {
    modelValue: null,
    displayFormat: 'YYYY',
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
    ariaLabelledby: undefined,
    class: undefined,
})

const emit = defineEmits<YearPickerEmits>()

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('datePicker.yearPlaceholder'))
const fallbackLabel = computed(() => t('datePicker.yearPlaceholder'))

// 原生表单集成：name 经 hidden input 随表单提交；
// 年选择语义是 YYYY（月/日分量来自选中当天的任意日期，不稳定，不纳入提交值）
const hiddenInputValue = computed(() => {
    if (!props.name) return undefined
    if (!props.modelValue) return ''
    return formatDate(props.modelValue, 'YYYY')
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
            :fallback-label="fallbackLabel"
            @keydown="handleTriggerKeydown"
            @clear="handleClearClick"
        >
            {{ formattedDisplay || resolvedPlaceholder }}
        </DatePickerTrigger>
        <DatePickerContent kind="grid" :fallback-label="fallbackLabel">
            <YearPickerPanel
                :model-value="displayValue"
                :min-date="minDate"
                :max-date="maxDate"
                :clearable="clearable"
                role="presentation"
                @update:model-value="onPanelUpdate"
                @confirm="handlePanelConfirm"
                @clear="onPanelClear"
            />
        </DatePickerContent>
    </PopoverRoot>
</template>
