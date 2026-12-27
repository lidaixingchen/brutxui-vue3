<script setup lang="ts">
import { computed, type ThHTMLAttributes } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { tableHeadVariants } from './table-variants'

type TableHeadVariantProps = VariantProps<typeof tableHeadVariants>

interface TableHeadProps extends /* @vue-ignore */ Pick<ThHTMLAttributes, 'colspan' | 'rowspan' | 'headers' | 'id' | 'scope' | 'abbr'> {
    variant?: NonNullable<TableHeadVariantProps['variant']>
    class?: string
}

const props = withDefaults(defineProps<TableHeadProps>(), {
    variant: undefined,
    class: undefined,
})

const classes = computed(() =>
    cn(tableHeadVariants({ variant: props.variant }), props.class)
)
</script>

<template>
    <th :class="classes" scope="col">
        <slot />
    </th>
</template>
