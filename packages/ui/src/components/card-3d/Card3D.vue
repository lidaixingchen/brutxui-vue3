<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { getResizeObserverCtor } from '@/lib/env'
import {
    useCardActivation, cardActionClasses, cardContainerAttrs, cardActionAttrs, type CardActionAttributes,
} from '@/lib/card-activation'
import Button from '../button/Button.vue'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { useLocale } from '@/composables/useLocale'
import { cardClippingParents, fitCardScale, measureCardFrame, type CardFrame } from './card-3d-projection'
import { card3dVariants, card3dFrameVariants, card3dShadowClasses } from './card-3d-variants'
import { CARD_3D_DEFAULT_PERSPECTIVE_PX } from '@/lib/defaults'

defineOptions({ inheritAttrs: false })

type Card3DVariantProps = VariantProps<typeof card3dVariants>

interface Card3DProps extends /* @vue-ignore */ CardActionAttributes {
    maxRotation?: number
    perspective?: number
    scale?: number
    shadowOffset?: number
    shadow?: NonNullable<Card3DVariantProps['shadow']>
    variant?: NonNullable<Card3DVariantProps['variant']>
    disabled?: boolean
    clickable?: boolean
    ariaLabel?: string
    class?: string
}

const props = withDefaults(defineProps<Card3DProps>(), {
    maxRotation: 15,
    perspective: CARD_3D_DEFAULT_PERSPECTIVE_PX,
    scale: 1.02,
    shadowOffset: 10,
    shadow: 'default',
    variant: 'default',
    disabled: false,
    clickable: false,
    ariaLabel: undefined,
    class: undefined,
})

const emit = defineEmits<{
    // 键盘激活（Enter/Space）时发出 KeyboardEvent，指针点击时发出 MouseEvent
    click: [event: MouseEvent | KeyboardEvent]
}>()

const cardRef = ref<HTMLDivElement | null>(null)
const { composite, surfaceAttrs, actionAttrs, listeners } = useCardActivation(cardRef, {
    interactive: () => props.clickable,
    disabled: () => props.disabled,
    activate: event => emit('click', event),
})

function controlAttrs(attrs: Record<string, unknown>) {
    return props.clickable ? { ...cardActionAttrs(attrs), 'aria-label': props.ariaLabel } : {}
}

const frame = ref<HTMLElement | null>(null)
const pointer = ref<{ x: number; y: number; frame: CardFrame } | null>(null)
let clippingParents: HTMLElement[] = []
const prefersReducedMotion = useReducedMotion()
const { t } = useLocale()
const motion = computed(() => !props.disabled && !prefersReducedMotion.value)

function resetPointer() {
    pointer.value = null
    clippingParents = []
}

watch(motion, enabled => {
    if (!enabled) resetPointer()
})

watch(() => !!pointer.value, (active, _, onCleanup) => {
    const host = frame.value
    const Observer = getResizeObserverCtor()
    if (!active || !host || !Observer) return
    const observer = new Observer(() => {
        if (!pointer.value) return
        const rect = host.getBoundingClientRect()
        if (!rect.width || !rect.height) {
            resetPointer()
            return
        }
        clippingParents = cardClippingParents(host)
        pointer.value.frame = measureCardFrame(host, rect, clippingParents)
    })
    observer.observe(host)
    observer.observe(host.ownerDocument.documentElement)
    for (const parent of clippingParents) observer.observe(parent)
    onCleanup(() => observer.disconnect())
})

function positionAt(coordinate: number, start: number, length: number) {
    const halfLength = length / 2
    return Math.max(-1, Math.min(1, (coordinate - start - halfLength) / halfLength))
}

function handlePointerMove(event: PointerEvent) {
    if (!motion.value || event.pointerType === 'touch' || !event.isPrimary) return
    // 外框不参与旋转，连续采样相同位置时基准矩形保持稳定。
    const host = frame.value
    if (!host) return
    const rect = host.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    if (!pointer.value) clippingParents = cardClippingParents(host)
    pointer.value = {
        frame: measureCardFrame(host, rect, clippingParents),
        x: positionAt(event.clientX, rect.left, rect.width),
        y: positionAt(event.clientY, rect.top, rect.height),
    }
}

const cardStyles = computed(() => {
    if (!motion.value) return {}
    const position = pointer.value
    const rx = position ? -position.y * props.maxRotation : 0
    const ry = position ? position.x * props.maxRotation : 0
    const scale = position
        ? fitCardScale(position.frame, rx, ry, props.perspective, props.scale, position.x * props.shadowOffset)
        : 1
    return { transform: `perspective(${props.perspective}px) rotateX(${rx}deg) rotateY(${ry}deg) scale(${scale})` }
})

const shadowStyles = computed(() => {
    const position = pointer.value
    const projection = cardStyles.value.transform ?? ''
    const x = position
        ? Math.max(-position.frame.leftSpace, Math.min(-position.x * props.shadowOffset, position.frame.shadowSpace))
        : 0
    const y = position ? -position.y * props.shadowOffset : 0
    return { transform: `translate(${x}px, ${y}px) ${projection}` }
})

const frameClasses = computed(() => cn(card3dFrameVariants({ shadow: props.shadow })))

const containerClasses = computed(() =>
    cn('relative z-0 inline-block min-w-0 max-w-full w-full', props.class)
)

const cardClasses = computed(() =>
    cn(
        card3dVariants({ shadow: props.shadow, variant: props.variant }),
        composite.value && 'isolate',
        props.clickable && !props.disabled && !composite.value && FOCUS_RING_CLASSES,
        props.clickable && !props.disabled && 'cursor-pointer',
    )
)

const shadowClasses = computed(() =>
    cn(card3dShadowClasses)
)
</script>

<template>
    <div :class="containerClasses" v-bind="props.clickable ? cardContainerAttrs($attrs) : $attrs">
        <div
            ref="frame"
            :class="frameClasses"
            role="group"
            :aria-label="t('card3d.ariaLabel')"
            @pointermove="handlePointerMove"
            @pointerleave="resetPointer"
            @pointercancel="resetPointer"
        >
            <div
                ref="cardRef"
                :class="cardClasses"
                :style="cardStyles"
                v-bind="surfaceAttrs(controlAttrs($attrs))"
                v-on="listeners"
            >
                <Button
                    v-if="composite"
                    data-slot="card-primary-action"
                    type="button"
                    variant="link"
                    :disabled="props.disabled"
                    :class="cardActionClasses"
                    v-bind="actionAttrs(controlAttrs($attrs))"
                />
                <slot />
            </div>
            <div :class="shadowClasses" :style="shadowStyles" aria-hidden="true" />
        </div>
    </div>
</template>
