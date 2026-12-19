<script setup lang="ts">
import { computed } from 'vue'
import { getWeekStartDate } from '@/lib/date'
import { isDateWithinBounds, resolveShortcutValue } from './date-picker-utils'
import DatePickerShortcutList from './DatePickerShortcutList.vue'
import type { DatePickerShortcut } from './types'

const props = defineProps<{
    shortcuts: DatePickerShortcut[]
    modelValue: Date | null
    weekStartsOn?: 0 | 1
    minDate?: Date
    maxDate?: Date
}>()

const emit = defineEmits<{ select: [value: Date] }>()

function selectionDay(value: Date) {
    return (props.weekStartsOn === undefined ? value : getWeekStartDate(value, props.weekStartsOn)).toDateString()
}

function withinBounds(value: Date) {
    return isDateWithinBounds(value, props.minDate, props.maxDate)
}

function selectShortcut(shortcut: DatePickerShortcut) {
    const value = resolveShortcutValue(shortcut)
    if (!withinBounds(value)) return false
    emit('select', value)
    return true
}

const items = computed(() => props.shortcuts.map(shortcut => {
    const value = typeof shortcut.value === 'function'
        ? props.modelValue && resolveShortcutValue(shortcut)
        : shortcut.value
    const disabled = typeof shortcut.value !== 'function' && !withinBounds(shortcut.value)
    return {
        label: shortcut.label,
        disabled,
        selected: !disabled && !!value && !!props.modelValue && selectionDay(value) === selectionDay(props.modelValue),
        select: () => selectShortcut(shortcut),
    }
}))
</script>

<template>
    <DatePickerShortcutList :items="items" :min-date="minDate" :max-date="maxDate" />
</template>
