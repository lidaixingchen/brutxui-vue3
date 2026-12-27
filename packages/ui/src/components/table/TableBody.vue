<script setup lang="ts">
import { useReorderFocus } from '@/lib/control-focus'
import { useTemplateRef, computed } from 'vue'
import { cn } from '@/lib/utils'
import { tableBodyVariants } from './table-variants'

interface TableBodyProps {
    class?: string
}

const props = defineProps<TableBodyProps>()

const classes = computed(() =>
    cn(tableBodyVariants(), props.class)
)

useReorderFocus(useTemplateRef('rows'))
</script>

<template>
    <tbody ref="rows" :class="classes">
        <slot />
    </tbody>
</template>
