<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { Calendar as CalendarIcon, ChevronDown, X } from '@lucide/vue'
import { PopoverRoot } from 'reka-ui'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { brutalDestructiveHoverTextClasses } from '@/lib/semantic-text-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { formatDate } from '@/lib/date'
import { useLocale } from '@/composables/useLocale'
import { useDatePicker } from '@/composables/useDatePicker'
import PopoverContent from '../popover/PopoverContent.vue'
import { datePickerControlTriggerVariants, datePickerControlVariants, datePickerTriggerVariants } from './date-picker-variants'
import WeekPickerPanel from './WeekPickerPanel.vue'
import { focusCalendarPanel } from './calendar-focus'
import { useDatePickerPanelEvents } from './date-picker-utils'
import { type WeekPickerEmits, type WeekPickerProps } from './types'

type TriggerVariantProps = VariantProps<typeof datePickerTriggerVariants>

interface Props extends WeekPickerProps {
    size?: NonNullable<TriggerVariantProps['size']>
    variant?: NonNullable<TriggerVariantProps['variant']>
}

const props = withDefaults(defineProps<Props>(), {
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
    class: undefined,
})

const emit = defineEmits<WeekPickerEmits>()

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('datePicker.weekPlaceholder'))
const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.weekPlaceholder'))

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
        datePickerControlTriggerVariants(),
        !props.modelValue && 'text-brutal-muted-foreground',
        props.class
    )
)

const controlClasses = computed(() => cn(datePickerControlVariants({ disabled: props.disabled })))

const calendarIconClasses = computed(() =>
    iconSizeVariants({ size: props.size === 'default' ? 'md' : props.size })
)
const smallIconClasses = computed(() =>
    props.size === 'sm' ? 'w-3 h-3' : 'w-4 h-4'
)
const clearPlaceholderClasses = computed(() =>
    props.size === 'sm' ? 'w-4 h-4' : 'w-5 h-5'
)
const clearButtonClasses = computed(() =>
    cn(
        'text-brutal-fg transition-colors',
        FOCUS_RING_CLASSES,
        brutalDestructiveHoverTextClasses,
        props.size === 'sm' ? 'right-8 w-4 h-4' : 'right-10 w-5 h-5'
    )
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
                    :aria-label="resolvedAriaLabel"
                    aria-haspopup="dialog"
                    :disabled="disabled"
                    :class="triggerClasses"
                    @keydown="handleTriggerKeydown"
                >
                    <CalendarIcon
                        class="shrink-0 stroke-[3] opacity-70"
                        :class="calendarIconClasses"
                    />
                    <span class="flex-1 text-left truncate font-mono text-sm">
                        {{ formattedDisplay || resolvedPlaceholder }}
                    </span>
                    <span class="flex items-center gap-1 shrink-0">
                        <span
                            v-if="clearable && modelValue && !disabled && !readonly"
                            aria-hidden="true"
                            class="inline-flex items-center justify-center opacity-0 pointer-events-none"
                            :class="clearPlaceholderClasses"
                        >
                            <X :class="smallIconClasses" class="stroke-[3]" />
                        </span>
                        <ChevronDown class="opacity-60 stroke-[3]" :class="smallIconClasses" />
                    </span>
                </button>
            </PopoverTrigger>
            <button
                v-if="clearable && modelValue && !disabled && !readonly"
                type="button"
                class="absolute top-1/2 z-10 -translate-y-1/2 inline-flex items-center justify-center"
                :class="clearButtonClasses"
                :aria-label="t('datePicker.clear')"
                @pointerdown.stop
                @click="handleClearClick"
            >
                <X :class="smallIconClasses" class="stroke-[3]" />
            </button>
        </div>
        <PopoverContent
            class="w-auto p-0 border-none shadow-none bg-transparent"
            align="start"
            :title="resolvedAriaLabel"
            @open-auto-focus="focusCalendarPanel"
        >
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
        </PopoverContent>
    </PopoverRoot>
</template>
