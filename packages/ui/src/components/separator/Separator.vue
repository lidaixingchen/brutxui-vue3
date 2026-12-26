<script setup lang="ts">
import { computed, h } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { withSlotContent } from '@/lib/slot-utils'
import { Separator as SeparatorPrimitive } from 'reka-ui'
import { separatorVariants, separatorLineVariants } from './separator-variants'

type SeparatorVariantProps = VariantProps<typeof separatorVariants>

interface SeparatorProps {
    variant?: NonNullable<SeparatorVariantProps['variant']>
    size?: NonNullable<SeparatorVariantProps['size']>
    orientation?: NonNullable<SeparatorVariantProps['orientation']>
    decorative?: boolean
    class?: string
}

const props = withDefaults(defineProps<SeparatorProps>(), {
    variant: 'default',
    size: 'default',
    orientation: 'horizontal',
    decorative: true,
    class: undefined,
})

const classes = computed(() =>
    cn(separatorVariants({ variant: props.variant, size: props.size, orientation: props.orientation }), props.class)
)

// 文字分隔线模式下，props.class 应用到线条上而非 wrapper，
// 与非文字模式下 props.class 应用到分隔线元素上的行为保持一致
const lineClasses = computed(() =>
    cn(separatorLineVariants({ variant: props.variant, size: props.size }), props.class)
)

const SeparatorContent = withSlotContent(({ nodes, present, attrs }) => {
    const labelled = props.orientation === 'horizontal' && present
    const line = () => h('div', { class: lineClasses.value, 'aria-hidden': true })
    return h(SeparatorPrimitive, {
        orientation: props.orientation,
        decorative: props.decorative,
        class: labelled ? 'flex w-full min-w-0 items-center gap-3' : classes.value,
        ...(labelled && !props.decorative && { 'aria-orientation': 'horizontal' }),
        ...attrs,
    }, () => labelled
        ? [
              line(),
              h('span', { class: 'min-w-0 max-w-2/3 text-center wrap-anywhere' }, nodes),
              line(),
          ]
        : nodes)
})
</script>

<template>
    <SeparatorContent><slot /></SeparatorContent>
</template>
