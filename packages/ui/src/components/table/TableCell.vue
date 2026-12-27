<script setup lang="ts">
import { computed, type TdHTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'
import { tableCellVariants } from './table-variants'

interface TableCellProps extends /* @vue-ignore */ Pick<TdHTMLAttributes, 'colspan' | 'rowspan' | 'headers' | 'id'> {
    class?: string
}

const props = defineProps<TableCellProps>()

const classes = computed(() =>
    cn(tableCellVariants(), props.class)
)
</script>

<template>
    <td :class="classes">
        <slot />
    </td>
</template>
