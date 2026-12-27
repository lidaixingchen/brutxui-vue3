<script setup lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { calendarGridCellVariants } from './calendar-grid-variants'

interface GridOption {
    value: number
    label: string | number
    selected: boolean
    disabled: boolean
    ariaLabel?: string
}

const props = defineProps<{
    label: string
    month?: boolean
    options: GridOption[]
}>()

const emit = defineEmits<{
    select: [value: number]
}>()

const COLUMNS = 4
const grid = useTemplateRef<HTMLDivElement>('grid')
const focusedValue = ref<number>()
const cells = computed(() => props.options.map(option => ({
    ...option,
    class: cn(calendarGridCellVariants({
        month: props.month,
        selected: option.selected,
        disabled: option.disabled,
    }), FOCUS_RING_CLASSES),
})))
const rows = computed(() =>
    Array.from({ length: Math.ceil(props.options.length / COLUMNS) }, (_, index) =>
        cells.value.slice(index * COLUMNS, (index + 1) * COLUMNS),
    ),
)
const tabStop = computed(() => {
    const enabled = props.options.filter(option => !option.disabled)
    return enabled.find(option => option.value === focusedValue.value)?.value
        ?? enabled.find(option => option.selected)?.value
        ?? enabled[0]?.value
})

function focusOption(index: number) {
    grid.value?.querySelectorAll<HTMLButtonElement>('[role="gridcell"]')[index]?.focus()
}

function focusOut(event: FocusEvent) {
    if (event.relatedTarget instanceof Node && grid.value?.contains(event.relatedTarget)) return
    focusedValue.value = undefined
}

watch(() => props.options, async () => {
    const element = grid.value
    const focused = element?.ownerDocument.activeElement
    if (!focused || !element?.contains(focused)) return
    const value = focusedValue.value
    await nextTick()

    // 恢复翻页后随行替换的焦点，前提是焦点仍由当前网格持有。
    const { activeElement, body } = element.ownerDocument
    if (!element.isConnected || activeElement !== body || focused.isConnected && !focused.matches(':disabled')) return
    const index = props.options.findIndex(option => !option.disabled && option.value === value)
    focusOption(index >= 0 ? index : props.options.findIndex(option => option.value === tabStop.value))
})

function handleKeydown(event: KeyboardEvent, index: number) {
    if (event.altKey || event.metaKey || event.shiftKey) return
    let target: number
    let step: number
    let first = 0
    let last = props.options.length - 1
    switch (event.key) {
        case 'ArrowLeft':
        case 'ArrowRight': {
            const cell = event.currentTarget as HTMLButtonElement
            const rtl = cell.ownerDocument.defaultView?.getComputedStyle(cell).direction === 'rtl'
            step = (event.key === 'ArrowRight') !== rtl ? 1 : -1
            target = index + step
            break
        }
        case 'ArrowUp':
        case 'ArrowDown':
            step = event.key === 'ArrowUp' ? -COLUMNS : COLUMNS
            target = index + step
            break
        case 'Home':
        case 'End':
            if (!event.ctrlKey) {
                first = Math.floor(index / COLUMNS) * COLUMNS
                last = Math.min(first + COLUMNS - 1, last)
            }
            step = event.key === 'Home' ? 1 : -1
            target = step > 0 ? first : last
            break
        default:
            return
    }
    event.preventDefault()
    while (target >= first && target <= last) {
        if (!props.options[target].disabled) {
            focusOption(target)
            return
        }
        target += step
    }
}
</script>

<template>
    <div ref="grid" role="grid" :aria-label="label" class="grid gap-1 p-2 bg-brutal-bg" @focusout="focusOut">
        <div v-for="(row, rowIndex) in rows" :key="rowIndex" role="row" class="grid grid-cols-4 gap-1">
            <button
                v-for="(option, columnIndex) in row"
                :key="option.value"
                type="button"
                role="gridcell"
                :aria-selected="option.selected"
                :aria-label="option.ariaLabel"
                :disabled="option.disabled"
                :tabindex="option.value === tabStop ? 0 : -1"
                :class="option.class"
                @focus="focusedValue = option.value"
                @keydown="handleKeydown($event, rowIndex * COLUMNS + columnIndex)"
                @click="emit('select', option.value)"
            >
                {{ option.label }}
            </button>
        </div>
    </div>
</template>
