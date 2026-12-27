<script setup lang="ts">
import { computed, ref, type HTMLAttributes } from 'vue'
import type { LabelledContentAttributes } from '@/lib/field-attributes'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { useGlitchContent } from '@/lib/glitch-content'
import { type VariantProps } from 'class-variance-authority'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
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
        glitchTextVariants({ speed: props.speed, direction: props.direction }),
        props.trigger === 'click' && FOCUS_RING_CLASSES,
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

<style scoped>
.glitch-text::before,
.glitch-text:not(:hover, :active)::after {
    display: none;
    content: attr(data-text) / '';
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: transparent;
    clip-path: inset(0 0 0 0);
    pointer-events: none;
}

.glitch-text.is-glitching::before,
.glitch-text.is-glitching:not(:hover, :active)::after {
    display: block;
}

.glitch-text.is-glitching.glitch-horizontal::before {
    left: 2px;
    text-shadow: -2px 0 var(--brutal-destructive, #EF476F);
    animation: glitch-anim-1 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-text.is-glitching.glitch-horizontal:not(:hover, :active)::after {
    left: -2px;
    text-shadow: -2px 0 var(--brutal-info, #4A90D9);
    animation: glitch-anim-2 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-text.is-glitching.glitch-vertical::before {
    top: 2px;
    text-shadow: 0 -2px var(--brutal-destructive, #EF476F);
    animation: glitch-anim-vertical-1 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-text.is-glitching.glitch-vertical:not(:hover, :active)::after {
    top: -2px;
    text-shadow: 0 -2px var(--brutal-info, #4A90D9);
    animation: glitch-anim-vertical-2 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-text.is-glitching.glitch-both::before {
    left: 2px;
    text-shadow: -2px 0 var(--brutal-destructive, #EF476F);
    animation: glitch-anim-1 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

.glitch-text.is-glitching.glitch-both:not(:hover, :active)::after {
    top: -2px;
    text-shadow: 0 -2px var(--brutal-info, #4A90D9);
    animation: glitch-anim-vertical-2 var(--glitch-duration, 300ms) infinite linear alternate-reverse;
}

@keyframes glitch-anim-1 {
    0% {
        clip-path: inset(20% 0 70% 0);
        transform: skew(-5deg);
    }
    20% {
        clip-path: inset(60% 0 10% 0);
        transform: skew(5deg);
    }
    40% {
        clip-path: inset(40% 0 50% 0);
        transform: skew(-2deg);
    }
    60% {
        clip-path: inset(80% 0 5% 0);
        transform: skew(3deg);
    }
    80% {
        clip-path: inset(10% 0 85% 0);
        transform: skew(-4deg);
    }
    100% {
        clip-path: inset(50% 0 35% 0);
        transform: skew(1deg);
    }
}

@keyframes glitch-anim-2 {
    0% {
        clip-path: inset(10% 0 85% 0);
        transform: skew(4deg);
    }
    25% {
        clip-path: inset(40% 0 45% 0);
        transform: skew(-3deg);
    }
    50% {
        clip-path: inset(70% 0 15% 0);
        transform: skew(5deg);
    }
    75% {
        clip-path: inset(25% 0 60% 0);
        transform: skew(-2deg);
    }
    100% {
        clip-path: inset(90% 0 2% 0);
        transform: skew(3deg);
    }
}

@keyframes glitch-anim-vertical-1 {
    0% {
        clip-path: inset(0 20% 0 70%);
        transform: skewY(-5deg);
    }
    20% {
        clip-path: inset(0 60% 0 10%);
        transform: skewY(5deg);
    }
    40% {
        clip-path: inset(0 40% 0 50%);
        transform: skewY(-2deg);
    }
    60% {
        clip-path: inset(0 80% 0 5%);
        transform: skewY(3deg);
    }
    80% {
        clip-path: inset(0 10% 0 85%);
        transform: skewY(-4deg);
    }
    100% {
        clip-path: inset(0 50% 0 35%);
        transform: skewY(1deg);
    }
}

@keyframes glitch-anim-vertical-2 {
    0% {
        clip-path: inset(0 10% 0 85%);
        transform: skewY(4deg);
    }
    25% {
        clip-path: inset(0 40% 0 45%);
        transform: skewY(-3deg);
    }
    50% {
        clip-path: inset(0 70% 0 15%);
        transform: skewY(5deg);
    }
    75% {
        clip-path: inset(0 25% 0 60%);
        transform: skewY(-2deg);
    }
    100% {
        clip-path: inset(0 90% 0 2%);
        transform: skewY(3deg);
    }
}

@media (prefers-reduced-motion: reduce) {
    .glitch-text::before,
    .glitch-text:not(:hover, :active)::after,
    .glitch-text.is-glitching::before,
    .glitch-text.is-glitching:not(:hover, :active)::after {
        display: none !important;
        animation: none !important;
    }
}
</style>
