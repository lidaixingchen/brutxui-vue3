<script setup lang="ts">
import { computed } from 'vue'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'

interface CardContentProps extends /* @vue-ignore */ TextElementAttributes {
    class?: string
}

const props = defineProps<CardContentProps>()

const classes = computed(() => cn(props.class))
</script>

<template>
    <div :class="classes">
        <slot />
    </div>
</template>
