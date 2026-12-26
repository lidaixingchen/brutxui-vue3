<script setup lang="ts">
import { computed } from 'vue'
import { PopoverRoot } from 'reka-ui'
import DatePickerTrigger from './DatePickerTrigger.vue'
import { formatDate } from '@/lib/date'
import { useLocale } from '@/composables/useLocale'
import { useDatePicker } from '@/composables/useDatePicker'
import DatePickerContent from './DatePickerContent.vue'
import { useDatePickerPanelEvents } from './date-picker-utils'
import DateTimePickerPanel from './DateTimePickerPanel.vue'
import { type DateTimePickerEmits, type DateTimePickerProps } from './types'

const props = withDefaults(defineProps<DateTimePickerProps>(), {
    modelValue: null,
    displayFormat: undefined,
    showSeconds: false,
    timeStep: () => ({ hour: 1, minute: 1, second: 1 }),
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

const emit = defineEmits<DateTimePickerEmits>()

const { t } = useLocale()

const resolvedDisplayFormat = computed(() =>
    props.displayFormat ?? (props.showSeconds ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD HH:mm')
)
const resolvedPlaceholder = computed(() => props.placeholder ?? t('datePicker.dateTimePlaceholder'))
const resolvedAriaLabelledby = computed(() => props.ariaLabelledby?.trim() || undefined)
const resolvedAriaLabel = computed(() => resolvedAriaLabelledby.value
    ? undefined
    : props.ariaLabel?.trim() || undefined
)
const resolvedTitle = computed(() => resolvedAriaLabel.value || resolvedAriaLabelledby.value
    ? undefined
    : t('datePicker.dateTimePlaceholder')
)
const resolvedPanelAriaLabel = computed(() => props.ariaLabel?.trim() || t('datePicker.dateTimePlaceholder'))

// 原生表单集成：name 经 hidden input 随表单提交；
// DateTimePicker 的值含时分（及秒），序列化需保留时间部分，避免静默丢失
const hiddenInputValue = computed(() => {
    if (!props.name) return undefined
    if (!props.modelValue) return ''
    return formatDate(
        props.modelValue,
        props.showSeconds ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD HH:mm',
    )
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
    displayFormat: () => resolvedDisplayFormat.value,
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
            multiline
            :aria-labelledby="resolvedAriaLabelledby"
            :title="resolvedTitle"
            :aria-label="resolvedAriaLabel"
            @keydown="handleTriggerKeydown"
            @clear="handleClearClick"
        >
            {{ formattedDisplay || resolvedPlaceholder }}
        </DatePickerTrigger>
        <DatePickerContent
            kind="datetime"
            :title="resolvedPanelAriaLabel"
            :aria-labelledby="resolvedAriaLabelledby"
        >
            <DateTimePickerPanel
                :model-value="displayValue"
                :min-date="minDate"
                :max-date="maxDate"
                :shortcuts="shortcuts"
                :clearable="clearable"
                :show-seconds="showSeconds"
                :time-step="timeStep"
                role="presentation"
                @update:model-value="onPanelUpdate"
                @confirm="handlePanelConfirm"
                @clear="onPanelClear"
            />
        </DatePickerContent>
    </PopoverRoot>
</template>
