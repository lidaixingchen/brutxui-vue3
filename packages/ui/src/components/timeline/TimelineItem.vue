<script setup lang="ts">
import { inject, computed, type HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import { timelineItemVariants } from './timeline-variants'
import { timelineOrientationKey, timelineAlternateKey } from './timeline-key'

interface TimelineItemProps extends /* @vue-ignore */ Pick<HTMLAttributes, 'id' | 'aria-current'> {
    index?: number
    class?: string
}

const props = withDefaults(defineProps<TimelineItemProps>(), {
    index: undefined,
    class: undefined,
})

const orientation = inject(timelineOrientationKey, computed(() => 'vertical' as const))
const alternate = inject(timelineAlternateKey, computed(() => false))

const classes = computed(() => {
    const start = props.index !== undefined && props.index % 2 === 0
    return cn(timelineItemVariants({
        orientation: orientation.value,
        alternate: alternate.value,
        side: alternate.value ? (start ? 'start' : 'end') : undefined,
    }), props.class)
})
</script>

<template>
    <div :class="classes" role="listitem">
        <slot />
    </div>
</template>
