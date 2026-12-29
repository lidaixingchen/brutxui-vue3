<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from '@lucide/vue'
import { useLocale } from '@/composables/useLocale'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { cn } from '@/lib/utils'
import Button from '../button/Button.vue'
import { KANBAN_MOVES_SLOT } from './useKanbanMovePanel'
import type { KanbanColumn } from './types'

const props = defineProps<{
    id: string
    label: string
    columns: KanbanColumn[]
    columnIndex: number
    cardIndex?: number
}>()

const emit = defineEmits<{
    move: [direction: -1 | 1, mode: 'in-column' | 'adjacent']
}>()

const { t } = useLocale()
const panel = ref<HTMLElement | null>(null)
const previous = computed(() => props.columns[props.columnIndex - 1])
const next = computed(() => props.columns[props.columnIndex + 1])
interface MoveAction {
    icon: typeof ArrowUp
    name: string
    step: -1 | 1
    mode: 'in-column' | 'adjacent'
}

const actions = computed(() => {
    const options: MoveAction[] = []
    const card = props.cardIndex
    if (card !== undefined) {
        const column = props.columns[props.columnIndex]
        if (card > 0) options.push({ icon: ArrowUp, name: t('kanban.moveUp'), step: -1, mode: 'in-column' })
        if (column && card < column.cards.length - 1) {
            options.push({ icon: ArrowDown, name: t('kanban.moveDown'), step: 1, mode: 'in-column' })
        }
    }
    if (previous.value) {
        options.push({
            icon: ArrowLeft,
            name: t(card === undefined ? 'kanban.moveBefore' : 'kanban.moveTo', { column: previous.value.title }),
            step: -1,
            mode: 'adjacent',
        })
    }
    if (next.value) {
        options.push({
            icon: ArrowRight,
            name: t(card === undefined ? 'kanban.moveAfter' : 'kanban.moveTo', { column: next.value.title }),
            step: 1,
            mode: 'adjacent',
        })
    }
    return options
})

const arrowClasses = computed(() => cn(iconSizeVariants({ size: 'sm' }), 'shrink-0 rtl:rotate-180'))
const verticalClasses = computed(() => cn(iconSizeVariants({ size: 'sm' }), 'shrink-0'))

onMounted(() => {
    const root = panel.value
    root?.querySelector('button')?.focus({ preventScroll: true })
    root?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
})
</script>

<template>
    <div
        :id="id"
        ref="panel"
        v-bind="{ 'data-slot': KANBAN_MOVES_SLOT }"
        role="group"
        :aria-label="label"
        class="flex min-w-0 flex-col gap-2"
    >
        <Button
            v-for="action in actions"
            :key="`${action.mode}-${action.step}`"
            size="sm"
            variant="outline"
            class="w-full justify-start gap-1 px-2 text-start text-xs"
            @click="emit('move', action.step, action.mode)"
        >
            <component :is="action.icon" :class="action.mode === 'adjacent' ? arrowClasses : verticalClasses" aria-hidden="true" />
            <span class="min-w-0 whitespace-normal wrap-anywhere">{{ action.name }}</span>
        </Button>
    </div>
</template>
