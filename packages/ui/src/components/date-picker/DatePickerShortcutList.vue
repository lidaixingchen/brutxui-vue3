<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { formatDate } from '@/lib/date'
import Button from '../button/Button.vue'
import { useLocale } from '@/composables/useLocale'
import { focusAvailableDate } from '../calendar/calendar-focus'
import { datePickerShortcutListVariants, datePickerShortcutSidebarVariants, datePickerShortcutVariants } from './date-picker-variants'

interface ShortcutOption {
    label: string
    disabled: boolean
    selected: boolean
    select: () => boolean
}

const props = defineProps<{
    items: ShortcutOption[]
    minDate?: Date
    maxDate?: Date
}>()

const { t } = useLocale()
const statusId = useId()
const list = useTemplateRef<HTMLDivElement>('list')
const focusedIndex = ref<number>()
const rejectedIndex = ref<number>()

const listClasses = datePickerShortcutListVariants()
const options = computed(() => props.items.map((item, index) => ({
    ...item, index, class: datePickerShortcutVariants({ active: item.selected }),
})))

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

watch([() => props.items, () => props.minDate, () => props.maxDate], () => {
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
    if (tabStop.value !== undefined) {
        focusOption(tabStop.value)
    } else {
        const panel = element.closest<HTMLElement>('[role="dialog"]')
        if (panel) focusAvailableDate(panel)
    }
})

function selectShortcut(index: number) {
    rejectedIndex.value = props.items[index].select() ? undefined : index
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
            :class="listClasses"
            @focusout="handleFocusOut"
        >
            <Button
                v-for="option in options"
                :key="option.index"
                variant="ghost"
                size="sm"
                type="button"
                role="option"
                :aria-selected="option.selected"
                :aria-describedby="rejectedIndex === option.index ? statusId : undefined"
                :disabled="option.disabled"
                :tabindex="option.index === tabStop ? 0 : -1"
                :class="option.class"
                @focus="focusedIndex = option.index"
                @keydown="handleKeydown($event, option.index)"
                @click="selectShortcut(option.index)"
            >
                {{ option.label }}
            </Button>
        </div>
        <div :id="statusId" role="status" class="shrink-0 text-xs text-brutal-destructive">
            <div v-if="rejectedIndex !== undefined" class="px-2 pb-2">
                {{ t('datePicker.rangeLabel') }} · {{ rangeDescription }}
            </div>
        </div>
    </div>
</template>
