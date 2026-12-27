<script setup lang="ts">
import { computed, ref, watch, useId } from 'vue'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { useMotionVisibility } from '@/lib/motion-visibility'
import { requestAnimationFrame, cancelAnimationFrame } from '@/lib/env'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { noiseBackgroundVariants } from './noise-background-variants'
import { useReducedMotion } from '@/composables/useReducedMotion'

type NoiseBackgroundVariantProps = VariantProps<typeof noiseBackgroundVariants>

const DEFAULT_FREQUENCY = 0.65
const DEFAULT_OCTAVES = 3
const DEFAULT_OPACITY = 0.5
const MILLISECONDS_PER_SECOND = 1000
const FULL_TURN = 2 * Math.PI

interface NoiseBackgroundProps extends /* @vue-ignore */ TextElementAttributes {
    /** 噪点类型 */
    type?: 'fractalNoise' | 'turbulence'
    /** 噪点频率 */
    frequency?: number
    /** 噪点层数 */
    octaves?: number
    /** 不透明度 */
    opacity?: number
    /** 是否启用动画 */
    animated?: boolean
    /** 动画速度（秒） */
    animationDuration?: number
    /** 动画频率变化范围 */
    animationRange?: number
    /** 圆角 */
    rounded?: NonNullable<NoiseBackgroundVariantProps['rounded']>
    /** 自定义类名 */
    class?: string
}

const props = withDefaults(defineProps<NoiseBackgroundProps>(), {
    type: 'fractalNoise',
    frequency: DEFAULT_FREQUENCY,
    octaves: DEFAULT_OCTAVES,
    opacity: DEFAULT_OPACITY,
    animated: false,
    animationDuration: 8,
    animationRange: 0.1,
    rounded: 'none',
    class: undefined,
})

const turbulenceRef = ref<SVGFETurbulenceElement | null>(null)
const surfaceRef = ref<HTMLDivElement | null>(null)
const filterId = `noise-${useId()}`

const baseFrequency = computed(() => Number.isFinite(props.frequency)
    ? Math.max(0, props.frequency)
    : DEFAULT_FREQUENCY)
const octaveCount = computed(() => Number.isFinite(props.octaves)
    ? Math.max(1, Math.trunc(props.octaves))
    : DEFAULT_OCTAVES)
const alpha = computed(() => Number.isFinite(props.opacity)
    ? Math.min(1, Math.max(0, props.opacity))
    : DEFAULT_OPACITY)
const amplitude = computed(() => Number.isFinite(props.animationRange)
    ? Math.min(baseFrequency.value, Math.abs(props.animationRange))
    : 0)
const period = computed(() => props.animationDuration * MILLISECONDS_PER_SECOND)
const canAnimate = computed(() => props.animated && alpha.value > 0 && amplitude.value > 0
    && Number.isFinite(period.value) && period.value > 0)
const reduced = useReducedMotion({ enabled: canAnimate })
const visible = useMotionVisibility(surfaceRef, computed(() => canAnimate.value && !reduced.value))

watch([visible, turbulenceRef, baseFrequency, amplitude, period], ([playing, filter, frequency, range, duration], _, onCleanup) => {
    if (!playing || !filter) return

    let start: number | undefined
    function step(now: number) {
        start ??= now
        const phase = ((now - start) % duration) / duration
        const value = frequency + Math.sin(phase * FULL_TURN) * range
        filter?.setAttribute('baseFrequency', String(value))
        frame = requestAnimationFrame(step)
    }
    let frame = requestAnimationFrame(step)
    onCleanup(() => {
        cancelAnimationFrame(frame)
        filter.setAttribute('baseFrequency', String(baseFrequency.value))
    })
}, { flush: 'post' })

const classes = computed(() =>
    cn(noiseBackgroundVariants({ rounded: props.rounded }), props.class)
)
</script>

<template>
    <div ref="surfaceRef" :class="classes">
        <svg
            class="pointer-events-none absolute inset-0 size-full overflow-hidden rounded-[inherit]"
            aria-hidden="true"
        >
            <filter :id="filterId">
                <feTurbulence
                    ref="turbulenceRef"
                    :type="type"
                    :baseFrequency="baseFrequency"
                    :numOctaves="octaveCount"
                    stitchTiles="stitch"
                />
            </filter>
            <rect
                width="100%"
                height="100%"
                :filter="`url(#${filterId})`"
                :opacity="alpha"
            />
        </svg>
        <div class="relative min-w-0">
            <slot />
        </div>
    </div>
</template>
