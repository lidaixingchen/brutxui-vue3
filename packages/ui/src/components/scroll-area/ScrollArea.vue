<script setup lang="ts">
import { computed } from 'vue'
import {
    ScrollAreaRoot as ScrollAreaRootPrimitive,
    ScrollAreaViewport as ScrollAreaViewportPrimitive,
    ScrollAreaCorner as ScrollAreaCornerPrimitive,
} from 'reka-ui'
import { type VariantProps } from 'class-variance-authority'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { cn } from '@/lib/utils'
import { revealKeyboardFocus } from '@/lib/focus-visibility'
import { scrollAreaRootVariants, scrollAreaScrollbarVariants } from './scroll-area-variants'
import ScrollBar from './ScrollBar.vue'

type ScrollAreaVariantProps = VariantProps<typeof scrollAreaScrollbarVariants>

interface ScrollAreaProps {
    variant?: NonNullable<ScrollAreaVariantProps['variant']>
    size?: NonNullable<ScrollAreaVariantProps['size']>
    class?: string
    viewportClass?: string
    viewportLabel?: string
}

const props = withDefaults(defineProps<ScrollAreaProps>(), {
    variant: 'default',
    size: 'default',
    class: undefined,
    viewportClass: undefined,
    viewportLabel: undefined,
})

const classes = computed(() =>
    cn(scrollAreaRootVariants({ size: props.size }), props.class)
)

const viewportClasses = computed(() =>
    cn(
        'h-full w-[calc(100%-var(--scroll-thickness))] scroll-my-1 rounded-[inherit]',
        'focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-brutal-ring',
        'forced-colors:focus-visible:outline-[Highlight]',
        props.viewportClass,
    )
)

const viewportAttrs = computed(() => ({
    role: props.viewportLabel ? 'region' : undefined,
    'aria-label': props.viewportLabel,
    onFocus: revealKeyboardFocus,
} satisfies NativeElementAttributes))
</script>

<template>
    <ScrollAreaRootPrimitive :class="classes">
        <ScrollAreaViewportPrimitive v-bind="viewportAttrs" :class="viewportClasses">
            <slot />
        </ScrollAreaViewportPrimitive>
        <ScrollBar :variant="variant" :size="size" />
        <ScrollAreaCornerPrimitive />
    </ScrollAreaRootPrimitive>
</template>
