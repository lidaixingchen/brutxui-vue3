<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { Calendar as CalendarIcon, ChevronDown, X } from '@lucide/vue'
import { PopoverRoot } from 'reka-ui'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import { cn } from '@/lib/utils'
import { clearableIndicatorClasses } from '@/lib/clearable-trigger-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { formatDate } from '@/lib/date'
import { useLocale } from '@/composables/useLocale'
import PopoverContent from '../popover/PopoverContent.vue'
import {
    datePickerClearButtonClasses,
    datePickerControlTriggerVariants,
    datePickerControlVariants,
    datePickerLeadingIconClasses,
    datePickerMultilineTriggerVariants,
    datePickerPlaceholderClasses,
    datePickerTriggerVariants,
    datePickerValueClasses,
} from './date-picker-variants'
import { focusCalendarPanel } from './calendar-focus'
import { useDatePickerPanelEvents } from './date-picker-utils'
import DatePickerPanel from './DatePickerPanel.vue'
import { type DatePickerEmits, type DatePickerProps } from './types'
import { useDatePicker } from '@/composables/useDatePicker'

type TriggerVariantProps = VariantProps<typeof datePickerTriggerVariants>

interface DatePickerRootProps extends DatePickerProps {
    size?: NonNullable<TriggerVariantProps['size']>
    variant?: NonNullable<TriggerVariantProps['variant']>
}

const props = withDefaults(defineProps<DatePickerRootProps>(), {
    modelValue: null,
    displayFormat: 'YYYY-MM-DD',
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

const emit = defineEmits<DatePickerEmits>()

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('datePicker.placeholder'))
const resolvedAriaLabelledby = computed(() => props.ariaLabelledby?.trim() || undefined)
const resolvedAriaLabel = computed(() => resolvedAriaLabelledby.value
    ? undefined
    : props.ariaLabel?.trim() || undefined
)
const resolvedTitle = computed(() => resolvedAriaLabel.value || resolvedAriaLabelledby.value
    ? undefined
    : t('datePicker.placeholder')
)
const resolvedPanelAriaLabel = computed(() => props.ariaLabel?.trim() || t('datePicker.placeholder'))

const {
    open,
    displayValue,
    formattedDisplay,
    handlePanelUpdate,
    handlePanelConfirm,
    handlePanelClear,
    handleClearClick: clearDatePicker,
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

const triggerClasses = computed(() =>
    cn(
        datePickerTriggerVariants({ size: props.size, variant: props.variant }),
        props.modelValue && datePickerMultilineTriggerVariants({ size: props.size, compact: true }),
        datePickerControlTriggerVariants(),
        !props.modelValue && 'text-brutal-muted-foreground',
        props.class
    )
)

const controlClasses = computed(() =>
    cn(datePickerControlVariants({ disabled: props.disabled }))
)

// 原生表单集成：name 经 hidden input 随表单提交（ISO 日期序列化）；
// 空值提交空串（与原生 date input 语义一致，服务端可区分"清空"与"未提供"）；
// disabled 时不参与表单提交（原生表单语义）
const hiddenInputValue = computed(() => {
    if (!props.name) return undefined
    if (!props.modelValue) return ''
    return formatDate(props.modelValue, 'YYYY-MM-DD')
})

const calendarIconClasses = computed(() =>
    iconSizeVariants({ size: props.size === 'default' ? 'md' : props.size })
)
const smallIconClasses = computed(() =>
    iconSizeVariants({ size: props.size === 'sm' ? 'sm' : 'md' })
)

const triggerRef = ref<HTMLButtonElement | null>(null)

function handleClearClick(event: Event) {
    clearDatePicker(event)
    if (props.disabled) return
    void nextTick(() => triggerRef.value?.focus())
}

defineExpose({ open })
</script>

<template>
    <PopoverRoot v-model:open="open">
        <input v-if="hiddenInputValue !== undefined" type="hidden" :name="name" :value="hiddenInputValue" :disabled="disabled">
        <div :class="controlClasses">
            <PopoverTrigger :id="id" as-child>
                <button
                    ref="triggerRef"
                    type="button"
                    :name="name"
                    role="combobox"
                    :aria-expanded="open"
                    :aria-labelledby="resolvedAriaLabelledby"
                    :aria-label="resolvedAriaLabel"
                    :title="resolvedTitle"
                    aria-haspopup="dialog"
                    :disabled="disabled"
                    :aria-disabled="readonly"
                    :class="triggerClasses"
                    @keydown="handleTriggerKeydown"
                >
                    <CalendarIcon
                        :class="[datePickerLeadingIconClasses, calendarIconClasses]"
                    />
                    <span :class="modelValue ? datePickerValueClasses : datePickerPlaceholderClasses">
                        {{ formattedDisplay || resolvedPlaceholder }}
                    </span>
                    <ChevronDown class="opacity-60 stroke-[3]" :class="[clearableIndicatorClasses, smallIconClasses]" />
                </button>
            </PopoverTrigger>
            <button
                v-if="clearable && modelValue && !disabled && !readonly"
                type="button"
                :class="datePickerClearButtonClasses"
                :aria-label="t('datePicker.clear')"
                @pointerdown.stop
                @click="handleClearClick"
            >
                <X :class="smallIconClasses" class="stroke-[3]" aria-hidden="true" />
            </button>
        </div>
        <PopoverContent
            class="w-auto p-0 border-none shadow-none bg-transparent"
            align="start"
            :title="resolvedPanelAriaLabel"
            :aria-labelledby="resolvedAriaLabelledby"
            @open-auto-focus="focusCalendarPanel"
        >
            <DatePickerPanel
                :model-value="displayValue"
                :min-date="minDate"
                :max-date="maxDate"
                :shortcuts="shortcuts"
                :clearable="clearable"
                role="presentation"
                @update:model-value="onPanelUpdate"
                @confirm="handlePanelConfirm"
                @clear="onPanelClear"
            />
        </PopoverContent>
    </PopoverRoot>
</template>
