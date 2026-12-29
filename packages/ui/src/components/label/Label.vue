<script setup lang="ts">
import { computed, useId } from 'vue'
import { Asterisk } from '@lucide/vue'
import { type VariantProps } from 'class-variance-authority'
import type { NativeElementAttributes, TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { Label as LabelRoot } from 'reka-ui'
import { labelVariants } from './label-variants'

type LabelVariantProps = VariantProps<typeof labelVariants>

interface LabelProps extends /* @vue-ignore */ TextElementAttributes {
    variant?: NonNullable<LabelVariantProps['variant']>
    size?: NonNullable<LabelVariantProps['size']>
    required?: boolean
    disabled?: boolean
    for?: string
    class?: string
}

// 必填语义由关联控件承担（原生 required / aria-required）：
// label 角色不支持 aria-required，读屏会忽略；此处仅渲染视觉星号（aria-hidden）
// for/class 的 undefined 默认值为 vue/require-default-prop 规则要求，与全库约定一致
const props = withDefaults(defineProps<LabelProps>(), {
    variant: 'default',
    size: 'default',
    required: false,
    disabled: false,
    for: undefined,
    class: undefined,
})

const labelId = `brutx-label-${useId()}`
const classes = computed(() =>
    cn(
        labelVariants({ variant: props.variant, size: props.size, disabled: props.disabled }),
        props.class,
    )
)
const requiredIndicatorClasses = computed(() =>
    cn(brutalDestructiveTextClasses, 'ms-0.5 inline-block size-[1em] shrink-0 align-text-top stroke-3')
)

const labelAttrs = computed(() => ({
    id: props.for ? labelId : undefined,
    'aria-disabled': props.disabled ? 'true' : undefined,
} satisfies NativeElementAttributes))
</script>

<template>
    <LabelRoot v-bind="labelAttrs" :class="classes" :for="props.for">
        <slot />
        <Asterisk
            v-if="required"
            v-bind="{ 'data-slot': 'label-required' }"
            :class="requiredIndicatorClasses"
            aria-hidden="true"
        />
    </LabelRoot>
</template>
