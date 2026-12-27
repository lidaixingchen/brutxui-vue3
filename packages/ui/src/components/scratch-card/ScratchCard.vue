<script setup lang="ts">
import { ref, computed, toRef, useId, useAttrs, watch, onMounted, onUnmounted } from 'vue'
import { createCanvasElement, getCanvas2DContext, getDevicePixelRatio, getComputedStyle, getMutationObserverCtor } from '@/lib/env'
import { fieldDescriptionIds, type LabelledContentAttributes } from '@/lib/field-attributes'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { FALLBACK_PRIMARY_COLOR, FALLBACK_SECONDARY_COLOR, FALLBACK_FG_COLOR } from '@/lib/theme-fallbacks'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { useCanvasInteraction } from '@/composables/useCanvasInteraction'
import { useLocale } from '@/composables/useLocale'
import { scratchCardVariants } from './scratch-card-variants'

const DEFAULT_PERCENTAGE = 50
const DEFAULT_BRUSH_RADIUS = 20
const DEFAULT_FADE_DURATION = 300

const PRIMARY_STRIPE_WIDTH = 10
const SECONDARY_STRIPE_WIDTH = 2
const STRIPE_SPACING = 20
const SECONDARY_STRIPE_OFFSET = 5

defineOptions({ inheritAttrs: false })

interface ScratchCardProps extends /* @vue-ignore */ LabelledContentAttributes {
    percentage?: number
    brushRadius?: number
    overlayColor?: string
    fadeDuration?: number
    class?: string
}

const props = withDefaults(defineProps<ScratchCardProps>(), {
    percentage: DEFAULT_PERCENTAGE,
    brushRadius: DEFAULT_BRUSH_RADIUS,
    overlayColor: undefined,
    fadeDuration: DEFAULT_FADE_DURATION,
    class: undefined,
})

const emit = defineEmits<{
    progress: [percent: number]
    completed: []
}>()

const attrs = useAttrs()
const painted = ref(false)
const containerRef = ref<HTMLDivElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const canvasRemoved = ref(false)
const prefersReducedMotion = useReducedMotion()
const { t } = useLocale()
const instructionId = useId()

type OverlayColors = readonly [primary: string, secondary: string, foreground: string]
let paintedColors: OverlayColors | undefined
let themeObserver: MutationObserver | undefined

function readOverlayColors(): OverlayColors {
    const styles = containerRef.value ? getComputedStyle(containerRef.value) : undefined
    return [
        styles?.getPropertyValue('--brutal-primary').trim() || FALLBACK_PRIMARY_COLOR,
        styles?.getPropertyValue('--brutal-secondary').trim() || FALLBACK_SECONDARY_COLOR,
        styles?.getPropertyValue('--brutal-fg').trim() || FALLBACK_FG_COLOR,
    ]
}

const drawOverlay = (ctxVal: CanvasRenderingContext2D, w: number, h: number, colors?: OverlayColors) => {
    painted.value = true
    ctxVal.clearRect(0, 0, w, h)

    if (props.overlayColor) {
        ctxVal.fillStyle = props.overlayColor
        ctxVal.fillRect(0, 0, w, h)
    } else {
        paintedColors = colors ?? readOverlayColors()
        const [primary, secondary, fg] = paintedColors

        ctxVal.fillStyle = secondary
        ctxVal.fillRect(0, 0, w, h)

        ctxVal.strokeStyle = primary
        ctxVal.lineWidth = PRIMARY_STRIPE_WIDTH
        for (let i = -h; i < w + h + STRIPE_SPACING; i += STRIPE_SPACING) {
            ctxVal.beginPath()
            ctxVal.moveTo(i, 0)
            ctxVal.lineTo(i + h, h)
            ctxVal.stroke()
        }

        ctxVal.strokeStyle = fg
        ctxVal.lineWidth = SECONDARY_STRIPE_WIDTH
        for (let i = -h; i < w + h + STRIPE_SPACING; i += STRIPE_SPACING) {
            ctxVal.beginPath()
            ctxVal.moveTo(i + SECONDARY_STRIPE_OFFSET, 0)
            ctxVal.lineTo(i + SECONDARY_STRIPE_OFFSET + h, h)
            ctxVal.stroke()
        }
    }
}

const {
    isRevealed,
    revealAll,
    reset: resetCanvas,
    handlePointerDown,
    handlePointerMove,
    handlePointerUp,
    touchAction,
} = useCanvasInteraction({
    containerRef,
    canvasRef,
    brushRadius: toRef(props, 'brushRadius'),
    percentage: toRef(props, 'percentage'),
    fadeDuration: toRef(props, 'fadeDuration'),
    prefersReducedMotion,
    onProgress: (percent) => emit('progress', percent),
    onCompleted: () => {
        canvasRemoved.value = true
        emit('completed')
    },
    drawOverlay,
})

function repaintOverlay(colorChanged = false) {
    const canvas = canvasRef.value
    if (!canvas?.width || !canvas.height || isRevealed.value) return
    const colors = readOverlayColors()
    if (!colorChanged && (props.overlayColor || paintedColors?.every((value, index) => value === colors[index]))) return

    const mask = createCanvasElement()
    const ctx = getCanvas2DContext(canvas)
    if (!mask || !ctx) return
    mask.width = canvas.width
    mask.height = canvas.height
    const maskCtx = getCanvas2DContext(mask)
    if (!maskCtx) return
    maskCtx.drawImage(canvas, 0, 0)

    const dpr = getDevicePixelRatio()
    ctx.save()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawOverlay(ctx, canvas.width / dpr, canvas.height / dpr, colors)
    // 新涂层沿用原有透明度，保留已经刮开的区域及其边缘。
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalCompositeOperation = 'destination-in'
    ctx.drawImage(mask, 0, 0)
    ctx.restore()
}

watch(() => props.overlayColor, () => repaintOverlay(true))

onMounted(() => {
    const Observer = getMutationObserverCtor()
    if (!Observer) return
    themeObserver = new Observer(() => repaintOverlay())
    for (let scope: HTMLElement | null = containerRef.value; scope; scope = scope.parentElement) {
        themeObserver.observe(scope, { attributes: true, attributeFilter: ['class', 'style'] })
    }
})

function reset() {
    const container = containerRef.value
    if (container?.contains(container.ownerDocument.activeElement)) container.focus({ preventScroll: true })
    canvasRemoved.value = false
    painted.value = false
    resetCanvas()
}

function onSpace(event: KeyboardEvent) {
    if (isRevealed.value) return
    event.preventDefault()
    revealAll()
}

defineExpose({
    isRevealed,
    revealAll,
    reset,
})

const containerClasses = computed(() =>
    cn(scratchCardVariants(), FOCUS_RING_CLASSES, props.class)
)

const canvasClasses = computed(() =>
    cn(
        'absolute inset-0 z-10 size-full cursor-crosshair select-none',
        !painted.value && 'bg-brutal-secondary',
        isRevealed.value && 'pointer-events-none',
    )
)

const canvasStyle = computed(() => {
    const duration = prefersReducedMotion.value ? 0 : props.fadeDuration
    return {
        transition: isRevealed.value ? `opacity ${duration}ms ease-out` : 'none',
        opacity: isRevealed.value ? 0 : 1,
    }
})

onUnmounted(() => themeObserver?.disconnect())
</script>

<template>
    <div
        ref="containerRef"
        :class="containerClasses"
        role="region"
        :aria-label="t('scratchCard.ariaLabel')"
        v-bind="attrs"
        :aria-describedby="fieldDescriptionIds(isRevealed ? undefined : instructionId, attrs['aria-describedby'])"
        :tabindex="isRevealed ? -1 : 0"
        @keydown.enter.self="revealAll"
        @keydown.space.self="onSpace"
    >
        <span :id="instructionId" hidden>{{ t('scratchCard.keyboardHint') }}</span>
        <span class="sr-only" role="status">{{ isRevealed ? t('scratchCard.revealed') : '' }}</span>
        <div
            class="scratch-card-content isolate size-full min-w-0 wrap-anywhere"
            :class="{ 'overflow-auto': isRevealed }"
            :inert="!isRevealed"
            :aria-hidden="isRevealed ? undefined : true"
        >
            <slot />
        </div>
        <canvas
            v-show="!canvasRemoved"
            ref="canvasRef"
            aria-hidden="true"
            :class="canvasClasses"
            :style="{ ...canvasStyle, touchAction }"
            @pointerdown="handlePointerDown"
            @pointermove="handlePointerMove"
            @pointerup="handlePointerUp"
            @pointercancel="handlePointerUp"
            @lostpointercapture="handlePointerUp"
        />
    </div>
</template>
