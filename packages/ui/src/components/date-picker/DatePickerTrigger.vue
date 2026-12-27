<script setup lang="ts">
import { computed, nextTick } from 'vue'
import { queryContainerGrid } from '@/lib/container-classes'
import { Calendar as CalendarIcon, ChevronDown } from '@lucide/vue'
import { injectPopoverRootContext } from 'reka-ui'
import { useLocale } from '@/composables/useLocale'
import { clearableIndicatorClasses } from '@/lib/clearable-trigger-variants'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { resolveSelectionTriggerName } from '@/lib/selection-panel-name'
import { cn } from '@/lib/utils'
import SelectionClearButton from '../button/SelectionClearButton.vue'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import {
    datePickerClearButtonClasses,
    datePickerControlTriggerVariants,
    datePickerControlVariants,
    datePickerLeadingIconVariants,
    datePickerMultilineTriggerVariants,
    datePickerPlaceholderClasses,
    datePickerTriggerVariants,
    datePickerValueVariants,
} from './date-picker-variants'
import type { DatePickerBaseProps } from './types'

type TriggerField = Pick<DatePickerBaseProps,
    'id' | 'name' | 'disabled' | 'readonly' | 'clearable' | 'size' | 'variant' | 'class' | 'ariaLabel' | 'ariaLabelledby'
>

const props = defineProps<{
    field: TriggerField
    hasValue: boolean
    multiline?: boolean
    fallbackLabel: string
}>()

const emit = defineEmits<{
    clear: [event: MouseEvent]
    keydown: [event: KeyboardEvent]
}>()

const { t } = useLocale()
const { triggerElement } = injectPopoverRootContext()
const triggerName = computed(() => resolveSelectionTriggerName(props.field, props.fallbackLabel))
const interactive = computed(() => !props.field.disabled && !props.field.readonly)
const showClear = computed(() => !!props.field.clearable && props.hasValue && interactive.value)
const controlClasses = computed(() =>
    datePickerControlVariants({ disabled: props.field.disabled, interactive: interactive.value })
)
const triggerClasses = computed(() => {
    const { size, variant } = props.field
    return cn(
        datePickerTriggerVariants({ size, variant }),
        (props.hasValue || props.multiline) && datePickerMultilineTriggerVariants({ size, compact: !props.multiline }),
        datePickerControlTriggerVariants({ interactive: interactive.value, clearable: showClear.value }),
        !props.hasValue && 'text-brutal-muted-foreground',
        props.field.class,
    )
})
const labelClasses = computed(() => props.hasValue || props.multiline
    ? datePickerValueVariants({ clearable: showClear.value })
    : datePickerPlaceholderClasses
)
const calendarClasses = computed(() => cn(
    datePickerLeadingIconVariants({ clearable: showClear.value }),
    iconSizeVariants({ size: props.field.size === 'default' ? 'md' : props.field.size }),
))
const smallIconClasses = computed(() => iconSizeVariants({ size: props.field.size === 'sm' ? 'sm' : 'md' }))

function clear(event: MouseEvent) {
    emit('clear', event)
    void nextTick(() => triggerElement.value?.focus({ preventScroll: true }))
}
</script>

<template>
    <div :class="queryContainerGrid">
        <div :class="controlClasses">
            <PopoverTrigger
                :id="field.id"
                :name="field.name"
                type="button"
                role="combobox"
                v-bind="triggerName"
                :disabled="field.disabled"
                :aria-disabled="field.readonly || undefined"
                :class="triggerClasses"
                @keydown="emit('keydown', $event)"
            >
                <CalendarIcon :class="calendarClasses" aria-hidden="true" />
                <span :class="labelClasses"><slot /></span>
                <ChevronDown class="opacity-60 stroke-3" :class="[clearableIndicatorClasses, smallIconClasses]" aria-hidden="true" />
            </PopoverTrigger>
            <SelectionClearButton
                v-if="showClear"
                :class="datePickerClearButtonClasses"
                :icon-class="smallIconClasses"
                :aria-label="t('datePicker.clear')"
                @pointerdown.stop
                @click="clear"
            />
        </div>
    </div>
</template>
