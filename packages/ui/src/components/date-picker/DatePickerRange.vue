<script setup lang="ts">
import { computed } from 'vue'
import { PopoverRoot } from 'reka-ui'
import DatePickerTrigger from './DatePickerTrigger.vue'
import { useLocale } from '@/composables/useLocale'
import { useDatePickerSelection } from '@/composables/useDatePickerSelection'
import { formatDate } from '@/lib/date'
import PopoverContent from '../popover/PopoverContent.vue'
import { focusCalendarPanel } from './calendar-focus'
import { useDatePickerPanelEvents } from './date-picker-utils'
import DatePickerRangePanel from './DatePickerRangePanel.vue'
import { type DatePickerRangeEmits, type DatePickerRangeProps, type DateRange } from './types'

const props = withDefaults(defineProps<DatePickerRangeProps>(), {
    modelValue: null,
    displayFormat: 'YYYY-MM-DD',
    startPlaceholder: undefined,
    endPlaceholder: undefined,
    separator: undefined,
    minDate: undefined,
    maxDate: undefined,
    disabled: false,
    readonly: false,
    clearable: false,
    size: 'default',
    variant: 'default',
    shortcuts: () => [],
    name: undefined,
    id: undefined,
    ariaLabel: undefined,
    class: undefined,
})

const emit = defineEmits<DatePickerRangeEmits>()

const { t } = useLocale()

const resolvedStartPlaceholder = computed(() => props.startPlaceholder ?? t('datePicker.startPlaceholder'))
const resolvedEndPlaceholder = computed(() => props.endPlaceholder ?? t('datePicker.endPlaceholder'))
const resolvedSeparator = computed(() => props.separator ?? t('datePicker.separator'))
// 控件可访问名称与 placeholder 提示分离（placeholder 是示例文本，非控件名）
const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.rangeLabel'))

const {
    open,
    displayValue,
    handlePanelUpdate,
    handlePanelConfirm,
    handlePanelClear,
    handleClearClick,
    handleTriggerKeydown,
} = useDatePickerSelection<DateRange>(
    {
        modelValue: () => props.modelValue,
        disabled: () => props.disabled,
        readonly: () => props.readonly,
        emit,
    },
    (a, b) => a?.[0]?.getTime() === b?.[0]?.getTime() && a?.[1]?.getTime() === b?.[1]?.getTime(),
)

const { onPanelClear, onPanelUpdate } = useDatePickerPanelEvents(handlePanelUpdate, handlePanelClear)

const formattedStart = computed(() => {
    if (!props.modelValue || props.modelValue.length !== 2) return ''
    return formatDate(props.modelValue[0], props.displayFormat)
})

const formattedEnd = computed(() => {
    if (!props.modelValue || props.modelValue.length !== 2) return ''
    return formatDate(props.modelValue[1], props.displayFormat)
})

const hasValue = computed(() => Boolean(props.modelValue && props.modelValue.length === 2))
</script>

<template>
    <PopoverRoot v-model:open="open">
        <DatePickerTrigger
            :field="props"
            :has-value="hasValue"
            multiline
            :aria-label="resolvedAriaLabel"
            @keydown="handleTriggerKeydown"
            @clear="handleClearClick"
        >
            <span class="flex flex-wrap items-baseline gap-x-1.5">
                <span class="min-w-0">{{ formattedStart || resolvedStartPlaceholder }}</span>
                <span class="min-w-0">
                    <template v-if="resolvedSeparator">
                        <span class="me-1.5 font-bold text-brutal-muted-foreground">{{ resolvedSeparator }}</span><wbr>
                    </template>
                    <span>{{ formattedEnd || resolvedEndPlaceholder }}</span>
                </span>
            </span>
        </DatePickerTrigger>
        <PopoverContent
            class="w-auto p-0 border-none shadow-none bg-transparent"
            align="start"
            :title="resolvedAriaLabel"
            @open-auto-focus="focusCalendarPanel"
        >
            <DatePickerRangePanel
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
