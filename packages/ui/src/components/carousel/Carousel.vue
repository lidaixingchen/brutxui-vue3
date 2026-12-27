<script setup lang="ts">
import { computed, onDeactivated, ref, type ComputedRef } from 'vue';
import { panelContainerSize, queryContainerGrid } from '@/lib/container-classes';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from '@lucide/vue';
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils';
import { canHandleSelectionKey } from '@/lib/selection-keyboard';
import { resolveFieldName } from '@/lib/field-attributes';
import { provideCarouselSlides } from './carousel-slides';
import { useControlFocus } from '@/lib/control-focus';
import { useActiveItemVisibility } from '@/lib/active-item-visibility';
import {
    carouselDotButtonClasses, carouselRootVariants, carouselThumbnailVariants, carouselStripVariants,
    carouselPlaybackVariants, carouselArrowVariants, carouselFractionVariants, carouselFrameClasses, carouselDotStripVariants,
    carouselProgressVariants,
} from './carousel-variants';
import { dotActiveClasses, dotInactiveClasses, selectedDotClasses } from './carousel-shared';
import { useLocale } from '@/composables/useLocale';
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '@/lib/defaults';
import { useCarouselState } from '@/composables/useCarouselEnhanced';
import { useReducedMotion } from '@/composables/useReducedMotion';
import Button from '../button/Button.vue';
import type { CarouselProps } from './types';

const DEFAULT_THUMBNAIL_GAP_PX = 8;
const DEFAULT_PARALLAX_SCALE = 1.1
const DEFAULT_PARALLAX_DURATION_MS = 300
const { t } = useLocale();

const props = withDefaults(defineProps<CarouselProps>(), {
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    loop: false,
    autoplay: false,
    autoplayDelay: DEFAULT_AUTOPLAY_INTERVAL_MS,
    showArrows: true,
    showDots: true,
    size: 'default',
    thumbnails: () => ({ show: false, position: 'bottom', size: 'sm', gap: DEFAULT_THUMBNAIL_GAP_PX, highlightCurrent: true }),
    autoplayIndicator: undefined,
    parallax: undefined,
    class: undefined,
});

const prefersReducedMotion = useReducedMotion();
const root = ref<HTMLElement | null>(null);
const nameAttrs = computed(() => resolveFieldName(props));
const hoverPaused = ref(false);
const focusPaused = ref(false);
const dotScroller = ref<HTMLElement | null>(null);
const thumbnailStrip = ref<HTMLElement | null>(null);

const shouldPauseOnHover = computed(() =>
    props.autoplayIndicator ? !!props.autoplayIndicator.pauseOnHover : true
);
const shouldPauseForInteraction = computed(() =>
    focusPaused.value || (hoverPaused.value && shouldPauseOnHover.value)
);

const { controls, rtl, autoplayAction } = useCarouselState({
    loop: () => props.loop,
    autoplay: () => props.autoplay,
    autoplayDelay: () => props.autoplayDelay,
    autoplayPaused: shouldPauseForInteraction,
    trackProgress: () => props.autoplayIndicator?.type === 'progress',
    prefersReducedMotion,
});
const {
    emblaRef, selectedIndex, scrollSnaps, canScrollPrev, canScrollNext, scrollPrev, scrollNext, scrollTo,
    startAutoplay: startCarouselAutoplay, stopAutoplay, autoplayProgress,
} = controls;

const rootClass = computed(() =>
    cn(carouselRootVariants({ size: props.size }),
        props.size !== 'full' && indicator.value === 'fraction' && 'min-h-32',
        props.size !== 'full' && autoplayAction.value && 'min-h-36', props.class)
);

const thumbnailClasses = computed(() =>
    cn(carouselThumbnailVariants({ size: props.thumbnails?.size }))
)

const thumbnailActiveClasses = computed(() =>
    cn(
        thumbnailClasses.value, 'shadow-brutal [&>div]:bg-brutal-primary [&>div]:text-brutal-primary-foreground',
        'forced-colors:forced-color-adjust-none forced-colors:border-[ButtonText] forced-colors:[box-shadow:none]',
        'forced-colors:[&>div]:bg-[Highlight] forced-colors:[&>div]:text-[HighlightText]'
    )
)

const hasPages = computed(() => scrollSnaps.value.length > 1)
const showNavigationArrows = computed(() => props.showArrows && hasPages.value)
const sideThumbnails = computed(() => {
    const position = props.thumbnails?.position ?? 'bottom'
    return props.thumbnails?.show && hasPages.value && position !== 'bottom'
})
const thumbnailsFirst = computed(() => (props.thumbnails?.position === 'left') !== rtl.value)
const thumbnailContainerClasses = computed(() => cn(carouselStripVariants({
    side: !!sideThumbnails.value,
    first: thumbnailsFirst.value,
})))
const thumbnailGapStyle = computed(() => ({ gap: `${props.thumbnails?.gap ?? DEFAULT_THUMBNAIL_GAP_PX}px` }))

useControlFocus(root, group => () =>
    (thumbnailStrip.value ?? dotScroller.value)?.querySelector<HTMLButtonElement>('button[aria-current="true"]:enabled')
    ?? group
)

function activeNavigationItem(strip: HTMLElement) {
    return strip.querySelector(':focus-visible') ?? strip.querySelector('[aria-current="true"]')
}

useActiveItemVisibility(
    () => dotScroller.value, activeNavigationItem,
    [selectedIndex, scrollSnaps, rtl],
)
useActiveItemVisibility(
    () => thumbnailStrip.value, activeNavigationItem,
    [selectedIndex, scrollSnaps, rtl, sideThumbnails, thumbnailGapStyle, () => props.thumbnails?.size],
)

const wrapperClass = computed(() => cn(
    FOCUS_RING_CLASSES,
    queryContainerGrid,
    props.thumbnails?.show
        ? props.size === 'full' && 'h-full grid-rows-1'
        : ['grid-rows-1', rootClass.value],
))

const galleryClass = computed(() => {
    if (!props.thumbnails?.show) return 'contents'
    if (!sideThumbnails.value) return cn('flex min-h-0 min-w-0 flex-col gap-2', props.size === 'full' && 'h-full')
    // 侧栏只占主画面所在的网格行。窄栏把缩略图移到下一行，保留画面宽度。
    return cn(
        panelContainerSize,
        '@container/gallery grid min-h-0 min-w-0 gap-2',
        props.size === 'full' && 'h-full grid-rows-[minmax(0,1fr)]',
        thumbnailsFirst.value ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_auto]',
    )
})

const carouselFrameClass = computed(() => cn(
    carouselFrameClasses,
    'min-h-0 min-w-0',
    props.thumbnails?.show && [
        sideThumbnails.value && '@max-3xs/gallery:col-span-full',
        sideThumbnails.value && props.size === 'default' && 'min-h-24',
        rootClass.value,
    ],
))

const parallax = computed(() => {
    const effect = props.parallax
    if (!effect?.enabled || prefersReducedMotion.value) return
    const duration = effect.duration ?? DEFAULT_PARALLAX_DURATION_MS
    if (!Number.isFinite(duration) || duration <= 0) return
    const scale = effect.scale ?? DEFAULT_PARALLAX_SCALE
    return {
        scale: Number.isFinite(scale) && scale > 0 ? scale : DEFAULT_PARALLAX_SCALE,
        opacity: effect.opacity === true,
        duration,
        easing: effect.easing ?? 'ease-out',
    }
})
provideCarouselSlides(root, { emblaRef, scrollSnaps }, parallax)

const parallaxStyle = computed(() => {
    const effect = parallax.value
    if (!effect) return
    return {
        '--parallax-scale': effect.scale,
        '--parallax-opacity': effect.opacity ? 0 : 1,
        '--parallax-duration': `${effect.duration}ms`,
        '--parallax-easing': effect.easing,
    }
})

const indicator = computed(() => props.autoplay && hasPages.value ? props.autoplayIndicator?.type : undefined)
const progressClasses = computed(() => cn(carouselProgressVariants({
    bottom: props.autoplayIndicator?.position === 'bottom',
})))
const fractionAtBottom = computed(() => indicator.value === 'fraction' && props.autoplayIndicator?.position === 'bottom')
const showDotButtons = computed(() =>
    props.showDots && hasPages.value && !props.thumbnails?.show && indicator.value !== 'dots'
)

const hasTopRow = computed(() =>
    (indicator.value === 'fraction' && !fractionAtBottom.value)
    || (indicator.value === 'dots' && props.autoplayIndicator?.position === 'top')
)
const viewportClass = computed(() => cn(
    'col-span-full row-start-2 h-full min-h-0 min-w-0 overflow-hidden border-brutal',
    hasTopRow.value && 'border-t-3',
    (showNavigationArrows.value || showDotButtons.value || fractionAtBottom.value
        || (autoplayAction.value && !hasTopRow.value)
        || (indicator.value === 'dots' && !hasTopRow.value)) && 'border-b-3',
))
const playback = computed(() => {
    switch (autoplayAction.value) {
        case 'pause': return { label: t('carousel.pauseAutoplay'), icon: Pause }
        case 'resume': return { label: t('carousel.resumeAutoplay'), icon: Play }
        case 'restart': return { label: t('carousel.restartAutoplay'), icon: RotateCcw }
        default: return undefined
    }
})
const playbackClasses = computed(() => cn(carouselPlaybackVariants({
    top: hasTopRow.value,
    withFraction: fractionAtBottom.value,
    alone: !showNavigationArrows.value && !showDotButtons.value && !fractionAtBottom.value && indicator.value !== 'dots',
})))
const dotStripClasses = carouselDotStripVariants({ interactive: true, top: false })
const dotIndicatorClasses = computed(() =>
    cn(carouselDotStripVariants({ interactive: false, top: hasTopRow.value, playback: !!autoplayAction.value }))
)
const prevButtonClasses = carouselArrowVariants({ direction: 'prev' })
const nextButtonClasses = carouselArrowVariants({ direction: 'next' })
const fractionClasses = computed(() => cn(carouselFractionVariants({
    bottom: fractionAtBottom.value,
    withDots: showDotButtons.value,
    playback: !!autoplayAction.value,
})))

const keyboardEntry = computed(() => hasPages.value && !showNavigationArrows.value && !showDotButtons.value && !props.thumbnails?.show)

function handleKeydown(event: KeyboardEvent) {
    if (!hasPages.value || event.target !== event.currentTarget || !canHandleSelectionKey(event)) return
    switch (event.key) {
        case 'ArrowLeft':
            if (rtl.value) scrollNext()
            else scrollPrev()
            break
        case 'ArrowRight':
            if (rtl.value) scrollPrev()
            else scrollNext()
            break
        case 'Home':
            scrollTo(0)
            break
        case 'End':
            scrollTo(scrollSnaps.value.length - 1)
            break
        default:
            return
    }
    event.preventDefault()
}

function startAutoplay() {
    startCarouselAutoplay();
}

function togglePlayback() {
    if (autoplayAction.value === 'pause') {
        stopAutoplay()
        return
    }
    if (autoplayAction.value === 'restart') scrollTo(0)
    // 显式播放从当前操作开始生效，后续移入内容或转移焦点再暂停。
    focusPaused.value = false
    hoverPaused.value = false
    startCarouselAutoplay()
}

function handlePointerEnter(event: PointerEvent) {
    if (event.pointerType !== 'touch') hoverPaused.value = true
}

function handlePlaybackLeave(event: PointerEvent) {
    const view = root.value?.ownerDocument.defaultView
    if (view && event.relatedTarget instanceof view.Node && root.value?.contains(event.relatedTarget)) {
        handlePointerEnter(event)
    }
}

function handleFocusIn() {
    focusPaused.value = true;
}

function handleFocusOut(event: FocusEvent) {
    const ownerWindow = root.value?.ownerDocument.defaultView;
    if (ownerWindow && event.relatedTarget instanceof ownerWindow.Node && root.value?.contains(event.relatedTarget)) return;
    focusPaused.value = false;
}

onDeactivated(() => {
    hoverPaused.value = false;
    focusPaused.value = false;
});

const exposedSelectedIndex: ComputedRef<number> = computed(() => selectedIndex.value);

defineExpose({
    scrollPrev,
    scrollNext,
    scrollTo,
    selectedIndex: exposedSelectedIndex,
    canScrollPrev,
    canScrollNext,
    startAutoplay,
    stopAutoplay,
});
</script>

<template>
    <div
        ref="root"
        role="group"
        v-bind="nameAttrs"
        :aria-roledescription="t('carousel.description')"
        :tabindex="keyboardEntry ? 0 : -1"
        :class="wrapperClass"
        :style="parallaxStyle"
        @keydown="handleKeydown"
        @pointerenter="handlePointerEnter"
        @pointerleave="hoverPaused = false"
        @focusin="handleFocusIn"
        @focusout="handleFocusOut"
    >
        <div :class="galleryClass">
            <div :class="carouselFrameClass">
                <div
                    v-if="indicator === 'progress'"
                    aria-hidden="true"
                    v-bind="{ 'data-slot': 'carousel-progress' }"
                    :class="progressClasses"
                >
                    <div class="h-1 forced-colors:bg-[Canvas]">
                        <div
                            class="h-full bg-brutal-primary forced-colors:forced-color-adjust-none forced-colors:bg-[Highlight]"
                            :style="{ width: `${autoplayProgress}%` }"
                        />
                    </div>
                </div>

                <Button
                    v-if="playback"
                    type="button"
                    variant="primary"
                    size="icon"
                    :class="playbackClasses"
                    :aria-label="playback.label"
                    :title="playback.label"
                    @click="togglePlayback"
                    @pointerleave="handlePlaybackLeave"
                >
                    <component :is="playback.icon" class="pointer-events-none size-5" aria-hidden="true" />
                </Button>

                <div ref="emblaRef" :class="viewportClass">
                    <div class="flex h-full touch-pan-y touch-pinch-zoom">
                        <slot />
                    </div>
                </div>

                <Button
                    v-if="showNavigationArrows"
                    type="button"
                    variant="default"
                    size="icon"
                    :class="prevButtonClasses"
                    :disabled="!canScrollPrev"
                    :aria-label="t('carousel.previousSlide')"
                    @click="scrollPrev"
                >
                    <component :is="rtl ? ChevronRight : ChevronLeft" class="pointer-events-none size-5" aria-hidden="true" />
                </Button>

                <Button
                    v-if="showNavigationArrows"
                    type="button"
                    variant="default"
                    size="icon"
                    :class="nextButtonClasses"
                    :disabled="!canScrollNext"
                    :aria-label="t('carousel.nextSlide')"
                    @click="scrollNext"
                >
                    <component :is="rtl ? ChevronLeft : ChevronRight" class="pointer-events-none size-5" aria-hidden="true" />
                </Button>

                <div
                    v-if="showDotButtons"
                    ref="dotScroller"
                    :class="dotStripClasses"
                >
                    <button
                        v-for="(_, i) in scrollSnaps"
                        :key="i"
                        type="button"
                        :aria-label="t('carousel.goToSlide', { index: i + 1 })"
                        :aria-current="i === selectedIndex ? 'true' : undefined"
                        :class="carouselDotButtonClasses"
                        @click="scrollTo(i)"
                    >
                        <span
                            aria-hidden="true"
                            class="pointer-events-none motion-reduce:transition-none group-hover/carousel-dot:opacity-75 group-active/carousel-dot:opacity-90"
                            :class="i === selectedIndex ? dotActiveClasses : dotInactiveClasses"
                        />
                    </button>
                </div>

                <div v-if="indicator === 'fraction'" aria-hidden="true" :class="fractionClasses">
                    <bdi dir="ltr">{{ selectedIndex + 1 }} / {{ scrollSnaps.length }}</bdi>
                </div>

                <div
                    v-if="indicator === 'dots'"
                    ref="dotScroller"
                    v-bind="{ 'data-slot': 'carousel-indicator' }"
                    aria-hidden="true"
                    :class="dotIndicatorClasses"
                >
                    <div
                        v-for="(_, i) in scrollSnaps"
                        :key="i"
                        :aria-current="i === selectedIndex ? 'true' : undefined"
                        class="size-(--dot-size) shrink-0 border-3 border-brutal rounded-brutal transition-all duration-300 motion-reduce:transition-none"
                        :class="i === selectedIndex ? selectedDotClasses : 'bg-brutal-bg'"
                    />
                </div>
            </div>

            <div
                v-if="thumbnails?.show && hasPages"
                ref="thumbnailStrip"
                :class="thumbnailContainerClasses"
                :style="thumbnailGapStyle"
            >
                <slot name="thumbnail" :index="selectedIndex" :scroll-to="scrollTo">
                    <button
                        v-for="(_, i) in scrollSnaps"
                        :key="i"
                        type="button"
                        :class="i === selectedIndex && thumbnails?.highlightCurrent !== false ? thumbnailActiveClasses : thumbnailClasses"
                        :aria-label="t('carousel.goToSlide', { index: i + 1 })"
                        :aria-current="i === selectedIndex ? 'true' : undefined"
                        @click="scrollTo(i)"
                    >
                        <div class="w-full h-full overflow-hidden rounded-[inherit] bg-brutal-muted flex items-center justify-center text-xs font-bold">
                            {{ i + 1 }}
                        </div>
                    </button>
                </slot>
            </div>
        </div>
    </div>
</template>
