<script setup lang="ts">
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { ref, shallowRef, computed, nextTick, watch, onMounted, onUnmounted, type HTMLAttributes } from 'vue'
import type { ClassValue } from 'clsx'
import { ImageFeedback } from '@/lib/image-feedback'
import { DialogRoot, DialogPortal, DialogOverlay, DialogContent, DialogTitle } from 'reka-ui'
import { X, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, RotateCw, RotateCcw, FlipHorizontal, TriangleAlert } from '@lucide/vue'
import { Button } from '@/components/button'
import { cn } from '@/lib/utils'
import { useImageRequest } from '@/lib/image-request'
import { createPointerGesture } from '@/lib/pointer-gesture'
import { Z_INDEX } from '@/lib/z-index'
import { getIntersectionObserverCtor, getResizeObserverCtor } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'

defineOptions({ inheritAttrs: false })

const { t } = useLocale()

const DEFAULT_SCALE = 1
const DEFAULT_ZOOM_RATE = 1.2
const MIN_SCALE = 0.2
const MAX_SCALE = 10
const QUARTER_TURN = 90
const FULL_TURN = QUARTER_TURN * 4
const PERCENT_SCALE = 100
const PAN_STEPS_PER_VIEW = 4

interface ImagePreviewItem {
    src: string
    alt?: string
}

interface ImageProps extends /* @vue-ignore */ Omit<HTMLAttributes, 'class' | 'onLoad' | 'onError'> {
    class?: ClassValue
    src: string
    alt?: string
    fit?: 'fill' | 'contain' | 'cover' | 'none' | 'scale-down'
    previewSrcList?: (string | ImagePreviewItem)[]
    initialIndex?: number
    hideOnClickModal?: boolean
    zoomRate?: number
    preview?: boolean
    fallback?: string
    loading?: 'eager' | 'lazy'
}

const props = withDefaults(defineProps<ImageProps>(), {
    class: undefined,
    alt: '',
    fit: 'cover',
    previewSrcList: () => [],
    initialIndex: 0,
    hideOnClickModal: false,
    zoomRate: DEFAULT_ZOOM_RATE,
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

const isInView = ref(props.loading !== 'lazy')

// 懒加载 observer
const containerRef = ref<HTMLElement | null>(null)
const imageRef = ref<HTMLImageElement | null>(null)
let observer: IntersectionObserver | null = null

// 大图预览状态
const showViewer = ref(false)
const closeButton = ref<InstanceType<typeof Button> | null>(null)
const previousButton = ref<InstanceType<typeof Button> | null>(null)
const nextButton = ref<InstanceType<typeof Button> | null>(null)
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

const isDragging = ref(false)
const panBounds = shallowRef({ x: 0, y: 0 })
const canPan = computed(() => panBounds.value.x > 0 || panBounds.value.y > 0)
const zoomPercent = computed(() => Math.round(scale.value * PERCENT_SCALE))
const resetLabel = computed(() => t('image.resetView', { percent: zoomPercent.value }))
const atInitialView = computed(() => scale.value === DEFAULT_SCALE && !isFlipped.value
    && rotate.value % FULL_TURN === 0 && !offset.value.x && !offset.value.y
)
const { start: beginDrag, stop: endDrag } = createPointerGesture()

const { imageAttrs, hasError, isLoading, currentSrc } = useImageRequest(imageRef, () => props.src, {
    fallback: () => props.fallback,
    enabled: () => props.loading !== 'lazy' || isInView.value,
    owner: () => containerRef.value?.ownerDocument,
    onLoad: event => emit('load', event),
    onError: event => emit('error', event),
})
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
    if (!image) return
    const { offsetWidth: width, offsetHeight: height } = image
    if (previewSize.value?.width !== width || previewSize.value.height !== height) {
        previewSize.value = { width, height }
    }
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
        'shrink-0 select-none',
        canPan.value && 'touch-none cursor-grab',
        isSideways.value
            ? 'max-w-(--viewer-height) max-h-(--viewer-width)'
            : 'max-w-(--viewer-width) max-h-(--viewer-height)',
        isDragging.value
            ? 'cursor-grabbing'
            : 'transition-transform duration-100 ease-out motion-reduce:transition-none',
    ),
)

const activeEntry = computed(() => props.previewSrcList[currentIndex.value])
const entrySrc = (entry: string | ImagePreviewItem) => typeof entry === 'string' ? entry : entry.src
const activeSource = computed(() => {
    const entry = activeEntry.value
    return entry === undefined ? props.src : entrySrc(entry)
})
const currentPreviewSrc = computed(() =>
    activeSource.value === props.src ? currentSrc.value : activeSource.value.trim(),
)
const { imageAttrs: previewAttrs, isLoading: previewLoading, hasError: previewFailed } = useImageRequest(
    previewImageRef,
    () => showViewer.value ? currentPreviewSrc.value : undefined,
    { owner: () => containerRef.value?.ownerDocument },
)
const toolsDisabled = computed(() => previewLoading.value || previewFailed.value)
const positionLabel = computed(() => t('image.position', {
    current: currentIndex.value + 1, total: previewCount.value,
}))
const currentPreviewAlt = computed(() => {
    const entry = activeEntry.value
    if (typeof entry === 'object' && entry.alt?.trim()) return entry.alt
    if ((activeSource.value === props.src || previewCount.value <= 1) && props.alt.trim()) return props.alt
    return previewCount.value > 1 ? positionLabel.value : t('image.preview')
})
const announcement = computed(() =>
    currentPreviewAlt.value === positionLabel.value
        ? positionLabel.value
        : `${positionLabel.value} · ${currentPreviewAlt.value}`,
)

const zoomStep = computed(() =>
    Number.isFinite(props.zoomRate) && props.zoomRate > DEFAULT_SCALE ? props.zoomRate : DEFAULT_ZOOM_RATE,
)

// 重置变换状态
const resetTransform = () => {
    endDrag()
    scale.value = DEFAULT_SCALE
    rotate.value = 0
    isFlipped.value = false
    offset.value = { x: 0, y: 0 }
}

watch(
    [() => props.initialIndex, previewCount],
    ([index, count], [previousIndex, previousCount]) => {
        currentIndex.value = boundPreviewIndex(Object.is(index, previousIndex) ? currentIndex.value : index)
        if (previousCount > 1 && count <= 1 && [previousButton.value, nextButton.value].some(button => button?.$el.matches(':focus'))) {
            closeButton.value?.$el.focus({ preventScroll: true })
        }
    }
)

// 用户切图、父级调整索引和替换原图都从当前图片的初始视角开始。
watch([showViewer, currentIndex, currentPreviewSrc], resetTransform)

watch([showViewer, currentPreviewSrc], () => { previewSize.value = undefined })
watch(toolsDisabled, (disabled) => {
    if (disabled && showViewer.value && previewTools.value?.matches(':focus-within')) {
        closeButton.value?.$el.focus({ preventScroll: true })
    }
})

const handlePreview = (event: MouseEvent) => {
    const matchingIndex = props.previewSrcList.findIndex(entry => entrySrc(entry) === props.src)
    currentIndex.value = boundPreviewIndex(matchingIndex === -1 ? props.initialIndex : matchingIndex)
    previewTrigger = event.currentTarget as HTMLButtonElement
    showViewer.value = true
    emit('show')
}

const closeViewer = () => {
    if (!showViewer.value) return
    showViewer.value = false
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
    currentIndex.value = (currentIndex.value + step + count) % count
    emit('switch', currentIndex.value)
}

const prevImage = () => switchImage(-1)
const nextImage = () => switchImage(1)

// 变换操作
const zoomIn = () => {
    scale.value = Math.min(MAX_SCALE, scale.value * zoomStep.value)
}

const zoomOut = () => {
    scale.value = Math.max(MIN_SCALE, scale.value / zoomStep.value)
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
    const { x: maxX, y: maxY } = panBounds.value
    return {
        x: Math.min(maxX, Math.max(-maxX, x)),
        y: Math.min(maxY, Math.max(-maxY, y)),
    }
}

function updatePanBounds() {
    endDrag()
    const size = previewSize.value
    const canvas = previewImageRef.value?.parentElement
    if (!canvas || !size || scale.value <= DEFAULT_SCALE) {
        panBounds.value = { x: 0, y: 0 }
    } else {
        // 预览框有内边距，放大后仍能完整放入的图片无需接管拖动手势。
        const width = isSideways.value ? size.height : size.width
        const height = isSideways.value ? size.width : size.height
        panBounds.value = {
            x: Math.max(0, (width * scale.value - canvas.clientWidth) / 2),
            y: Math.max(0, (height * scale.value - canvas.clientHeight) / 2),
        }
    }
    const current = offset.value
    const next = constrainOffset(current.x, current.y)
    if (next.x !== current.x || next.y !== current.y) offset.value = next
}

watch([isSideways, previewLoading], measurePreview, { flush: 'post' })
watch([scale, rotate, isFlipped, previewSize], updatePanBounds, { flush: 'post' })

watch(previewImageRef, (image, _, onCleanup) => {
    const Observer = getResizeObserverCtor()
    if (!image || !Observer) return

    const observer = new Observer(measurePreview)
    observer.observe(image)
    onCleanup(() => observer.disconnect())
}, { flush: 'post' })

function handleDragStart(event: PointerEvent) {
    const image = previewImageRef.value
    if (!image || !canPan.value) return
    const startX = event.clientX - offset.value.x
    const startY = event.clientY - offset.value.y
    const started = beginDrag(image.ownerDocument, event, (next) => {
        offset.value = constrainOffset(next.clientX - startX, next.clientY - startY)
    }, () => { isDragging.value = false })
    if (started) isDragging.value = true
}

function panPreview(event: KeyboardEvent) {
    const canvas = previewImageRef.value?.parentElement
    if (!canvas || !canPan.value || toolsDisabled.value || isDragging.value) return

    // 方向键控制观察窗口，图片沿相反方向平移。
    let { x, y } = offset.value
    switch (event.key) {
        case 'ArrowLeft': x += canvas.clientWidth / PAN_STEPS_PER_VIEW; break
        case 'ArrowRight': x -= canvas.clientWidth / PAN_STEPS_PER_VIEW; break
        case 'ArrowUp': y += canvas.clientHeight / PAN_STEPS_PER_VIEW; break
        case 'ArrowDown': y -= canvas.clientHeight / PAN_STEPS_PER_VIEW; break
        default: return
    }
    event.preventDefault()
    offset.value = constrainOffset(x, y)
}

function handleKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.shiftKey) return panPreview(event)
    if (previewCount.value < 2) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        switchImage(event.key === 'ArrowLeft' ? -1 : 1)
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

onMounted(() => {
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

const viewerAttrs = computed(() => ({
    'data-brutx-portal': 'image',
    dir: 'ltr',
    'aria-modal': true,
    'aria-label': t('image.preview'),
    'aria-labelledby': undefined,
    'aria-describedby': undefined,
    onClick: (event: MouseEvent) => {
        if (event.target === event.currentTarget) handleMaskClick()
    },
    onKeydown: handleKeyDown,
}) satisfies NativeElementAttributes)

const toolClasses = computed(() => cn(
    'aspect-square h-auto w-10 max-w-full bg-brutal-muted text-brutal-fg hover:bg-brutal-muted/80',
    'aria-disabled:opacity-50 aria-disabled:pointer-events-none',
))

const rootClasses = computed(() =>
    cn(
        'relative inline-block h-full w-full min-w-0 max-w-full overflow-hidden border-3 border-brutal bg-brutal-bg rounded-brutal shadow-brutal',
        props.class,
    )
)
</script>

<template>
    <div
        ref="containerRef"
        :class="rootClasses"
        tabindex="-1"
        v-bind="$attrs"
    >
        <img
            v-if="imageAttrs"
            ref="imageRef"
            v-bind="imageAttrs"
            :alt="alt"
            class="block size-full max-h-[stretch] select-none"
            :class="{ 'absolute inset-0 opacity-0': isLoading }"
            :style="imageStyle"
        >

        <Button
            v-if="preview && imageAttrs"
            type="button"
            variant="ghost"
            size="icon"
            class="absolute inset-0 h-full w-full cursor-zoom-in rounded-none border-0 p-0 hover:bg-transparent focus-visible:ring-inset [container-type:size]"
            :aria-label="previewTriggerLabel"
            aria-haspopup="dialog"
            @click="handlePreview"
        >
            <span
                v-if="!isLoading"
                class="image-preview-icon pointer-events-none absolute end-2 bottom-2 size-8 items-center justify-center border-2 border-brutal bg-brutal-accent text-brutal-accent-foreground shadow-brutal-sm"
                aria-hidden="true"
            >
                <ZoomIn class="size-5 stroke-[2.5]" />
            </span>
        </Button>

        <slot v-if="isLoading" name="placeholder">
            <ImageFeedback state="loading" :label="t('image.loading')" />
        </slot>
        <slot v-if="hasError" name="error">
            <ImageFeedback state="error" :label="t('image.loadFailed')" :alt="alt" />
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
                class="fixed inset-0 grid grid-cols-[var(--viewer-control)_var(--viewer-control)_minmax(0,1fr)_var(--viewer-control)] grid-rows-[auto_minmax(0,1fr)_auto] landscape:grid-cols-[minmax(var(--viewer-control),max-content)_minmax(0,1fr)_var(--viewer-control)] place-items-center gap-2 p-3 select-none [--viewer-control:min(calc(var(--spacing)*10),12.5vw)] [--viewer-icon:calc(var(--viewer-control)*3/5)]"
                :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_OVERLAY }"
                v-bind="viewerAttrs"
                @close-auto-focus="restorePreviewFocus"
                @pointer-down-outside.prevent
            >
                <DialogTitle class="sr-only">{{ t('image.preview') }}</DialogTitle>
                <!-- 关闭按钮 -->
                <Button
                    ref="closeButton"
                    variant="accent"
                    size="icon"
                    class="col-start-4 row-start-1 size-(--viewer-control) landscape:col-start-3"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                    :aria-label="t('image.close')"
                    v-bind="{ 'data-testid': 'image-viewer-close' }"
                    @click="closeViewer"
                >
                    <X class="size-(--viewer-icon) stroke-[3]" aria-hidden="true" />
                </Button>

                <!-- 切换上一张 -->
                <div
                    v-if="previewCount > 1"
                    aria-live="polite"
                    aria-atomic="true"
                    class="col-start-3 row-start-1 min-w-0 max-w-full landscape:col-start-1"
                >
                    <span class="sr-only">{{ announcement }}</span>
                    <span
                        aria-hidden="true"
                        class="block wrap-anywhere border-2 border-brutal bg-brutal-primary px-1 py-0.5 text-center font-mono text-xs font-black text-brutal-primary-foreground shadow-brutal-sm"
                    >{{ currentIndex + 1 }}/{{ previewCount }}</span>
                </div>

                <Button
                    v-if="previewCount > 1"
                    ref="previousButton"
                    variant="default"
                    size="icon"
                    class="col-start-1 row-start-1 size-(--viewer-control) landscape:row-start-2"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                    :aria-label="t('image.prev')"
                    v-bind="{ 'data-testid': 'image-viewer-prev' }"
                    @click="prevImage"
                >
                    <ChevronLeft class="size-(--viewer-icon) stroke-[3]" aria-hidden="true" />
                </Button>

                <!-- 切换下一张 -->
                <Button
                    v-if="previewCount > 1"
                    ref="nextButton"
                    variant="default"
                    size="icon"
                    class="col-start-2 row-start-1 size-(--viewer-control) justify-self-start landscape:col-start-3 landscape:row-start-2"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                    :aria-label="t('image.next')"
                    v-bind="{ 'data-testid': 'image-viewer-next' }"
                    @click="nextImage"
                >
                    <ChevronRight class="size-(--viewer-icon) stroke-[3]" aria-hidden="true" />
                </Button>

                <!-- 图片展示区域 -->
                <div class="pointer-events-none col-span-full row-start-2 flex size-full min-h-0 min-w-0 items-center justify-center p-3 [container-type:size] landscape:col-start-2 landscape:col-end-3 landscape:row-start-1 landscape:row-end-3">
                    <div
                        class="pointer-events-auto relative flex box-content shrink-0 items-center justify-center border-4 border-brutal bg-brutal-bg rounded-brutal shadow-brutal-xl overflow-hidden p-2 [--viewer-width:min(100cqw,80vw)] [--viewer-height:min(100cqh,70dvh)]"
                        :style="previewCanvasStyle"
                        v-bind="{ 'data-testid': 'image-viewer-canvas' }"
                    >
                        <img
                            v-if="previewAttrs"
                            v-show="!previewLoading"
                            ref="previewImageRef"
                            :alt="currentPreviewAlt"
                            v-bind="{ ...previewAttrs, 'data-testid': 'image-viewer-img' }"
                            :class="previewImageClasses"
                            :style="previewImageStyle"
                            draggable="false"
                            @pointerdown="handleDragStart"
                        >
                        <div
                            v-if="previewLoading"
                            class="h-32 w-56 max-h-(--viewer-height) max-w-(--viewer-width)"
                        >
                            <ImageFeedback state="loading" :label="t('image.loading')" />
                        </div>
                        <div
                            v-else-if="showViewer && previewFailed"
                            role="status"
                            :aria-label="currentPreviewAlt"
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
                    class="col-span-full row-start-3 grid min-w-0 max-w-full grid-cols-[repeat(2,minmax(0,1fr))_auto_repeat(3,minmax(0,1fr))] items-center gap-1.5 p-1.5 sm:gap-3 sm:px-4 sm:py-2 bg-brutal-bg border-3 border-brutal rounded-brutal shadow-brutal"
                    :style="{ zIndex: Z_INDEX.IMAGE_PREVIEW_CONTROL }"
                >
                    <!-- 缩小 -->
                    <Button
                        variant="default"
                        size="icon"
                        :class="toolClasses"
                        :disabled="toolsDisabled"
                        :title="t('image.zoomOut')"
                        :aria-disabled="scale <= MIN_SCALE || undefined"
                        :aria-label="t('image.zoomOut')"
                        v-bind="{ 'data-testid': 'image-viewer-zoom-out' }"
                        @click="zoomOut"
                    >
                        <ZoomOut class="size-5 max-h-full max-w-full stroke-[2.5]" aria-hidden="true" />
                    </Button>
                    <!-- 放大 -->
                    <Button
                        variant="default"
                        size="icon"
                        :class="toolClasses"
                        :disabled="toolsDisabled"
                        :title="t('image.zoomIn')"
                        :aria-disabled="scale >= MAX_SCALE || undefined"
                        :aria-label="t('image.zoomIn')"
                        v-bind="{ 'data-testid': 'image-viewer-zoom-in' }"
                        @click="zoomIn"
                    >
                        <ZoomIn class="size-5 max-h-full max-w-full stroke-[2.5]" aria-hidden="true" />
                    </Button>
                    <Button
                        variant="accent"
                        size="icon"
                        class="h-full w-auto min-w-0 px-1 font-mono text-[length:min(var(--text-sm),var(--viewer-control)/3)] tracking-normal tabular-nums aria-disabled:pointer-events-none aria-disabled:bg-brutal-bg aria-disabled:text-brutal-fg aria-disabled:shadow-none"
                        :disabled="toolsDisabled"
                        :aria-disabled="atInitialView || undefined"
                        :aria-label="resetLabel"
                        :title="resetLabel"
                        v-bind="{ 'data-testid': 'image-viewer-reset' }"
                        @click="resetTransform"
                    >
                        <span class="w-[5ch] text-center" aria-live="polite" aria-atomic="true">{{ zoomPercent }}%</span>
                    </Button>
                    <!-- 左旋 -->
                    <Button
                        variant="default"
                        size="icon"
                        :class="toolClasses"
                        :disabled="toolsDisabled"
                        :title="t('image.rotateLeft')"
                        :aria-label="t('image.rotateLeft')"
                        v-bind="{ 'data-testid': 'image-viewer-rotate-left' }"
                        @click="rotateLeft"
                    >
                        <RotateCcw class="size-5 max-h-full max-w-full stroke-[2.5]" aria-hidden="true" />
                    </Button>
                    <!-- 右旋 -->
                    <Button
                        variant="default"
                        size="icon"
                        :class="toolClasses"
                        :disabled="toolsDisabled"
                        :title="t('image.rotateRight')"
                        :aria-label="t('image.rotateRight')"
                        v-bind="{ 'data-testid': 'image-viewer-rotate-right' }"
                        @click="rotateRight"
                    >
                        <RotateCw class="size-5 max-h-full max-w-full stroke-[2.5]" aria-hidden="true" />
                    </Button>
                    <!-- 翻转 -->
                    <Button
                        variant="default"
                        size="icon"
                        :class="toolClasses"
                        :disabled="toolsDisabled"
                        :title="t('image.flip')"
                        :pressed="isFlipped"
                        :aria-label="t('image.flip')"
                        v-bind="{ 'data-testid': 'image-viewer-flip' }"
                        @click="flipHorizontal"
                    >
                        <FlipHorizontal class="size-5 max-h-full max-w-full stroke-[2.5]" aria-hidden="true" />
                    </Button>
                </div>
            </DialogContent>
        </DialogPortal>
    </DialogRoot>
</template>

<style scoped>
.image-preview-icon {
    display: none;
}

/* 图标与阴影只占用缩略图的角落，紧凑图片保留完整画面。 */
@container (min-width: 7rem) and (min-height: 5rem) {
    .image-preview-icon {
        display: flex;
    }
}
</style>
