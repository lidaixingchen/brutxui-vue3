<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { cn } from '@/lib/utils'
import { descriptionsBorderKey, descriptionsDirectionKey } from './descriptions-key'
import { normalizeDescriptionColumns } from './descriptions-layout'
import { descriptionItemVariants, descriptionLabelVariants, descriptionValueVariants } from './descriptions-variants'

interface DescriptionsItemProps {
    /** 标签 */
    label: string
    /** 跨列数 */
    span?: number
    /** 横向排列时的标签宽度 */
    labelWidth?: string | number
    class?: string
}

const props = withDefaults(defineProps<DescriptionsItemProps>(), {
    span: 1,
    labelWidth: undefined,
    class: undefined,
})

const border = inject(descriptionsBorderKey, ref(false))
const direction = inject(descriptionsDirectionKey, ref('horizontal'))
const span = computed(() => normalizeDescriptionColumns(props.span))
const labelStyle = computed(() => {
    if (direction.value !== 'horizontal' || props.labelWidth === undefined || props.labelWidth === '') return undefined
    const width = typeof props.labelWidth === 'number' ? `${props.labelWidth}px` : props.labelWidth
    return { width }
})

const itemClasses = computed(() => cn(
    descriptionItemVariants({ border: border.value, direction: direction.value }),
    props.class,
))
const labelClasses = computed(() => descriptionLabelVariants({
    border: border.value,
    direction: direction.value,
}))
const valueClasses = computed(() => descriptionValueVariants({ border: border.value, direction: direction.value }))
</script>

<template>
    <div :class="itemClasses" :style="{ flexGrow: span, '--descriptions-span': span }">
        <dt :class="labelClasses" :style="labelStyle">
            <slot name="label">{{ label }}</slot>
        </dt>
        <dd :class="valueClasses">
            <slot />
        </dd>
    </div>
</template>

<style scoped>
/* 每列包含尾部间隙。跨列时只扣除最后一个间隙，剩余宽度按跨度分配。 */
.description-item {
    --descriptions-track: max((100% + var(--descriptions-gap)) / var(--descriptions-columns), var(--descriptions-min) + var(--descriptions-gap));
    flex-basis: min(100%, var(--descriptions-track) * var(--descriptions-span) - var(--descriptions-gap));
}
</style>
