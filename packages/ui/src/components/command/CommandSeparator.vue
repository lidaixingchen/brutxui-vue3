<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { cn } from '@/lib/utils'

interface CommandSeparatorProps {
    class?: ClassValue
}

const props = defineProps<CommandSeparatorProps>()

const classes = computed(() =>
    cn(
        '-mx-1 my-2 h-[3px] bg-brutal-fg border-0',
        // 每个可见分组保留其后的分隔线，直到后面没有可见分组。
        '[[data-command-group=filtered]+&]:hidden',
        '[&:has(+[data-command-group=filtered]):not(:has(~[data-command-group=visible]))]:hidden',
        props.class,
    )
)
</script>

<template>
    <hr
        :class="classes"
        v-bind="{ 'data-slot': 'command-separator' }"
        aria-hidden="true"
    >
</template>
