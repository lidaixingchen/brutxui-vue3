<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { cn } from '@/lib/utils'

interface CommandSeparatorProps {
    class?: ClassValue
}

const props = defineProps<CommandSeparatorProps>()

const classes = computed(() =>
    cn('-mx-1 my-2 h-[3px] bg-brutal-fg border-0', props.class)
)
</script>

<template>
    <hr
        :class="classes"
        data-slot="command-separator"
        aria-hidden="true"
    >
</template>
