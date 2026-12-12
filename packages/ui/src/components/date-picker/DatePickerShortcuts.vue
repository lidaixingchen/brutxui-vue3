<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { formatDate } from '@/lib/date'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { isDateWithinBounds, resolveShortcutValue } from './date-picker-utils'
import { datePickerShortcutSidebarVariants, datePickerShortcutVariants } from './date-picker-variants'
import type { DatePickerShortcut } from './types'

const props = defineProps<{
    shortcuts: DatePickerShortcut[]
    modelValue: Date | null
    minDate?: Date
    maxDate?: Date
}>()

const emit = defineEmits<{ select: [value: Date] }>()

const { t } = useLocale()
const statusId = useId()
const list = useTemplateRef<HTMLDivElement>('list')
const focusedIndex = ref<number>()
const rejectedIndex = ref<number>()

const options = computed(() => props.shortcuts.map((shortcut, index) => {
    const value = typeof shortcut.value === 'function'
        ? props.modelValue && resolveShortcutValue(shortcut)
        : shortcut.value
    const disabled = typeof shortcut.value !== 'function' && !withinBounds(shortcut.value)
    const selected = !disabled && !!value && value.toDateString() === props.modelValue?.toDateString()
    return {
        index, shortcut, disabled, selected,
        class: cn(
            datePickerShortcutVariants({ active: selected }),
            FOCUS_RING_CLASSES,
            'disabled:pointer-events-none disabled:opacity-50',
        ),
    }
}))

const enabledOptions = computed(() => options.value.filter(option => !option.disabled))
const tabStop = computed(() =>
    (enabledOptions.value.find(option => option.index === focusedIndex.value)
        ?? enabledOptions.value.find(option => option.selected)
        ?? enabledOptions.value[0])?.index,
)
const sidebarClasses = datePickerShortcutSidebarVariants()
const rangeDescription = computed(() => {
    const bounds = [
        [t('datePicker.startPlaceholder'), props.minDate],
        [t('datePicker.endPlaceholder'), props.maxDate],
    ] as const
    return bounds.flatMap(([label, value]) => value ? [`${label} ${formatDate(value, 'YYYY-MM-DD')}`] : [])
        .join(' · ')
})

watch([() => props.shortcuts, () => props.minDate, () => props.maxDate], () => {
    rejectedIndex.value = undefined
})

watch(enabledOptions, async (enabled) => {
    const element = list.value
    const focused = element?.ownerDocument.activeElement
    const index = focusedIndex.value
    if (!element || !focused || !element.contains(focused) || index === undefined) return
    if (enabled.some(option => option.index === index)) return

    await nextTick()
    const { activeElement, body } = element.ownerDocument
    if (!element.isConnected || (activeElement !== focused && activeElement !== body)) return
    focusOption(tabStop.value)
})

function withinBounds(value: Date): boolean {
    return isDateWithinBounds(value, props.minDate, props.maxDate)
}

function selectShortcut(shortcut: DatePickerShortcut, index: number) {
    const value = resolveShortcutValue(shortcut)
    if (!withinBounds(value)) {
        rejectedIndex.value = index
        return
    }
    rejectedIndex.value = undefined
    emit('select', value)
}

function handleFocusOut(event: FocusEvent) {
    const list = event.currentTarget as HTMLElement
    if (event.relatedTarget instanceof Node && list.contains(event.relatedTarget)) return
    focusedIndex.value = undefined
}

function focusOption(index: number | undefined) {
    if (index === undefined) return
    list.value?.querySelectorAll<HTMLButtonElement>('[role="option"]')[index]?.focus()
}

function handleKeydown(event: KeyboardEvent, index: number) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const button = event.currentTarget as HTMLButtonElement
    const enabled = enabledOptions.value
    const current = enabled.findIndex(option => option.index === index)
    let target: number
    switch (event.key) {
        case 'Home':
            target = 0
            break
        case 'End':
            target = enabled.length - 1
            break
        case 'ArrowLeft':
        case 'ArrowRight': {
            const rtl = button.ownerDocument.defaultView?.getComputedStyle(button).direction === 'rtl'
            target = current + ((event.key === 'ArrowRight') !== rtl ? 1 : -1)
            break
        }
        case 'ArrowUp':
        case 'ArrowDown':
            target = current + (event.key === 'ArrowDown' ? 1 : -1)
            break
        default:
            return
    }
    event.preventDefault()
    focusOption(enabled[target]?.index)
}
</script>

<template>
    <div :class="sidebarClasses">
        <div
            ref="list"
            role="listbox"
            :aria-label="t('datePicker.shortcuts')"
            class="flex min-h-0 gap-1 overflow-x-auto overflow-y-hidden p-2 sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto"
            @focusout="handleFocusOut"
        >
            <button
                v-for="option in options"
                :key="option.index"
                type="button"
                role="option"
                :aria-selected="option.selected"
                :aria-describedby="rejectedIndex === option.index ? statusId : undefined"
                :disabled="option.disabled"
                :tabindex="option.index === tabStop ? 0 : -1"
                :class="option.class"
                @focus="focusedIndex = option.index"
                @keydown="handleKeydown($event, option.index)"
                @click="selectShortcut(option.shortcut, option.index)"
            >
                {{ option.shortcut.label }}
            </button>
        </div>
        <div :id="statusId" role="status" class="shrink-0 text-xs text-brutal-destructive">
            <div v-if="rejectedIndex !== undefined" class="px-2 pb-2">
                {{ t('datePicker.rangeLabel') }} · {{ rangeDescription }}
            </div>
        </div>
    </div>
</template>
