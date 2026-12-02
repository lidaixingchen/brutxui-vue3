<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useLocale } from '@/composables/useLocale'
import { useThrottle } from '@/composables/useThrottle'
import { getCanvas2DContext, getDevicePixelRatio, getMutationObserverCtor, getResizeObserverCtor, getViewportSize, hasDocument, getWindow, getDocument, getComputedStyle } from '@/lib/env'
import { Z_INDEX } from '@/lib/z-index'
import { cn } from '@/lib/utils'
import { brutalFloatingSurfaceClasses } from '@/lib/floating-content-variants'
import Button from '../button/Button.vue'
import type { TourProps, TourStep } from './types'
import { calculateTourPopoverPosition } from './tour-popover-position'

const props = withDefaults(defineProps<TourProps>(), {
    mask: true,
    scrollIntoViewOptions: undefined,
})

const emit = defineEmits<{
    (e: 'skip'): void
    (e: 'finish'): void
    (e: 'close'): void
}>()

const currentStep = defineModel<number>('current', { default: 0 })
const isOpen = defineModel<boolean>('open', { default: true })
const isActive = computed(() => isOpen.value && props.steps.length > 0)

const BORDER_WIDTH = 2
const BORDER_FALLBACK_COLOR = '#000000'
const CANVAS_ALPHA_FILL = 'rgba(0, 0, 0, 0.5)'
const SCROLL_THROTTLE_MS = 100

const canvasRef = ref<HTMLCanvasElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const highlightRect = ref<{ left: number; top: number; width: number; height: number } | null>(null)

// 定位前用透明度保留可测量尺寸，用 inert 暂停面板交互。
const popoverTransform = ref<string>()

const { t } = useLocale()

const texts = computed<{ prev: string; next: string; finish: string; skip: string }>(() => {
    return {
        prev: t('tour.prev'),
        next: t('tour.next'),
        finish: t('tour.finish'),
        skip: t('tour.skip'),
    }
})

const currentStepVal = computed<TourStep | undefined>(() => {
    return props.steps[currentStep.value]
})

const showMask = computed(() => {
    const step = props.steps[currentStep.value]
    return (step?.mask ?? props.mask) ?? true
})

const popoverClasses = computed(() =>
    cn(
        'fixed left-0 top-0 z-tour-popover p-5 flex flex-col gap-4 max-w-[min(24rem,calc(100vw-1rem))] min-w-[min(17.5rem,calc(100vw-1rem))] max-h-[calc(100dvh-1rem)] overflow-x-hidden overflow-y-auto select-none',
        brutalFloatingSurfaceClasses
    )
)

const getTargetElement = (target: string | HTMLElement | undefined): HTMLElement | null => {
    if (!target) {
        return null
    }
    if (typeof target === 'string') {
        if (!hasDocument) return null
        return getDocument()!.querySelector(target)
    }
    return target
}

const drawCanvas = (): void => {
    const canvas = canvasRef.value
    if (!canvas) {
        return
    }
    const ctx = getCanvas2DContext(canvas)
    if (!ctx) {
        return
    }

    const dpr = getDevicePixelRatio()
    const { width, height } = getViewportSize()

    const nextW = Math.round(width * dpr)
    const nextH = Math.round(height * dpr)
    if (canvas.width !== nextW || canvas.height !== nextH) {
        canvas.width = nextW
        canvas.height = nextH
    }
    if (canvas.style.width !== `${width}px`) canvas.style.width = `${width}px`
    if (canvas.style.height !== `${height}px`) canvas.style.height = `${height}px`

    if (ctx.setTransform) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    } else if (ctx.resetTransform) {
        ctx.resetTransform()
        ctx.scale?.(dpr, dpr)
    } else {
        canvas.width = nextW
        ctx.scale?.(dpr, dpr)
    }
    ctx.clearRect(0, 0, width, height)

    if (showMask.value) {
        ctx.fillStyle = CANVAS_ALPHA_FILL
        ctx.fillRect(0, 0, width, height)
    }

    if (highlightRect.value) {
        const { left, top, width: rectW, height: rectH } = highlightRect.value

        if (showMask.value) {
            ctx.clearRect(left, top, rectW, rectH)
        }

        let strokeColor = BORDER_FALLBACK_COLOR
        if (hasDocument) {
            const style = getComputedStyle(getDocument()!.documentElement)
            strokeColor = style?.getPropertyValue('--brutal-black').trim() || BORDER_FALLBACK_COLOR
        }

        ctx.strokeStyle = strokeColor
        ctx.lineWidth = BORDER_WIDTH
        ctx.lineJoin = 'miter'

        const drawL = Math.round(left)
        const drawT = Math.round(top)
        const drawW = Math.round(rectW)
        const drawH = Math.round(rectH)

        ctx.strokeRect(drawL, drawT, drawW, drawH)
    }
}

const updatePopoverPosition = (): void => {
    const popover = popoverRef.value
    if (!popover) {
        return
    }

    const step = currentStepVal.value

    const popoverW = popover.offsetWidth
    const popoverH = popover.offsetHeight
    const { width: viewportWidth, height: viewportHeight } = getViewportSize()

    const { left: popoverLeft, top: popoverTop } = highlightRect.value ? calculateTourPopoverPosition({
        target: highlightRect.value,
        popover: { width: popoverW, height: popoverH },
        viewport: { width: viewportWidth, height: viewportHeight },
        placement: step?.placement,
    }) : {
        left: (viewportWidth - popoverW) / 2,
        top: (viewportHeight - popoverH) / 2,
    }

    popoverTransform.value = `translate3d(${Math.round(popoverLeft)}px, ${Math.round(popoverTop)}px, 0)`
}

const recalculatePosition = (target: HTMLElement | null): void => {
    const rect = target?.getBoundingClientRect()
    highlightRect.value = rect
        ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
        : null
    drawCanvas()
    updatePopoverPosition()
}

const handleSkip = (): void => {
    isOpen.value = false
    emit('skip')
    emit('close')
}

const handlePrev = (): void => {
    if (currentStep.value > 0) {
        currentStep.value -= 1
    }
}

const handleNext = (): void => {
    if (currentStep.value < props.steps.length - 1) {
        currentStep.value += 1
    }
}

const handleFinish = (): void => {
    isOpen.value = false
    emit('finish')
    emit('close')
}

const handleNextOrFinish = (): void => {
    if (currentStep.value === props.steps.length - 1) {
        handleFinish()
    } else {
        handleNext()
    }
}

const handleKeyDown = (event: KeyboardEvent): void => {
    if (!isActive.value || event.defaultPrevented || event.isComposing) return
    if (event.key !== 'Escape' && event.key !== 'Enter') return

    const target = event.target
    const isInteractive = target instanceof Element
        && (target.closest('input, textarea, button, a, select') || (target instanceof HTMLElement && target.isContentEditable))

    if (event.key === 'Escape') {
        if (event.repeat || (isInteractive && !popoverRef.value?.contains(target))) return
        event.preventDefault()
        handleSkip()
    } else if (!isInteractive) {
        event.preventDefault()
        handleNextOrFinish()
    }
}

onMounted(() => {
    const win = getWindow()
    const doc = getDocument()
    if (!win || !doc) return

    // 在移除面板 DOM 前判断当前焦点是否属于本次导览。
    watch(isActive, (active, _, onSessionCleanup) => {
        if (!active) return

        const opener = doc.activeElement
        let needsInitialFocus = true
        win.addEventListener('keydown', handleKeyDown)
        onSessionCleanup(() => {
            stopPositioning()
            win.removeEventListener('keydown', handleKeyDown)
            if (popoverRef.value?.contains(doc.activeElement) && opener instanceof HTMLElement && opener.isConnected) {
                opener.focus()
            }
            popoverTransform.value = undefined
        })

        const stopPositioning = watch(
            [currentStep, currentStepVal, () => props.steps.length, () => currentStepVal.value?.target],
            ([index, step, length, targetSource], _, onStepCleanup) => {
                // 步骤缩短时同步受控索引。
                if (index >= length) {
                    if (length > 0) currentStep.value = length - 1
                    return
                }
                if (!step) return

                let running = true
                let target: HTMLElement | null = null
                const body = doc.body
                const ResizeObserverCtor = getResizeObserverCtor()
                const resizeObserver = ResizeObserverCtor ? new ResizeObserverCtor(refresh) : null
                const MutationObserverCtor = getMutationObserverCtor()
                const selectorObserver = typeof targetSource === 'string' && MutationObserverCtor
                    ? new MutationObserverCtor(() => {
                        if (running && syncTarget()) recalculatePosition(target)
                    })
                    : null

                function syncTarget(): boolean {
                    const nextTarget = getTargetElement(targetSource)
                    if (nextTarget === target) return false

                    if (target && target !== body) resizeObserver?.unobserve(target)
                    target = nextTarget
                    if (target && target !== body) resizeObserver?.observe(target)
                    return true
                }

                function refresh(): void {
                    if (!running) return
                    syncTarget()
                    recalculatePosition(target)
                }

                const { throttled: handleScrollOrResize, cancel } = useThrottle(refresh, SCROLL_THROTTLE_MS)
                onStepCleanup(() => {
                    running = false
                    cancel()
                    resizeObserver?.disconnect()
                    selectorObserver?.disconnect()
                    win.removeEventListener('resize', handleScrollOrResize)
                    win.removeEventListener('scroll', handleScrollOrResize, true)
                })

                // 元素 scroll 不冒泡，捕获阶段可接收嵌套容器的滚动。
                win.addEventListener('scroll', handleScrollOrResize, { capture: true, passive: true })
                win.addEventListener('resize', handleScrollOrResize, { passive: true })
                selectorObserver?.observe(doc.documentElement, { childList: true, subtree: true, attributes: true })
                if (body) resizeObserver?.observe(body)

                void nextTick(async () => {
                    if (!running) return
                    syncTarget()
                    target?.scrollIntoView(props.scrollIntoViewOptions || { block: 'center', inline: 'nearest' })
                    refresh()

                    await nextTick()
                    if (!running || !isActive.value || (!needsInitialFocus && doc.activeElement !== body)) return
                    const button = popoverRef.value?.querySelector('button')
                    button?.focus({ preventScroll: true })
                    needsInitialFocus = doc.activeElement !== button
                })
            },
            { immediate: true, flush: 'post' }
        )
    }, { immediate: true, flush: 'pre' })
})
</script>

<template>
    <div v-if="isActive" class="brutx-tour">
        <canvas
            ref="canvasRef"
            class="fixed inset-0"
            :class="showMask ? 'pointer-events-auto' : 'pointer-events-none'"
            :style="{ zIndex: Z_INDEX.TOUR_CANVAS }"
        />
        <div
            ref="popoverRef"
            role="dialog"
            :aria-modal="showMask ? 'true' : undefined"
            :aria-label="currentStepVal?.title || t('tour.dialog')"
            :inert="!popoverTransform"
            :style="{ transform: popoverTransform, opacity: popoverTransform ? undefined : 0, zIndex: Z_INDEX.TOUR_POPOVER }"
            :class="[popoverClasses, 'hud-crosshairs']"
            @keydown="handleKeyDown"
        >
            <!-- 取景瞄准框顶栏：等宽步骤指示（纯装饰，读屏语义由 role=dialog + aria-label 承担） -->
            <div
                v-if="steps.length > 0"
                aria-hidden="true"
                class="flex items-center justify-end border-b-2 border-brutal pb-1 font-mono text-xs font-black uppercase tracking-widest text-brutal-muted-foreground select-none"
            >
                STEP [{{ String(currentStep + 1).padStart(2, '0') }}/{{ String(steps.length).padStart(2, '0') }}]
            </div>
            <div v-if="currentStepVal?.title" class="text-lg font-black tracking-wide border-b-2 border-brutal pb-2 wrap-anywhere">
                {{ currentStepVal.title }}
            </div>
            <div v-if="currentStepVal?.description" class="text-sm font-medium leading-relaxed wrap-anywhere">
                {{ currentStepVal.description }}
            </div>
            <div class="flex items-center justify-between mt-2 pt-2 border-t-2 border-brutal-dashed">
                <div>
                    <Button
                        variant="default"
                        size="sm"
                        class="px-2.5 py-1 text-xs uppercase"
                        @click="handleSkip"
                    >
                        {{ texts.skip }}
                    </Button>
                </div>
                <div class="flex items-center gap-2">
                    <Button
                        v-if="currentStep > 0"
                        variant="default"
                        size="sm"
                        class="px-2.5 py-1 text-xs uppercase"
                        @click="handlePrev"
                    >
                        {{ texts.prev }}
                    </Button>
                    <Button
                        variant="accent"
                        size="sm"
                        class="px-2.5 py-1 text-xs uppercase"
                        @click="handleNextOrFinish"
                    >
                        {{ currentStep === steps.length - 1 ? texts.finish : texts.next }}
                    </Button>
                </div>
            </div>
        </div>
    </div>
</template>
