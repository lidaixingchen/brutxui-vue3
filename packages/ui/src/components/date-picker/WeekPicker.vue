<script setup lang="ts">
import { computed } from 'vue'
import { PopoverRoot } from 'reka-ui'
import DatePickerTrigger from './DatePickerTrigger.vue'
import { formatDate } from '@/lib/date'
import { useLocale } from '@/composables/useLocale'
import { useDatePicker } from '@/composables/useDatePicker'
import DatePickerContent from './DatePickerContent.vue'
import WeekPickerPanel from './WeekPickerPanel.vue'
import { useDatePickerPanelEvents } from './date-picker-utils'
import { type WeekPickerEmits, type WeekPickerProps } from './types'

const props = withDefaults(defineProps<WeekPickerProps>(), {
    modelValue: null,
    displayFormat: 'YYYY-WW',
    weekStartsOn: 1,
    placeholder: undefined,
    minDate: undefined,
    maxDate: undefined,
    disabled: false,
    readonly: false,
    clearable: false,
    open: undefined,
    size: 'default',
    variant: 'default',
    shortcuts: () => [],
    name: undefined,
    id: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    class: undefined,
})

const emit = defineEmits<WeekPickerEmits>()

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('datePicker.weekPlaceholder'))
const fallbackLabel = computed(() => t('datePicker.weekPlaceholder'))

// 原生表单集成：name 经 hidden input 随表单提交（ISO 日期序列化）；
// 空值提交空串、disabled 不参与提交
const hiddenInputValue = computed(() => {
    if (!props.name) return undefined
    if (!props.modelValue) return ''
    return formatDate(props.modelValue, 'YYYY-MM-DD')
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
        <DatePickerContent :fallback-label="fallbackLabel">
            <WeekPickerPanel
                :model-value="displayValue"
                :week-starts-on="weekStartsOn"
                :min-date="minDate"
                :max-date="maxDate"
                :shortcuts="shortcuts"
                :clearable="clearable"
                role="presentation"
                @update:model-value="onPanelUpdate"
                @confirm="handlePanelConfirm"
                @clear="onPanelClear"
            />
        </DatePickerContent>
    </PopoverRoot>
</template>
