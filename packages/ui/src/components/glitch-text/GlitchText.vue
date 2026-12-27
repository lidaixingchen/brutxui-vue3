<script setup lang="ts">
import { computed, ref, type HTMLAttributes } from 'vue'
import type { LabelledContentAttributes } from '@/lib/field-attributes'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { useGlitchContent } from '@/lib/glitch-content'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '@/lib/defaults'
import { useGlitchEffect } from '@/composables/useGlitchEffect'
import { glitchTextVariants } from './glitch-text-variants'

type GlitchTextVariantProps = VariantProps<typeof glitchTextVariants>

type GlitchTextAttributes = LabelledContentAttributes & Pick<HTMLAttributes, 'onClick' | 'onMouseenter' | 'onMouseleave'>

interface GlitchTextProps extends /* @vue-ignore */ GlitchTextAttributes {
    text?: string
    trigger?: 'hover' | 'click' | 'autoplay' | 'none'
    interval?: number
    speed?: NonNullable<GlitchTextVariantProps['speed']>
    direction?: NonNullable<GlitchTextVariantProps['direction']>
    class?: string
}

const props = withDefaults(defineProps<GlitchTextProps>(), {
    text: '',
    trigger: 'hover',
    interval: DEFAULT_AUTOPLAY_INTERVAL_MS,
    speed: 'medium',
    direction: 'horizontal',
    class: undefined,
})

const rootEl = ref<HTMLElement | null>(null)
useGlitchContent(() => rootEl.value, { text: () => props.text })

const { isActive, isGlitching, onMouseEnter, onMouseLeave, onClick, play, stop } = useGlitchEffect({
    trigger: () => props.trigger,
    interval: () => props.interval,
})

function handleKeydown(event: KeyboardEvent) {
    if (props.trigger !== 'click' || event.target !== event.currentTarget || !canHandleSelectionKey(event)) return
    event.preventDefault()
    if (!event.repeat) rootEl.value?.click()
}

const classes = computed(() =>
    cn(
        glitchTextVariants({ speed: props.speed, direction: props.direction, interactive: props.trigger === 'click' }),
        isGlitching.value ? 'is-glitching' : '',
        props.class
    )
)

defineExpose({
    play,
    stop,
})
</script>

<template>
    <span
        ref="rootEl"
        :class="classes"
        :role="trigger === 'click' ? 'button' : undefined"
        :tabindex="trigger === 'click' ? '0' : undefined"
        :aria-pressed="trigger === 'click' ? (isActive ? 'true' : 'false') : undefined"
        @mouseenter="onMouseEnter"
        @mouseleave="onMouseLeave"
        @click="onClick"
        @keydown.enter.space="handleKeydown"
    >
        <slot>{{ text }}</slot>
    </span>
</template>

<style src="../../assets/brutx-glitch.css"></style>
