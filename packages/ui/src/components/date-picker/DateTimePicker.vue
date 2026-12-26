<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import { PopoverRoot } from 'reka-ui'
import DatePickerTrigger from './DatePickerTrigger.vue'
import { formatDate } from '@/lib/date'
import { getResizeObserverCtor } from '@/lib/env'
import { observeViewportResize } from '@/lib/overlay-layer'
import { useLocale } from '@/composables/useLocale'
import { useDatePicker } from '@/composables/useDatePicker'
import PopoverContent from '../popover/PopoverContent.vue'
import { focusCalendarPanel } from './calendar-focus'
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

const trigger = useTemplateRef<InstanceType<typeof DatePickerTrigger>>('trigger')
const triggerRef = computed(() => trigger.value?.element)
const prioritizePanel = ref(false)
// 保留日历表头、日期行、时间选择与底部操作的最小空间。
const MIN_PANEL_HEIGHT_REM = 20

watch([open, triggerRef], ([visible, trigger], _, onCleanup) => {
    const view = trigger?.ownerDocument.defaultView
    if (!visible || !trigger || !view) return
    const measure = () => {
        const root = trigger.ownerDocument.documentElement
        const rem = Number.parseFloat(view.getComputedStyle(root).fontSize)
        const height = view.visualViewport?.height ?? view.innerHeight
        // 以触发器居中时的单侧可用高度判断是否需要让浮层覆盖触发器。
        prioritizePanel.value = (height - trigger.offsetHeight) / 2 < MIN_PANEL_HEIGHT_REM * rem
    }
    measure()
    const stopResize = observeViewportResize(trigger, measure)
    const ResizeObserver = getResizeObserverCtor()
    const observer = ResizeObserver && new ResizeObserver(measure)
    observer?.observe(trigger)
    onCleanup(() => {
        stopResize()
        observer?.disconnect()
    })
}, { flush: 'post' })

defineExpose({ open })
</script>

<template>
    <PopoverRoot v-model:open="open">
        <input v-if="hiddenInputValue !== undefined" type="hidden" :name="name" :value="hiddenInputValue" :disabled="disabled">
        <DatePickerTrigger
            ref="trigger"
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
        <PopoverContent
            class="w-auto p-0 border-none shadow-none bg-transparent overflow-visible"
            align="start"
            :prioritize-position="prioritizePanel"
            :title="resolvedPanelAriaLabel"
            :aria-labelledby="resolvedAriaLabelledby"
            @open-auto-focus="focusCalendarPanel"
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
        </PopoverContent>
    </PopoverRoot>
</template>
