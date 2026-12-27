import { ref, readonly, watch, onUnmounted, type Ref } from 'vue'
import { CANVAS_PROGRESS_CHECK_FRAME_INTERVAL, CANVAS_PROGRESS_THROTTLE_MS, CANVAS_PROGRESS_SAMPLE_WIDTH, CANVAS_PROGRESS_SAMPLE_MAX_HEIGHT, CANVAS_ALPHA_CLEARED_THRESHOLD } from '../lib/defaults'
import { createCanvasElement, getCanvas2DContext, getDevicePixelRatio, getResizeObserverCtor } from '../lib/env'

const REVEAL_COMPLETED_FALLBACK_DURATION = 0

interface UseCanvasInteractionOptions {
    containerRef: Ref<HTMLDivElement | null>
    canvasRef: Ref<HTMLCanvasElement | null>
    brushRadius: Ref<number>
    percentage: Ref<number>
    fadeDuration: Ref<number>
    prefersReducedMotion: Ref<boolean>
    onProgress: (percent: number) => void
    onCompleted: () => void
    drawOverlay: (ctx: CanvasRenderingContext2D, width: number, height: number) => void
}

export interface UseCanvasInteractionReturn {
    /** 画布 2D 上下文（能力引用，外部可能设置绘制属性，保持可写） */
    ctx: Ref<CanvasRenderingContext2D | null>
    /** 只读视图：完成态由 revealAll / 内部进度判定维护 */
    isRevealed: Readonly<Ref<boolean>>
    revealAll: () => void
    reset: () => void
    syncCanvasSize: () => void
    handlePointerDown: (e: PointerEvent) => void
    handlePointerMove: (e: PointerEvent) => void
    handlePointerUp: (e: PointerEvent) => void
    touchAction: 'none'
}

export function useCanvasInteraction(options: UseCanvasInteractionOptions): UseCanvasInteractionReturn {
    const {
        containerRef,
        canvasRef,
        brushRadius,
        percentage,
        fadeDuration,
        prefersReducedMotion,
        onProgress,
        onCompleted,
        drawOverlay,
    } = options

    const ctx = ref<CanvasRenderingContext2D | null>(null)
    const isRevealed = ref(false)

    let stroke: { target: Element, id: number, previous?: { x: number, y: number } } | undefined
    let pixelRatio = 1
    let resizeObserver: ResizeObserver | null = null
    let drawFrameCount = 0
    let lastProgressTime = 0
    let revealTimerId: ReturnType<typeof setTimeout> | null = null
    let initialized = false
    let baselineMask: Uint8ClampedArray | null = null

    const syncCanvasSize = () => {
        const container = containerRef.value
        const canvas = canvasRef.value
        if (!container || !canvas) return
        // 绝对定位画布以容器内边距框为基准，屏幕上的缩放仅影响指针坐标换算。
        const dpr = getDevicePixelRatio()
        const width = Math.round(container.clientWidth * dpr)
        const height = Math.round(container.clientHeight * dpr)

        // 隐藏容器时保留最近一次可绘制的位图和刮除基准。
        if (width <= 0 || height <= 0) return

        pixelRatio = dpr
        if (stroke) stroke.previous = undefined
        let tempCanvas: HTMLCanvasElement | null = null
        let hasOldContent = false
        if (initialized) {
            const oldCtx = getCanvas2DContext(canvas)
            if (oldCtx && canvas.width > 0 && canvas.height > 0) {
                try {
                    tempCanvas = createCanvasElement()
                    if (!tempCanvas) {
                        throw new Error('Canvas is unavailable')
                    }
                    tempCanvas.width = canvas.width
                    tempCanvas.height = canvas.height
                    const tempCtx = getCanvas2DContext(tempCanvas)
                    if (tempCtx && typeof tempCtx.drawImage === 'function') {
                        tempCtx.drawImage(canvas, 0, 0)
                        hasOldContent = true
                    } else {
                        tempCanvas = null
                    }
                } catch {
                    tempCanvas = null
                }
            }
        }

        canvas.width = width
        canvas.height = height
        canvas.style.width = '100%'
        canvas.style.height = '100%'

        ctx.value = getCanvas2DContext(canvas)
        if (ctx.value) {
            ctx.value.scale(dpr, dpr)
            const w = canvas.width / dpr
            const h = canvas.height / dpr

            if (hasOldContent && tempCanvas) {
                // 恢复之前保存的内容，保留用户已刮除的进度
                ctx.value.drawImage(tempCanvas, 0, 0, w, h)
            } else {
                // 首次初始化或画布尚未实际绘制过覆盖层时，绘制覆盖层
                drawOverlay(ctx.value, w, h)
                baselineMask = null
                const sampled = sampleAlphaGrid()
                if (sampled?.some(alpha => alpha >= CANVAS_ALPHA_CLEARED_THRESHOLD)) baselineMask = sampled
            }

            initialized = true
        }
    }

    const sampleAlphaGrid = (): Uint8ClampedArray | null => {
        const canvas = canvasRef.value
        const ctxVal = ctx.value
        if (!canvas || !ctxVal) return null
        const w = canvas.width
        const h = canvas.height
        if (w === 0 || h === 0) return null

        // 先缩放到固定小尺寸的临时 canvas 再读取像素，
        // 避免高分屏/大画布下全量 getImageData(0,0,w,h) 的像素缓冲分配与拷贝造成明显卡顿
        const sw = CANVAS_PROGRESS_SAMPLE_WIDTH
        // 位图缩放后仍按同一份归一化坐标比较，保留初始透明区域的对应关系。
        const sh = baselineMask
            ? baselineMask.length / sw
            : Math.max(1, Math.min(Math.round((h / w) * sw), CANVAS_PROGRESS_SAMPLE_MAX_HEIGHT))
        const thumb = createCanvasElement()
        if (!thumb) return null
        thumb.width = sw
        thumb.height = sh
        const thumbCtx = getCanvas2DContext(thumb)
        if (!thumbCtx) return null
        thumbCtx.drawImage(canvas, 0, 0, sw, sh)
        const data = thumbCtx.getImageData(0, 0, sw, sh).data
        const alphas = new Uint8ClampedArray(sw * sh)
        for (let i = 0; i < sw * sh; i++) {
            alphas[i] = data[i * 4 + 3]
        }
        return alphas
    }

    const calculateProgress = () => {
        const alphas = sampleAlphaGrid()
        if (!alphas) return 0

        // 缩略图已限制开销，统计每个采样点以覆盖细笔画。初始透明区域不计入进度。
        let totalSampled = 0
        let cleared = 0
        for (let index = 0; index < alphas.length; index++) {
            if (baselineMask && baselineMask[index] < CANVAS_ALPHA_CLEARED_THRESHOLD) continue
            totalSampled++
            if (alphas[index] < CANVAS_ALPHA_CLEARED_THRESHOLD) cleared++
        }

        if (totalSampled === 0) return 0
        return Math.round((cleared / totalSampled) * 100)
    }

    const checkProgress = () => {
        // 已揭晓后不再上报进度：避免 onCompleted（经 setTimeout 延迟触发）与
        // 后续进度上报的时序混淆，调用方难以判断"已完成"与"进度上报"的顺序
        if (isRevealed.value) return
        const percent = calculateProgress()
        onProgress(percent)

        // percentage <= 0 时跳过自动完成判定：任意一次轻触（首次 checkProgress）都会立即 revealAll 是误判
        if (percentage.value > 0 && percent >= percentage.value) {
            revealAll()
        }
    }

    const scratch = (clientX: number, clientY: number) => {
        const canvas = canvasRef.value
        const ctxVal = ctx.value
        if (!canvas || !ctxVal || isRevealed.value) return

        const rect = canvas.getBoundingClientRect()
        const radius = brushRadius.value
        if (!stroke || !rect.width || !rect.height || !Number.isFinite(radius) || radius <= 0) return
        const x = (clientX - rect.left) * canvas.width / rect.width / pixelRatio
        const y = (clientY - rect.top) * canvas.height / rect.height / pixelRatio

        ctxVal.save()
        ctxVal.globalCompositeOperation = 'destination-out'
        ctxVal.beginPath()
        const previous = stroke.previous
        if (previous && (previous.x !== x || previous.y !== y)) {
            ctxVal.lineCap = 'round'
            ctxVal.lineWidth = radius * 2
            ctxVal.moveTo(previous.x, previous.y)
            ctxVal.lineTo(x, y)
            ctxVal.stroke()
        } else {
            ctxVal.arc(x, y, radius, 0, Math.PI * 2)
            ctxVal.fill()
        }
        ctxVal.restore()
        stroke.previous = { x, y }

        drawFrameCount++
        if (drawFrameCount % CANVAS_PROGRESS_CHECK_FRAME_INTERVAL === 0) {
            const now = Date.now()
            if (now - lastProgressTime > CANVAS_PROGRESS_THROTTLE_MS) {
                checkProgress()
                lastProgressTime = now
            }
        }
    }

    const finishStroke = () => {
        if (!stroke) return
        const { target, id } = stroke
        stroke = undefined
        try {
            target.releasePointerCapture(id)
        } catch {
            // 指针可能已由浏览器释放。
        }
    }

    const cancelReveal = () => {
        if (revealTimerId === null) return
        clearTimeout(revealTimerId)
        revealTimerId = null
    }

    const reset = () => {
        finishStroke()
        cancelReveal()
        drawFrameCount = 0
        lastProgressTime = 0
        initialized = false
        baselineMask = null
        isRevealed.value = false
        syncCanvasSize()
    }

    const revealAll = () => {
        if (isRevealed.value) return
        finishStroke()
        isRevealed.value = true
        const duration = prefersReducedMotion.value ? REVEAL_COMPLETED_FALLBACK_DURATION : fadeDuration.value
        revealTimerId = setTimeout(() => {
            revealTimerId = null
            onCompleted()
        }, duration)
    }

    const handlePointerDown = (e: PointerEvent) => {
        if (stroke || isRevealed.value || e.button > 0 || !(e.target instanceof Element)) return
        stroke = { target: e.target, id: e.pointerId }
        try {
            e.target.setPointerCapture(e.pointerId)
        } catch {
            // 捕获不可用时仍接受画布内的同一指针。
        }
        scratch(e.clientX, e.clientY)
    }

    const handlePointerUp = (e: PointerEvent) => {
        if (!stroke || e.pointerId !== stroke.id) return
        finishStroke()
        checkProgress()
    }

    const handlePointerMove = (e: PointerEvent) => {
        if (!stroke || e.pointerId !== stroke.id) return
        if (e.buttons === 0) {
            handlePointerUp(e)
            return
        }
        scratch(e.clientX, e.clientY)
    }

    watch(
        [containerRef, canvasRef],
        ([newContainer, newCanvas], [oldContainer]) => {
            if (oldContainer && resizeObserver && oldContainer !== newContainer) {
                resizeObserver.unobserve(oldContainer)
            }
            if (newContainer && newCanvas) {
                syncCanvasSize()
                const ResizeObserverCtor = getResizeObserverCtor()
                if (ResizeObserverCtor) {
                    if (!resizeObserver) {
                        resizeObserver = new ResizeObserverCtor(syncCanvasSize)
                    }
                    if (oldContainer !== newContainer) {
                        resizeObserver.observe(newContainer)
                    }
                }
            }
        },
        { immediate: true, flush: 'post' }
    )

    onUnmounted(() => {
        if (resizeObserver) {
            resizeObserver.disconnect()
            resizeObserver = null
        }
        finishStroke()
        cancelReveal()
    })

    return {
        ctx,
        isRevealed: readonly(isRevealed),
        revealAll,
        reset,
        syncCanvasSize,
        handlePointerDown,
        handlePointerMove,
        handlePointerUp,
        touchAction: 'none' as const,
    }
}
