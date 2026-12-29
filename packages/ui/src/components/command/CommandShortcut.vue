<script setup lang="ts">
import { computed } from 'vue'
import type { ClassValue } from 'clsx'
import { cn } from '@/lib/utils'

interface CommandShortcutProps {
    class?: ClassValue
}

const props = defineProps<CommandShortcutProps>()

const classes = computed(() =>
    cn(
        'ms-auto inline-flex min-w-0 max-w-full items-center text-xs font-black tracking-wider',
        'px-2 py-1 wrap-anywhere [unicode-bidi:plaintext] @max-3xs/command:px-0',
        'bg-transparent border-3 border-transparent',
        'text-current',
        props.class
    )
)
</script>

<template>
    <span :class="classes" v-bind="{ 'data-slot': 'command-shortcut' }">
        <slot />
    </span>
</template>
