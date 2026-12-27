<script setup lang="ts">
import { inject, computed } from 'vue'
import { cn } from '@/lib/utils'
import { timelineOrientationKey } from './timeline-key'

interface TimelineSeparatorProps {
    class?: string
}

const props = withDefaults(defineProps<TimelineSeparatorProps>(), {
    class: undefined,
})

const orientation = inject(timelineOrientationKey, computed(() => 'vertical' as const))
const isVertical = computed(() => orientation.value !== 'horizontal')

const classes = computed(() =>
    cn(
        'relative flex items-center shrink-0',
        isVertical.value ? 'min-w-11 flex-col' : 'min-h-8 flex-row w-full justify-center',
        props.class
    )
)
</script>

<template>
    <div :class="classes" v-bind="{ 'data-timeline-separator': '' }">
        <slot />
    </div>
</template>
