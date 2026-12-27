<script setup lang="ts">
import { computed, type HTMLAttributes } from 'vue'
import type { ElementLabelAttributes } from '@/lib/field-attributes'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { ProgressRoot, ProgressIndicator } from 'reka-ui'
import { progressRootVariants, progressIndicatorVariants } from './progress-variants'

type ProgressRootVariantProps = VariantProps<typeof progressRootVariants>
type ProgressIndicatorVariantProps = VariantProps<typeof progressIndicatorVariants>

interface ProgressProps extends /* @vue-ignore */ ElementLabelAttributes {
    class?: string
    modelValue?: number
    max?: number
    size?: NonNullable<ProgressRootVariantProps['size']>
    variant?: NonNullable<ProgressIndicatorVariantProps['variant']>
    /** 填充纹理：LED 分段 / 警戒斜纹动画 */
    pattern?: NonNullable<ProgressIndicatorVariantProps['pattern']>
    indeterminate?: boolean
    showLabel?: boolean
}

const props = withDefaults(defineProps<ProgressProps>(), {
    class: undefined,
    modelValue: 0,
    max: 100,
    size: 'default',
    variant: 'default',
    pattern: 'none',
    indeterminate: false,
    showLabel: false,
})

const classes = computed(() =>
    cn(
        progressRootVariants({
            size: props.size,
            showLabel: props.showLabel && !props.indeterminate,
        }),
        props.class,
    )
)

const indicatorClasses = computed(() =>
    cn(
        // indeterminate 滑轨动画与 hazard 纹理平移动画同层互斥（transform 与 background-position
        // 的 animation 属性互相覆盖），滑轨优先：indeterminate 时不应用纹理 pattern
        progressIndicatorVariants({
            variant: props.variant,
            pattern: props.indeterminate ? 'none' : props.pattern,
        }),
        props.indeterminate && 'w-1/2 animate-indeterminate',
    )
)

const indicatorStyle = computed(() => {
    if (props.indeterminate) return undefined
    return { insetInlineStart: `${percentage.value - 100}%` }
})

const sanitizedMax = computed(() =>
    typeof props.max === 'number' && Number.isFinite(props.max) && props.max > 0 ? props.max : 100
)

const sanitizedValue = computed(() => {
    const value = typeof props.modelValue === 'number' && Number.isFinite(props.modelValue) ? props.modelValue : 0
    return Math.min(sanitizedMax.value, Math.max(0, value))
})

const percentage = computed(() => {
    const raw = (sanitizedValue.value / sanitizedMax.value) * 100
    return Math.min(100, Math.max(0, raw))
})

const rootModelValue = computed(() => props.indeterminate ? null : sanitizedValue.value)

const indicatorAttrs = { 'aria-hidden': true } satisfies HTMLAttributes
const label = computed(() => props.showLabel && !props.indeterminate ? `${Math.round(percentage.value)}%` : undefined)
const getValueText = () => label.value

const labelClasses = computed(() =>
    cn('absolute inset-0 flex items-center justify-center pointer-events-none')
)

const labelContentClasses = computed(() =>
    cn('inline-flex items-center rounded-brutal bg-brutal-bg px-1 text-xs leading-none font-bold text-brutal-fg')
)
</script>

<template>
    <ProgressRoot
        :class="classes"
        :model-value="rootModelValue"
        :max="sanitizedMax"
        :get-value-text="getValueText"
    >
        <ProgressIndicator
            :class="indicatorClasses"
            :style="indicatorStyle"
            v-bind="indicatorAttrs"
        />
        <span v-if="label" :class="labelClasses">
            <span :class="labelContentClasses">{{ label }}</span>
        </span>
    </ProgressRoot>
</template>
