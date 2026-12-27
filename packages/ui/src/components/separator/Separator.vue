<script setup lang="ts">
import { computed, h, useId } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import type { LabelledContentAttributes } from '@/lib/field-attributes'
import { cn } from '@/lib/utils'
import { withSlotContent } from '@/lib/slot-utils'
import { Separator as SeparatorPrimitive } from 'reka-ui'
import { separatorVariants, separatorLineVariants, labelledSeparatorVariants, separatorLabelVariants } from './separator-variants'

type SeparatorVariantProps = VariantProps<typeof separatorVariants>

interface SeparatorProps extends /* @vue-ignore */ LabelledContentAttributes {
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

const labelId = useId()
const stroke = computed(() => ({
    variant: props.variant,
    size: props.size,
    orientation: props.orientation,
}))
const classes = computed(() => cn(separatorVariants(stroke.value), props.class))
const lineClasses = computed(() => cn(separatorLineVariants(stroke.value), props.class))
const frameClasses = computed(() => labelledSeparatorVariants({ orientation: props.orientation }))
const labelClasses = computed(() => separatorLabelVariants({ orientation: props.orientation }))

const SeparatorContent = withSlotContent(({ nodes, present, attrs }) => {
    const semanticLabel = present && !props.decorative
    const useSlotName = semanticLabel && !attrs['aria-label'] && !attrs['aria-labelledby']
    const line = () => h('div', { class: lineClasses.value, 'aria-hidden': true })
    return h(SeparatorPrimitive, {
        ...attrs,
        orientation: props.orientation,
        decorative: props.decorative,
        class: present ? frameClasses.value : classes.value,
        ...(semanticLabel && { 'aria-orientation': props.orientation }),
        ...(useSlotName && { 'aria-labelledby': labelId }),
    }, () => present
        ? [
              line(),
              h('span', { class: labelClasses.value, id: useSlotName ? labelId : undefined }, nodes),
              line(),
          ]
        : nodes)
})
</script>

<template>
    <SeparatorContent><slot /></SeparatorContent>
</template>
