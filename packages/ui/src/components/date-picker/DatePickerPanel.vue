<script setup lang="ts">
import { computed } from 'vue'
import { pickerPanelAttrs, type PickerPanelAttributes } from '@/lib/selection-panel-name'
import { cn } from '@/lib/utils'
import { calendarDayProps } from '@/lib/calendar-day-variants'
import { useLocale } from '@/composables/useLocale'
import {
    datePickerCalendarClasses,
    datePickerCalendarColumnClasses,
    datePickerCalendarPanelVariants,
} from './date-picker-variants'
import { type DatePickerShortcut } from './types'
import DatePickerShortcuts from './DatePickerShortcuts.vue'
import DatePickerPanelFooter from './DatePickerPanelFooter.vue'
import { useCalendarDayEvents } from './calendar-day-events'
import { CalendarComponent } from './calendar-component'
import './panel-styles.css'

interface DatePickerPanelProps extends /* @vue-ignore */ PickerPanelAttributes {
    modelValue?: Date | null
    minDate?: Date
    maxDate?: Date
    shortcuts?: DatePickerShortcut[]
    clearable?: boolean
    ariaLabel?: string
}

const props = withDefaults(defineProps<DatePickerPanelProps>(), {
    modelValue: null,
    minDate: undefined,
    maxDate: undefined,
    shortcuts: () => [],
    clearable: true,
    ariaLabel: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: Date | null]
    confirm: [value: Date | null]
    clear: []
}>()

const { t } = useLocale()
const { dayListeners, fromDayEvent } = useCalendarDayEvents()
const onCalendarUpdate = fromDayEvent(handleUpdate)

const resolvedAriaLabel = computed(() => props.ariaLabel ?? t('datePicker.placeholder'))
const resolvedClearLabel = computed(() => t('datePicker.clear'))
const resolvedConfirmLabel = computed(() => t('datePicker.confirm'))

const panelClasses = computed(() => cn(datePickerCalendarPanelVariants()))

// v-calendar first-day-of-week 取值 1-7（1=周日，2=周一）：
// 此处 2 与 WeekPicker 默认 weekStartsOn=1（周一）语义一致
const V_CALENDAR_FIRST_DAY_OF_WEEK = 2

function handleUpdate(value: Date | null) {
    if (value instanceof Date) {
        emit('update:modelValue', value)
    } else if (value === null) {
        emit('update:modelValue', null)
    }
}

function handleConfirm() {
    emit('confirm', props.modelValue)
}

function handleClear() {
    emit('clear')
    emit('update:modelValue', null)
}

const selectAttribute = computed(() => ({
    highlight: {
        class: 'brutal-selected',
        contentClass: 'brutal-selected-content',
    },
}))
</script>

<template>
    <div :class="panelClasses" v-bind="pickerPanelAttrs($attrs, resolvedAriaLabel)">
        <DatePickerShortcuts
            v-if="shortcuts.length"
            :shortcuts="shortcuts"
            :model-value="modelValue"
            :min-date="minDate"
            :max-date="maxDate"
            @select="handleUpdate"
        />

        <div :class="datePickerCalendarColumnClasses">
            <div :class="datePickerCalendarClasses">
                <CalendarComponent
                    :model-value="modelValue"
                    mode="date"
                    :min-date="minDate"
                    :max-date="maxDate"
                    :select-attribute="selectAttribute"
                    trim-weeks
                    :first-day-of-week="V_CALENDAR_FIRST_DAY_OF_WEEK"
                    :popover="false"
                    @update:model-value="onCalendarUpdate"
                >
                    <template #day-content="{ day, dayProps, dayEvents }">
                        <div
                            v-bind="calendarDayProps(day, dayProps)"
                            v-on="dayListeners(dayEvents)"
                        >
                            {{ day.label }}
                        </div>
                    </template>
                </CalendarComponent>
            </div>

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
