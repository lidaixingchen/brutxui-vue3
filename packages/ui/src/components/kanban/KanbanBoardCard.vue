<script setup lang="ts">
import { computed, useId } from 'vue'
import { Move } from '@lucide/vue'
import { useLocale } from '@/composables/useLocale'
import { iconSizeVariants } from '@/lib/icon-size-variants'
import { cn } from '@/lib/utils'
import Button from '../button/Button.vue'
import { kanbanCardVariants } from './kanban-variants'
import type { KanbanCard } from './types'

const props = defineProps<{
    card: KanbanCard
    movable: boolean
    actionable: boolean
    dragging: boolean
    grabbed: boolean
    draggable: boolean
    expanded: boolean
    hintId: string
    panelId: string
}>()

const emit = defineEmits<{
    activate: [event: MouseEvent]
    move: [event: MouseEvent]
    keydown: [event: KeyboardEvent]
    dragstart: [event: DragEvent]
    dragend: []
}>()

const { t } = useLocale()
const descriptionId = useId()
const tagsId = useId()
const description = computed(() => [
    props.card.description && descriptionId,
    props.card.tags?.length && tagsId,
    props.movable && props.hintId,
].filter(Boolean).join(' ') || undefined)
const iconClasses = computed(() => iconSizeVariants({ size: 'sm' }))
const classes = computed(() => cn(kanbanCardVariants({
    dragging: props.dragging,
    movable: props.movable,
    actionable: props.actionable,
    expanded: props.expanded,
})))
</script>

<template>
    <div class="relative min-w-0">
        <div
            v-bind="{ 'data-card-id': card.id }"
            :class="classes"
            :tabindex="actionable || movable ? 0 : -1"
            :role="actionable || movable ? 'button' : 'group'"
            :aria-label="card.title"
            :aria-describedby="description"
            :aria-expanded="!actionable && movable ? expanded : undefined"
            :aria-controls="!actionable && expanded ? panelId : undefined"
            :aria-grabbed="grabbed ? 'true' : undefined"
            :draggable="draggable"
            @dragstart="emit('dragstart', $event)"
            @dragend="emit('dragend')"
            @click="emit('activate', $event)"
            @keydown="emit('keydown', $event)"
        >
            <div class="flex min-w-0 items-start gap-1">
                <p class="min-w-0 flex-1 wrap-anywhere font-bold text-sm">
                    <span
                        v-if="card.color"
                        v-bind="{ 'data-slot': 'kanban-card-color' }"
                        aria-hidden="true"
                        class="me-1 inline-block size-3 rounded-brutal border-3 border-brutal"
                        :style="{ background: card.color }"
                    />
                    {{ card.title }}
                </p>
                <Move v-if="movable && !actionable" :class="iconClasses" aria-hidden="true" />
                <span v-if="movable && actionable" class="size-7 shrink-0" aria-hidden="true" />
            </div>
            <p v-if="card.description" :id="descriptionId" class="min-w-0 wrap-anywhere text-xs mt-1">
                {{ card.description }}
            </p>
            <div v-if="card.tags?.length" :id="tagsId" class="flex flex-wrap gap-1 mt-2">
                <span
                    v-for="(tag, tagIndex) in card.tags"
                    :key="tagIndex"
                    class="min-w-0 wrap-anywhere text-xs font-bold px-1.5 py-0.5 border-3 border-brutal rounded-brutal bg-brutal-accent text-brutal-accent-foreground"
                >
                    {{ tag }}
                </span>
            </div>
        </div>
        <Button
            v-if="actionable && movable"
            v-bind="{ 'data-slot': 'kanban-card-actions' }"
            size="icon"
            :variant="expanded ? 'accent' : 'ghost'"
            class="absolute end-1 top-1 size-8"
            :aria-label="t('kanban.moveCard', { card: card.title })"
            :aria-expanded="expanded"
            :aria-controls="expanded ? panelId : undefined"
            @click="emit('move', $event)"
        >
            <Move :class="iconClasses" aria-hidden="true" />
        </Button>
    </div>
</template>
