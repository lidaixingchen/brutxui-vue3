<script setup lang="ts">
import { computed, inject } from 'vue'
import { AvatarFallback as AvatarFallbackPrimitive, type PrimitiveProps } from 'reka-ui'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { avatarFallbackVariants } from './avatar-variants'
import { avatarKey } from './avatar-key'

interface AvatarFallbackProps extends PrimitiveProps, /* @vue-ignore */ TextElementAttributes {
    /** 回退内容延迟显示的毫秒数，省略或设为零时立即显示。 */
    delayMs?: number
    class?: string
}

const props = withDefaults(defineProps<AvatarFallbackProps>(), {
    as: 'span',
    asChild: undefined,
    delayMs: undefined,
    class: undefined,
})

const avatarContext = inject(avatarKey, {
    variant: computed(() => 'default' as const),
})

const delay = computed(() => props.delayMs && props.delayMs > 0 ? props.delayMs : undefined)

const classes = computed(() =>
    cn(
        avatarFallbackVariants({ variant: avatarContext.variant.value }),
        props.class,
    )
)
</script>

<template>
    <AvatarFallbackPrimitive
        :key="delay"
        :as="props.as"
        :as-child="props.asChild"
        :delay-ms="delay"
        :class="classes"
    >
        <slot />
    </AvatarFallbackPrimitive>
</template>
