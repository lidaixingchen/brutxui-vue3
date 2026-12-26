<script setup lang="ts">
import { ref, shallowRef, computed, nextTick, watch, onMounted, onUnmounted, useAttrs } from 'vue'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle } from 'reka-ui'
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCw, RotateCcw, FlipHorizontal, TriangleAlert } from '@lucide/vue'
import { Button } from '@/components/button'
import { cn } from '@/lib/utils'
import { Z_INDEX } from '@/lib/z-index'
import { getIntersectionObserverCtor, getResizeObserverCtor } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'

const { t } = useLocale()

const DEFAULT_SCALE = 1
const MIN_SCALE = 0.2
const MAX_SCALE = 10
const QUARTER_TURN = 90

interface ImageProps {
    src: string
    alt?: string
    fit?: 'fill' | 'contain' | 'cover' | 'none' | 'scale-down'
    previewSrcList?: string[]
    initialIndex?: number
    hideOnClickModal?: boolean
    zoomRate?: number
    preview?: boolean
    fallback?: string
    loading?: 'eager' | 'lazy'
}

const props = withDefaults(defineProps<ImageProps>(), {
    alt: '',
    fit: 'cover',
    previewSrcList: () => [],
    initialIndex: 0,
    hideOnClickModal: false,
    zoomRate: 1.2,
    preview: false,
    loading: 'eager',
    fallback: undefined,
})

const emit = defineEmits<{
    (e: 'load', event: Event): void
    (e: 'error', event: Event): void
    (e: 'show'): void
    (e: 'close'): void
    (e: 'switch', index: number): void
}>()

type ImageSourceKind = 'primary' | 'fallback'

interface ImageSource {
    src: string
    url: string
}

interface ImageRequest {
    source: ImageSource
    kind: ImageSourceKind
    key: symbol
    status: 'loading' | 'loaded' | 'error'
    reportLoad: boolean
}

const request = ref<ImageRequest>({
    source: { src: props.src, url: props.src },
    kind: 'primary',
    key: Symbol(),
    status: 'loading',
    reportLoad: true,
})
let primaryUrl: string | undefined
const isInView = ref(props.loading !== 'lazy')

// 懒加载 observer
const containerRef = ref<HTMLElement | null>(null)
const imageRef = ref<HTMLImageElement | null>(null)
let attachedRequest: { image: HTMLImageElement; key: symbol } | undefined
let observer: IntersectionObserver | null = null

// 大图预览状态
const showViewer = ref(false)
const previewFailed = ref(false)
const closeButton = ref<InstanceType<typeof Button> | null>(null)
const previewTools = ref<HTMLElement | null>(null)
let previewTrigger: HTMLButtonElement | undefined
const previewCount = computed(() => props.previewSrcList.length)
const boundPreviewIndex = (index: number) =>
    Math.min(Math.max(Number.isNaN(index) ? 0 : Math.trunc(index), 0), Math.max(previewCount.value - 1, 0))
const currentIndex = ref(boundPreviewIndex(props.initialIndex))

// 变换状态
const previewImageRef = ref<HTMLImageElement | null>(null)
const previewSize = shallowRef<{ width: number; height: number }>()
const scale = ref(DEFAULT_SCALE)
const rotate = ref(0)
const isSideways = computed(() => rotate.value % (2 * QUARTER_TURN) !== 0)
const isFlipped = ref(false)
const offset = ref({ x: 0, y: 0 })

interface PreviewDrag {
    pointerId: number
    startX: number
    startY: number
    initialX: number
    initialY: number
    document: Document
}

const drag = shallowRef<PreviewDrag | null>(null)

const canLoad = computed(() => props.loading !== 'lazy' || isInView.value)
const hasError = computed(() => request.value.status === 'error')
const isLoading = computed(() => !hasError.value && (!canLoad.value || request.value.status === 'loading'))
const hasThumbnail = computed(() => canLoad.value && !hasError.value && Boolean(request.value.source.src))
const previewTriggerLabel = computed(() => props.alt.trim()
    ? t('image.previewWithAlt', { alt: props.alt })
    : t('image.preview'))

const imageStyle = computed(() => {
    return {
        objectFit: props.fit,
    }
})

function measurePreview() {
    const image = previewImageRef.value
    if (image) previewSize.value = { width: image.offsetWidth, height: image.offsetHeight }
}

const previewCanvasStyle = computed(() => {
    if (!isSideways.value || !previewSize.value) return
    // 旋转变换不参与布局，画布按图片实际排版后的宽高交换两条轴。
    const { width, height } = previewSize.value
    return { width: `${height}px`, height: `${width}px` }
})

const previewImageStyle = computed(() => {
    const scaleX = scale.value * (isFlipped.value ? -1 : 1)
    const scaleY = scale.value
    return {
        transform: `translate(${offset.value.x}px, ${offset.value.y}px) scale(${scaleX}, ${scaleY}) rotate(${rotate.value}deg)`,
    }
})

const previewImageClasses = computed(() =>
    cn(
        'shrink-0 select-none touch-none',
        isSideways.value
            ? 'max-w-(--viewer-height) max-h-(--viewer-width)'
            : 'max-w-(--viewer-width) max-h-(--viewer-height)',
        drag.value
            ? 'cursor-grabbing'
            : 'cursor-grab transition-transform duration-100 ease-out motion-reduce:transition-none',
    ),
)

const currentPreviewSrc = computed(() => {
    const src = props.previewSrcList[currentIndex.value] ?? props.src
    return src === props.src && request.value.kind === 'fallback' ? request.value.source.src : src
})

watch([showViewer, currentPreviewSrc], () => {
    previewFailed.value = false
})

// 重置变换状态
const resetTransform = () => {
    scale.value = DEFAULT_SCALE
    rotate.value = 0
    isFlipped.value = false
    offset.value = { x: 0, y: 0 }
}

const resolveSource = (src: string, owner = imageRef.value?.ownerDocument ?? containerRef.value?.ownerDocument): ImageSource => {
    if (!owner || !src) return { src, url: src }
    try {
        return { src, url: new URL(src, owner.baseURI).href }
    } catch {
        return { src, url: src }
    }
}

const selectSource = (source: ImageSource, kind: ImageSourceKind, remount = false) => {
    const current = request.value
    const sameSource = current.source.url === source.url
    if (sameSource && !remount) {
        current.kind = kind
        return
    }
    request.value = {
        source,
        kind,
        key: Symbol(),
        status: 'loading',
        // 原地址重新挂载时继续处理新元素的结果，同一资源成功时沿用已发出的 load。
        reportLoad: !sameSource || current.status !== 'loaded',
    }
}

const getFallbackSource = (): ImageSource | undefined => {
    if (!props.fallback) return
    const fallback = resolveSource(props.fallback)
    return fallback.url !== primaryUrl ? fallback : undefined
}

const updateSource = (srcChanged: boolean, remount = false) => {
    if (srcChanged || remount) {
        const primary = resolveSource(props.src)
        if (primary.url !== primaryUrl || (remount && request.value.kind === 'primary')) {
            primaryUrl = primary.url
            selectSource(primary, 'primary', remount)
        }
    }

    if (request.value.kind === 'fallback' || hasError.value) {
        const fallback = getFallbackSource()
        if (fallback) {
            selectSource(fallback, 'fallback', remount)
        } else if (request.value.kind === 'fallback') {
            const primary = resolveSource(props.src)
            primaryUrl = primary.url
            selectSource(primary, 'primary', remount)
        }
    }
}

watch(
    [() => props.src, () => props.fallback],
    ([src], [previousSrc]) => updateSource(src !== previousSrc)
)

watch(canLoad, (available) => {
    if (available && !hasError.value) updateSource(false, true)
})

watch(
    [() => props.initialIndex, previewCount],
    ([index], [previousIndex]) => {
        currentIndex.value = boundPreviewIndex(Object.is(index, previousIndex) ? currentIndex.value : index)
    }
)

const isPendingRequestEvent = (event: Event) =>
    attachedRequest?.key === request.value.key && event.currentTarget === attachedRequest.image
    && request.value.status === 'loading'

const handleLoad = (e: Event) => {
    if (!isPendingRequestEvent(e)) return
    request.value.status = 'loaded'
    if (request.value.reportLoad) emit('load', e)
}

const handleError = (e: Event) => {
    if (!isPendingRequestEvent(e)) return

    if (request.value.kind === 'primary') {
        const fallback = getFallbackSource()
        if (fallback) {
            selectSource(fallback, 'fallback')
            return
        }
    }

    request.value.status = 'error'
    emit('error', e)
}

function handlePreviewError() {
    endDrag()
    resetTransform()
    if (previewTools.value?.matches(':focus-within')) closeButton.value?.$el.focus()
    previewFailed.value = true
}

const handlePreview = (event: MouseEvent) => {
    const matchingIndex = props.previewSrcList.indexOf(props.src)
    currentIndex.value = boundPreviewIndex(matchingIndex === -1 ? props.initialIndex : matchingIndex)
    resetTransform()
    previewTrigger = event.currentTarget as HTMLButtonElement
    showViewer.value = true
    emit('show')
}

const closeViewer = () => {
    if (!showViewer.value) return
    endDrag()
    showViewer.value = false
    resetTransform()
    emit('close')
}

function handleViewerOpenChange(open: boolean) {
    if (!open) closeViewer()
}

function restorePreviewFocus(event: Event) {
    event.preventDefault()
    const trigger = previewTrigger
    previewTrigger = undefined
    void nextTick(() => {
        if (showViewer.value) return
        const target = trigger?.isConnected ? trigger : containerRef.value
        if (!target) return
        const doc = target.ownerDocument
        if (doc.activeElement === doc.body) target.focus({ preventScroll: true })
    })
}

const handleMaskClick = () => {
    if (props.hideOnClickModal) {
        closeViewer()
    }
}

// 切换图片（切换前清理拖拽监听，避免基于过期基线继续更新 offset）
const switchImage = (step: -1 | 1) => {
    const count = previewCount.value
    if (count <= 1) return
    endDrag()
    currentIndex.value = (currentIndex.value + step + count) % count
    resetTransform()
    emit('switch', currentIndex.value)
}

const prevImage = () => switchImage(-1)
const nextImage = () => switchImage(1)

// 变换操作
const zoomIn = () => {
    scale.value = Math.min(MAX_SCALE, scale.value * props.zoomRate)
}

const zoomOut = () => {
    scale.value = Math.max(MIN_SCALE, scale.value / props.zoomRate)
}

const rotateLeft = () => {
    rotate.value -= QUARTER_TURN
}

const rotateRight = () => {
    rotate.value += QUARTER_TURN
}

const flipHorizontal = () => {
    isFlipped.value = !isFlipped.value
}

function constrainOffset(x: number, y: number) {
    const image = previewImageRef.value
    const canvas = image?.parentElement
    if (!image || !canvas) return { x: 0, y: 0 }
    const width = isSideways.value ? image.offsetHeight : image.offsetWidth
    const height = isSideways.value ? image.offsetWidth : image.offsetHeight
    const maxX = Math.max(0, (width * scale.value - canvas.clientWidth) / 2)
    const maxY = Math.max(0, (height * scale.value - canvas.clientHeight) / 2)
    return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
    }
}

function constrainCurrentOffset() {
    const current = offset.value
    const next = constrainOffset(current.x, current.y)
    if (next.x !== current.x || next.y !== current.y) offset.value = next
}

watch(isSideways, measurePreview, { flush: 'post' })
watch([scale, rotate, previewSize], constrainCurrentOffset, { flush: 'post' })

watch(previewImageRef, (image, _, onCleanup) => {
    const Observer = getResizeObserverCtor()
    if (!image || !Observer) return

    const observer = new Observer(measurePreview)
    observer.observe(image)
    onCleanup(() => observer.disconnect())
}, { flush: 'post' })

function handleDragStart(event: PointerEvent) {
    const image = previewImageRef.value
    if (!image || drag.value || !event.isPrimary || event.button !== 0) return
    event.preventDefault()
    drag.value = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        initialX: offset.value.x,
        initialY: offset.value.y,
        document: image.ownerDocument,
    }
    image.ownerDocument.addEventListener('pointermove', handleDragMove)
    image.ownerDocument.addEventListener('pointerup', handleDragEnd)
    image.ownerDocument.addEventListener('pointercancel', handleDragEnd)
}

function handleDragMove(event: PointerEvent) {
    const current = drag.value
    if (event.pointerId !== current?.pointerId) return
    if (event.buttons === 0) {
        endDrag()
        return
    }
    offset.value = constrainOffset(
        current.initialX + event.clientX - current.startX,
        current.initialY + event.clientY - current.startY,
    )
}

function endDrag() {
    const document = drag.value?.document
    drag.value = null
    document?.removeEventListener('pointermove', handleDragMove)
    document?.removeEventListener('pointerup', handleDragEnd)
    document?.removeEventListener('pointercancel', handleDragEnd)
}

function handleDragEnd(event: PointerEvent) {
    if (event.pointerId === drag.value?.pointerId) endDrag()
}

const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
        prevImage()
    } else if (e.key === 'ArrowRight') {
        nextImage()
    }
}

// 父组件将 preview 置为 false 时强制关闭（权限撤销/条件渲染失效场景），
// 避免已打开的模态框残留并继续响应键盘
watch(
    () => props.preview,
    (val) => {
        if (!val && showViewer.value) {
            closeViewer()
        }
    }
)

// 懒加载初始化（幂等：已有 observer 时直接复用，避免重复创建泄漏实例）
const initObserver = () => {
    if (props.loading !== 'lazy') return
    if (observer) return
    if (!containerRef.value) return

    const Ctor = getIntersectionObserverCtor()
    if (!Ctor) {
        isInView.value = true
        return
    }

    observer = new Ctor(
        (entries) => {
            const entry = entries[0]
            if (entry && entry.isIntersecting) {
                isInView.value = true
                if (observer && containerRef.value) {
                    observer.unobserve(containerRef.value)
                }
            }
        },
        { rootMargin: '0px' }
    )

    observer.observe(containerRef.value)
}

// <base> 可以在请求发出后变化，保留该元素开始加载时的地址用于后续比较。
const recordRequestSource = (image: HTMLImageElement) => {
    const current = request.value
    if (attachedRequest?.image === image || image.getAttribute('src') !== current.source.src) return
    attachedRequest = { image, key: current.key }
    current.source.url = image.currentSrc || resolveSource(current.source.src, image.ownerDocument).url
    if (current.kind === 'primary') primaryUrl = current.source.url
}

watch(imageRef, (image) => {
    if (image) recordRequestSource(image)
    else attachedRequest = undefined
}, { flush: 'post' })

onMounted(() => {
    const image = imageRef.value
    if (image) {
        recordRequestSource(image)
        if (image.complete && request.value.status === 'loading') {
            image.dispatchEvent(new Event(image.naturalWidth > 0 ? 'load' : 'error'))
        }
    }
    if (props.loading === 'lazy') {
        initObserver()
    }
})

// loading 运行时变化（eager ↔ lazy）时同步重建/销毁 observer
watch(
    () => props.loading,
    (val) => {
        if (val === 'lazy') {
            isInView.value = false
            initObserver()
        } else {
            if (observer) {
                observer.disconnect()
                observer = null
            }
            isInView.value = false
        }
    }
)

onUnmounted(() => {
    if (observer) {
        observer.disconnect()
    }
    endDrag()
})

const attrs = useAttrs()

const rootClasses = computed(() =>
    cn(
        'relative inline-block overflow-hidden w-full h-full border-3 border-brutal bg-brutal-bg rounded-brutal shadow-brutal',
        attrs.class as string
    )
)
</script>

<template>
    <div
        ref="containerRef"
        :class="rootClasses"
        tabindex="-1"
    >
        <img
            v-if="hasThumbnail"
            :key="request.key"
            ref="imageRef"
            :src="request.source.src"
            :alt="alt"
            class="w-full h-full select-none transition-opacity duration-300"
            :style="imageStyle"
            @load="handleLoad"
            @error="handleError"
        >

        <Button
            v-if="preview && hasThumbnail"
            type="button"
            variant="ghost"
            size="icon"
            class="absolute inset-0 h-full w-full cursor-pointer rounded-none border-0 p-0 hover:bg-transparent focus-visible:ring-inset"
            :aria-label="previewTriggerLabel"
            aria-haspopup="dialog"
            @click="handlePreview"
        />

        <!-- 占位符/加载状态 -->
        <slot v-if="isLoading" name="placeholder">
            <div class="pointer-events-none absolute inset-0 flex items-center justify-center w-full h-full font-bold select-none border-3 border-brutal" style="background: repeating-linear-gradient(45deg, var(--brutal-muted, #f3f4f6), var(--brutal-muted, #f3f4f6) 6px, var(--brutal-bg, #ffffff) 6px, var(--brutal-bg, #ffffff) 12px)">
                <span class="bg-brutal-bg px-2 py-0.5 border-2 border-brutal shadow-brutal-sm">{{ t('image.loading') }}</span>
            </div>
        </slot>

        <!-- 错误状态 -->
        <slot v-if="hasError" name="error">
            <div class="flex min-h-full w-full items-center justify-center border-3 border-brutal-destructive p-3 font-bold select-none" style="background: repeating-linear-gradient(45deg, color-mix(in srgb, var(--brutal-destructive, #EF476F) 10%, transparent), color-mix(in srgb, var(--brutal-destructive, #EF476F) 10%, transparent) 6px, var(--brutal-bg, #ffffff) 6px, var(--brutal-bg, #ffffff) 12px)">
                <span class="min-w-0 wrap-anywhere bg-brutal-status-error px-2 py-0.5 border-2 border-brutal text-brutal-status-error-foreground shadow-brutal-destructive">{{ t('image.loadFailed') }}</span>
            </div>
        </slot>
    </div>

    <!-- 大图预览 Viewer -->
    <DialogRoot :open="preview && showViewer" @update:open="handleViewerOpenChange">
        <DialogPortal>
            <DialogOverlay
                class="fixed inset-0 bg-black/80 backdrop-blur-sm"
                :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_OVERLAY }"
            />
            <DialogContent
                data-brutx-portal="image"
                dir="ltr"
                class="fixed inset-0 grid grid-cols-[var(--viewer-control)_minmax(0,1fr)_var(--viewer-control)] grid-rows-[auto_minmax(0,1fr)_auto] place-items-center gap-3 p-3 select-none [--viewer-control:calc(var(--spacing)*10)]"
                :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_OVERLAY }"
                aria-modal="true"
                :aria-label="t('image.preview')"
                :aria-labelledby="undefined"
                :aria-describedby="undefined"
                @close-auto-focus="restorePreviewFocus"
                @pointer-down-outside.prevent
                @click.self="handleMaskClick"
                @keydown="handleKeyDown"
            >
                <DialogTitle class="sr-only">{{ t('image.preview') }}</DialogTitle>
                <!-- 关闭按钮 -->
                <Button
                    ref="closeButton"
                    variant="accent"
                    size="icon"
                    class="col-start-3 row-start-1 size-(--viewer-control)"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                    :aria-label="t('image.close')"
                    data-testid="image-viewer-close"
                    @click="closeViewer"
                >
                    <X class="w-6 h-6 stroke-[3]" />
                </Button>

                <!-- 切换上一张 -->
                <Button
                    v-if="previewCount > 1"
                    variant="default"
                    size="icon"
                    class="col-start-1 row-start-1 size-(--viewer-control) landscape:row-start-2"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                    :aria-label="t('image.prev')"
                    data-testid="image-viewer-prev"
                    @click="prevImage"
                >
                    <ChevronLeft class="w-6 h-6 stroke-[3]" />
                </Button>

                <!-- 切换下一张 -->
                <Button
                    v-if="previewCount > 1"
                    variant="default"
                    size="icon"
                    class="col-start-2 row-start-1 size-(--viewer-control) justify-self-start landscape:col-start-3 landscape:row-start-2"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                    :aria-label="t('image.next')"
                    data-testid="image-viewer-next"
                    @click="nextImage"
                >
                    <ChevronRight class="w-6 h-6 stroke-[3]" />
                </Button>

                <!-- 图片展示区域 -->
                <div class="pointer-events-none col-span-full row-start-2 flex size-full min-h-0 min-w-0 items-center justify-center p-3 [container-type:size] landscape:col-start-2 landscape:col-end-3 landscape:row-start-1 landscape:row-end-3">
                    <div
                        class="pointer-events-auto relative flex box-content shrink-0 items-center justify-center border-4 border-brutal bg-brutal-bg rounded-brutal shadow-brutal-xl overflow-hidden p-2 [--viewer-width:min(100cqw,80vw)] [--viewer-height:min(100cqh,70dvh)]"
                        :style="previewCanvasStyle"
                        data-testid="image-viewer-canvas"
                    >
                        <img
                            v-show="!previewFailed"
                            ref="previewImageRef"
                            :src="currentPreviewSrc"
                            :alt="alt || t('image.preview')"
                            data-testid="image-viewer-img"
                            :class="previewImageClasses"
                            :style="previewImageStyle"
                            draggable="false"
                            @pointerdown="handleDragStart"
                            @load="measurePreview"
                            @error="handlePreviewError"
                        >
                        <div
                            v-if="previewFailed"
                            role="status"
                            :aria-label="alt.trim() || undefined"
                            class="flex max-h-(--viewer-height) max-w-(--viewer-width) items-center gap-2 overflow-y-auto border-2 border-brutal bg-brutal-status-error p-3 font-black text-brutal-status-error-foreground"
                        >
                            <TriangleAlert class="size-5 shrink-0 stroke-[2.5]" aria-hidden="true" />
                            <span class="min-w-0 wrap-anywhere">{{ t('image.loadFailed') }}</span>
                        </div>
                    </div>
                </div>

                <!-- 工具栏 -->
                <div
                    ref="previewTools"
                    class="col-span-full row-start-3 grid min-w-0 max-w-full grid-cols-5 gap-2 p-2 sm:gap-3 sm:px-4 bg-brutal-bg border-3 border-brutal rounded-brutal shadow-brutal"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                >
                    <!-- 缩小 -->
                    <Button
                        variant="default"
                        size="icon"
                        class="aspect-square h-auto w-10 max-w-full bg-brutal-muted hover:bg-brutal-muted/80 text-brutal-fg"
                        :disabled="previewFailed"
                        :aria-label="t('image.zoomOut')"
                        data-testid="image-viewer-zoom-out"
                        @click="zoomOut"
                    >
                        <ZoomOut class="w-5 h-5 stroke-[2.5]" />
                    </Button>
                    <!-- 放大 -->
                    <Button
                        variant="default"
                        size="icon"
                        class="aspect-square h-auto w-10 max-w-full bg-brutal-muted hover:bg-brutal-muted/80 text-brutal-fg"
                        :disabled="previewFailed"
                        :aria-label="t('image.zoomIn')"
                        data-testid="image-viewer-zoom-in"
                        @click="zoomIn"
                    >
                        <ZoomIn class="w-5 h-5 stroke-[2.5]" />
                    </Button>
                    <!-- 左旋 -->
                    <Button
                        variant="default"
                        size="icon"
                        class="aspect-square h-auto w-10 max-w-full bg-brutal-muted hover:bg-brutal-muted/80 text-brutal-fg"
                        :disabled="previewFailed"
                        :aria-label="t('image.rotateLeft')"
                        data-testid="image-viewer-rotate-left"
                        @click="rotateLeft"
                    >
                        <RotateCcw class="w-5 h-5 stroke-[2.5]" />
                    </Button>
                    <!-- 右旋 -->
                    <Button
                        variant="default"
                        size="icon"
                        class="aspect-square h-auto w-10 max-w-full bg-brutal-muted hover:bg-brutal-muted/80 text-brutal-fg"
                        :disabled="previewFailed"
                        :aria-label="t('image.rotateRight')"
                        data-testid="image-viewer-rotate-right"
                        @click="rotateRight"
                    >
                        <RotateCw class="w-5 h-5 stroke-[2.5]" />
                    </Button>
                    <!-- 翻转 -->
                    <Button
                        variant="default"
                        size="icon"
                        class="aspect-square h-auto w-10 max-w-full bg-brutal-muted hover:bg-brutal-muted/80 text-brutal-fg"
                        :disabled="previewFailed"
                        :aria-label="t('image.flip')"
                        data-testid="image-viewer-flip"
                        @click="flipHorizontal"
                    >
                        <FlipHorizontal class="w-5 h-5 stroke-[2.5]" />
                    </Button>
                </div>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>
