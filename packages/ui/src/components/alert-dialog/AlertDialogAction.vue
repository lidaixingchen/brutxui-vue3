<script setup lang="ts">
import { computed, type ButtonHTMLAttributes } from 'vue'
import type { ClassValue } from 'clsx'
import { AlertDialogAction as AlertDialogActionPrimitive, type PrimitiveProps, useForwardProps } from 'reka-ui'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { buttonVariants } from '../button/button-variants'

type ButtonVariantProps = VariantProps<typeof buttonVariants>

// 原生按钮属性保留在公开类型中（例如 type、name 和 form），
// 运行时由组件透传给 AlertDialogActionPrimitive。
interface AlertDialogActionProps extends PrimitiveProps, /* @vue-ignore */ Omit<ButtonHTMLAttributes, 'class'> {
    variant?: NonNullable<ButtonVariantProps['variant']>
    class?: ClassValue
}

const props = withDefaults(defineProps<AlertDialogActionProps>(), {
    variant: 'default',
    as: undefined,
    asChild: undefined,
    class: undefined,
})

const delegatedProps = computed(() => {
    const { class: _, variant: __, ...delegated } = props
    return delegated
})

const forwardedProps = useForwardProps(delegatedProps)

const classes = computed(() =>
    cn(buttonVariants({ variant: props.variant }), props.class)
)
</script>

<template>
    <AlertDialogActionPrimitive v-bind="forwardedProps" :class="classes">
        <slot />
    </AlertDialogActionPrimitive>
</template>
