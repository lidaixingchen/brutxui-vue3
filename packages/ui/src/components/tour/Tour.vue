<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useLocale } from '@/composables/useLocale'
import { useThrottle } from '@/composables/useThrottle'
import { getCanvas2DContext, getDevicePixelRatio, getMutationObserverCtor, getResizeObserverCtor, getViewportSize, hasDocument, getWindow, getDocument, getComputedStyle } from '@/lib/env'
import { OVERLAY_Z_INDEX_STEP } from '@/lib/defaults'
import { Z_INDEX } from '@/lib/z-index'
import { hasDocumentInteractionScope, isolateDocumentInteraction } from '@/lib/interaction-isolation'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { brutalFloatingSurfaceClasses } from '@/lib/floating-content-variants'
import Button from '../button/Button.vue'
import type { TourProps, TourStep } from './types'
import { calculateTourPopoverPosition, getTourPopoverLimits } from './tour-popover-position'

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

const TAB_STOPS = 'a[href], area[href], button, input, textarea, select, summary, iframe, [contenteditable], [tabindex]'

const rootRef = ref<HTMLElement | null>(null)
const interactiveTarget = ref<HTMLElement | null>(null)
const surfaces = ref<readonly HTMLElement[]>([])
const popoverLayer = computed(() => surfaces.value.reduce((layer, surface) => {
    const zIndex = Number.parseInt(getComputedStyle(surface)?.zIndex ?? '', 10)
    return Number.isFinite(zIndex) ? Math.min(layer, zIndex - OVERLAY_Z_INDEX_STEP) : layer
}, Number(Z_INDEX.TOUR_POPOVER)))
const canvasLayer = computed(() => popoverLayer.value - (Z_INDEX.TOUR_POPOVER - Z_INDEX.TOUR_CANVAS))

const canvasRef = ref<HTMLCanvasElement | null>(null)
const popoverRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
const counterRef = ref<HTMLElement | null>(null)
const contentScrollable = ref(false)
const popoverLimits = ref<{ maxWidth?: number; maxHeight?: number }>({})
// 定位前用透明度保留可测量尺寸，用 inert 暂停面板交互。
const popoverTransform = ref<string>()
const popoverStyle = computed(() => ({
    '--brutx-tour-width': popoverLimits.value.maxWidth ? `${popoverLimits.value.maxWidth}px` : undefined,
    '--brutx-tour-height': popoverLimits.value.maxHeight ? `${popoverLimits.value.maxHeight}px` : undefined,
    transform: popoverTransform.value,
    opacity: popoverTransform.value ? undefined : 0,
    zIndex: popoverLayer.value,
}))
const highlightRect = ref<{ left: number; top: number; width: number; height: number } | null>(null)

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

const actionClasses = 'h-auto min-h-9 min-w-0 max-w-full px-2 py-1 text-xs uppercase tracking-normal whitespace-normal wrap-anywhere'
const contentClasses = computed(() => cn('min-h-0 space-y-2 overflow-y-auto overscroll-contain', FOCUS_RING_CLASSES))
const popoverClasses = computed(() =>
    cn(
        'fixed left-0 top-0 z-tour-popover p-3 flex flex-col gap-2 overflow-x-hidden overflow-y-auto select-none',
        'max-w-[min(24rem,calc(100vw-1rem),var(--brutx-tour-width,100vw))]',
        'min-w-[min(17.5rem,calc(100vw-1rem),var(--brutx-tour-width,100vw))]',
        'max-h-[min(calc(100dvh-1rem),var(--brutx-tour-height,100dvh))]',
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

function defaultScrollOptions(target: HTMLElement): NonNullable<TourProps['scrollIntoViewOptions']> {
    const popover = popoverRef.value
    const content = contentRef.value
    if (popover && content) {
        const viewport = getViewportSize()
        const { left, width, height } = target.getBoundingClientRect()
        const centered = { left, width, height, top: (viewport.height - height) / 2 }
        const { maxHeight } = getTourPopoverLimits(centered, viewport, popover.offsetWidth, 0)
        const fullHeight = popover.offsetHeight + content.scrollHeight - content.clientHeight
        if (maxHeight !== undefined && maxHeight < fullHeight) return { block: 'end', inline: 'nearest' }
    }
    return { block: 'center', inline: 'nearest' }
}

const updatePopoverPosition = (): void => {
    const popover = popoverRef.value
    if (!popover) {
        return
    }

    const step = currentStepVal.value

    const popoverW = popover.offsetWidth
    const viewport = getViewportSize()
    const content = contentRef.value
    // 高度下限包含操作区和一行步骤编号，多行标题与说明一起滚动。
    const minimumHeight = popover.offsetHeight - (content?.clientHeight ?? 0) + (counterRef.value?.offsetHeight ?? 0)
    popoverLimits.value = highlightRect.value
        ? getTourPopoverLimits(highlightRect.value, viewport, popoverW, minimumHeight)
        : {}
    const popoverH = Math.min(popover.offsetHeight, popoverLimits.value.maxHeight ?? popover.offsetHeight)
    contentScrollable.value = !!content && content.scrollHeight > content.clientHeight

    const { left: popoverLeft, top: popoverTop } = highlightRect.value ? calculateTourPopoverPosition({
        target: highlightRect.value,
        popover: { width: popoverW, height: popoverH },
        viewport,
        placement: step?.placement,
    }) : {
        left: (viewport.width - popoverW) / 2,
        top: (viewport.height - popoverH) / 2,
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

function getTabStops(root: HTMLElement): HTMLElement[] {
    const descendants = Array.from(root.querySelectorAll<HTMLElement>(TAB_STOPS))
    const candidates = root.matches(TAB_STOPS) ? [root, ...descendants] : descendants
    return candidates.filter(element =>
        (element.tabIndex >= 0 || (!element.hasAttribute('tabindex') && element.isContentEditable))
        && !element.matches(':disabled')
        && !element.closest('[inert]')
        && element.getClientRects().length > 0
        && getComputedStyle(element)?.visibility === 'visible'
    )
}

function loopTab(event: KeyboardEvent, target: HTMLElement | null) {
    const panel = popoverRef.value
    if (!panel || event.altKey || event.ctrlKey || event.metaKey) return

    const candidates = new Set([
        ...getTabStops(panel),
        ...(target ? getTabStops(target) : []),
    ])
    const stops = [...candidates].sort((left, right) => {
        const leftOrder = left.tabIndex > 0 ? left.tabIndex : Infinity
        const rightOrder = right.tabIndex > 0 ? right.tabIndex : Infinity
        if (leftOrder !== rightOrder) return leftOrder - rightOrder
        return left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
    })
    const active = panel.ownerDocument.activeElement
    const first = stops[0]
    const last = stops.at(-1)
    const exit = event.shiftKey ? first : last
    if (active === exit || !stops.some(element => element === active)) {
        event.preventDefault()
        const entry = event.shiftKey ? last : first
        const destination = entry ?? panel
        destination.focus()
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

    // 导览会话保留首次打开前的焦点，步骤可以切换遮罩模式。
    watch(isActive, (active, _, onSessionCleanup) => {
        if (!active) return

        const opener = doc.activeElement instanceof HTMLElement ? doc.activeElement : null
        let needsInitialFocus = true
        let isolation: ReturnType<typeof isolateDocumentInteraction> | undefined
        const onKeyDown = (event: KeyboardEvent) => {
            if (isolation && (!isolation.ownsInteraction() || surfaces.value.length > 0)) return
            if (!isolation && hasDocumentInteractionScope(doc)) return
            if (isolation && event.key === 'Tab' && !event.defaultPrevented) {
                loopTab(event, interactiveTarget.value)
                return
            }
            const panel = popoverRef.value
            const eventPanel = event.target instanceof Element ? event.target.closest('[role="dialog"]') : null
            if (!eventPanel || eventPanel === panel) handleKeyDown(event)
        }
        win.addEventListener('keydown', onKeyDown)

        const stopIsolation = watch([rootRef, showMask], ([root, mask]) => {
            if (root && mask) {
                isolation ??= isolateDocumentInteraction(root, Z_INDEX.TOUR_POPOVER, {
                    opener,
                    onRelatedSurfaces: related => { surfaces.value = related },
                })
                const target = interactiveTarget.value
                isolation.allow(target ? [target] : [])
            } else {
                isolation?.release(false)
                isolation = undefined
                surfaces.value = []
            }
            drawCanvas()
        }, { immediate: true, flush: 'post' })

        onSessionCleanup(() => {
            stopPositioning()
            stopIsolation()
            win.removeEventListener('keydown', onKeyDown)
            if (isolation) {
                isolation.release()
            } else if (popoverRef.value?.contains(doc.activeElement) && opener instanceof HTMLElement && opener.isConnected) {
                opener.focus({ preventScroll: true })
            }
            popoverTransform.value = undefined
            popoverLimits.value = {}
            highlightRect.value = null
            interactiveTarget.value = null
            surfaces.value = []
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
                    const resolved = getTargetElement(targetSource)
                    const nextTarget = resolved?.isConnected ? resolved : null
                    const nextAllowed = nextTarget && body.contains(nextTarget) && nextTarget !== body
                        && !nextTarget.contains(rootRef.value)
                        ? nextTarget : null
                    if (nextAllowed !== interactiveTarget.value) {
                        interactiveTarget.value = nextAllowed
                        isolation?.allow(nextAllowed ? [nextAllowed] : [])
                    }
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
                    if (contentRef.value) resizeObserver?.observe(contentRef.value)
                    if (popoverRef.value) resizeObserver?.observe(popoverRef.value)
                    if (target) target.scrollIntoView(props.scrollIntoViewOptions ?? defaultScrollOptions(target))
                    refresh()

                    await nextTick()
                    if (!running || !isActive.value || isolation?.ownsInteraction() === false
                        || (!needsInitialFocus && doc.activeElement !== body)) return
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
    <div v-if="isActive" ref="rootRef" class="brutx-tour">
        <canvas
            ref="canvasRef"
            class="pointer-events-none fixed inset-0"
            aria-hidden="true"
            :style="{ zIndex: canvasLayer }"
        />
        <div
            ref="popoverRef"
            role="dialog"
            tabindex="-1"
            :aria-modal="showMask && !interactiveTarget ? 'true' : undefined"
            :aria-label="currentStepVal?.title || t('tour.dialog')"
            :inert="!popoverTransform"
            :style="popoverStyle"
            :class="[popoverClasses, 'hud-crosshairs']"
            @keydown.escape="handleKeyDown"
        >
            <div
                :key="currentStep"
                ref="contentRef"
                :class="contentClasses"
                :role="contentScrollable ? 'group' : undefined"
                :aria-label="contentScrollable ? currentStepVal?.title || t('tour.dialog') : undefined"
                :tabindex="contentScrollable ? 0 : undefined"
            >
                <div class="flex items-start gap-2 border-b-2 border-brutal pb-2">
                    <div v-if="currentStepVal?.title" class="min-w-0 text-lg font-black tracking-wide wrap-anywhere">
                        {{ currentStepVal.title }}
                    </div>
                    <span ref="counterRef" class="ml-auto shrink-0 bg-brutal-fg px-1.5 py-0.5 font-mono text-xs font-black text-brutal-bg" aria-hidden="true">
                        {{ String(currentStep + 1).padStart(2, '0') }}/{{ String(steps.length).padStart(2, '0') }}
                    </span>
                </div>
                <div v-if="currentStepVal?.description" class="text-sm font-medium leading-relaxed wrap-anywhere">
                    {{ currentStepVal.description }}
                </div>
            </div>
            <div class="flex shrink-0 flex-wrap items-center gap-2 pt-1.5 border-t-2 border-brutal-dashed">
                <Button
                    variant="default"
                    size="sm"
                    :class="actionClasses"
                    @click="handleSkip"
                >
                    {{ texts.skip }}
                </Button>
                <div class="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
                    <Button
                        v-if="currentStep > 0"
                        variant="default"
                        size="sm"
                        :class="actionClasses"
                        @click="handlePrev"
                    >
                        {{ texts.prev }}
                    </Button>
                    <Button
                        variant="accent"
                        size="sm"
                        :class="actionClasses"
                        @click="handleNextOrFinish"
                    >
                        {{ currentStep === steps.length - 1 ? texts.finish : texts.next }}
                    </Button>
                </div>
            </div>
        </div>
    </div>
</template>
