<script setup lang="ts">
import { computed, onDeactivated, ref, watch, type ComputedRef } from 'vue';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils';
import { canHandleSelectionKey } from '@/lib/selection-keyboard';
import { resolveFieldName } from '@/lib/field-attributes';
import { provideCarouselSlides } from './carousel-slides';
import { getResizeObserverCtor } from '@/lib/env';
import { carouselDotButtonClasses, carouselRootVariants } from './carousel-variants';
import { dotActiveClasses, dotInactiveClasses, selectedDotClasses, prevButtonClasses, nextButtonClasses } from './carousel-shared';
import { useLocale } from '@/composables/useLocale';
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '@/lib/defaults';
import { useCarouselState } from '@/composables/useCarouselEnhanced';
import { useReducedMotion } from '@/composables/useReducedMotion';
import { brutalHoverLiftSmNoX, brutalPress, brutalVerticalPressTarget } from '@/lib/brutal-interaction-variants';
import Button from '../button/Button.vue';
import type { CarouselProps } from './types';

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
    thumbnails: () => ({ show: false, position: 'bottom', size: 'sm', gap: 8, highlightCurrent: true }),
    autoplayIndicator: undefined,
    parallax: undefined,
    class: undefined,
});

const prefersReducedMotion = useReducedMotion();
const root = ref<HTMLElement | null>(null);
const nameAttrs = computed(() => resolveFieldName(props));
const isPointerInside = ref(false);
const hasFocusWithin = ref(false);
const dotScroller = ref<HTMLElement | null>(null);
const thumbnailStrip = ref<HTMLElement | null>(null);

const shouldPauseOnHover = computed(() =>
    props.autoplayIndicator ? !!props.autoplayIndicator.pauseOnHover : true
);
const shouldPauseForInteraction = computed(() =>
    hasFocusWithin.value || (isPointerInside.value && shouldPauseOnHover.value)
);

const { controls, rtl } = useCarouselState({
    loop: () => props.loop,
    autoplay: () => props.autoplay,
    autoplayDelay: () => props.autoplayDelay,
    autoplayPaused: shouldPauseForInteraction,
    trackProgress: () => !!props.autoplayIndicator,
    prefersReducedMotion,
});
const {
    emblaRef, selectedIndex, scrollSnaps, canScrollPrev, canScrollNext, scrollPrev, scrollNext, scrollTo,
    startAutoplay: startCarouselAutoplay, stopAutoplay, autoplayProgress,
} = controls;
provideCarouselSlides(root, { emblaRef, scrollSnaps });

watch([dotScroller, selectedIndex, scrollSnaps], ([scroller]) => {
    const selectedDot = scroller?.querySelector('[aria-current="true"]');
    if (!scroller || !selectedDot) return;

    const viewport = scroller.getBoundingClientRect();
    const dot = selectedDot.getBoundingClientRect();
    if (dot.left < viewport.left || dot.right > viewport.right) {
        scroller.scrollLeft += (dot.left + dot.right - viewport.left - viewport.right) / 2;
    }
}, { flush: 'post' });

const rootClass = computed(() =>
    cn(carouselRootVariants({ size: props.size }), props.class)
);

const thumbnailClasses = computed(() => {
    const sizeMap = {
        sm: 'w-12 h-12',
        md: 'w-16 h-16',
        lg: 'w-20 h-20',
    }
    return cn(
        'shrink-0 cursor-pointer rounded-brutal border-3 border-brutal transition-all duration-150 motion-reduce:transition-none',
        FOCUS_RING_CLASSES,
        brutalHoverLiftSmNoX,
        brutalPress,
        brutalVerticalPressTarget,
        sizeMap[props.thumbnails?.size ?? 'sm']
    )
})

const thumbnailActiveClasses = computed(() =>
    cn(
        thumbnailClasses.value, 'border-brutal-primary shadow-brutal',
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
const thumbnailContainerClasses = computed(() => sideThumbnails.value
    ? cn('flex h-0 min-h-full flex-col overflow-y-auto scroll-py-1 p-1 scrollbar-brutal',
        thumbnailsFirst.value ? 'order-first' : 'order-last')
    : 'flex flex-wrap justify-center px-1 py-2')

function revealThumbnail() {
    const strip = thumbnailStrip.value
    if (!sideThumbnails.value || !strip || strip.scrollHeight <= strip.clientHeight) return
    const target = strip.querySelector(':focus-visible') ?? strip.querySelector('[aria-current="true"]')
    if (!target) return
    const viewport = strip.getBoundingClientRect()
    const item = target.getBoundingClientRect()
    if (item.top <= viewport.top || item.bottom >= viewport.bottom) {
        strip.scrollTop += (item.top + item.bottom - viewport.top - viewport.bottom) / 2
    }
}

watch([thumbnailStrip, sideThumbnails], ([strip, side], _, onCleanup) => {
    const ResizeObserver = getResizeObserverCtor()
    if (!strip || !side || !ResizeObserver) return
    const observer = new ResizeObserver(revealThumbnail)
    observer.observe(strip)
    onCleanup(() => observer.disconnect())
}, { flush: 'post' })

// 消费 thumbnails.gap 配置（默认 8px，与 Tailwind gap-2 等价）
const thumbnailGapStyle = computed(() => ({ gap: `${props.thumbnails?.gap ?? 8}px` }))

watch([thumbnailStrip, sideThumbnails, selectedIndex, scrollSnaps, thumbnailGapStyle, () => props.thumbnails?.size],
    revealThumbnail, { flush: 'post' })

const wrapperLayout = computed(() => {
    if (!props.thumbnails?.show) return rootClass.value
    if (!sideThumbnails.value) return 'flex min-w-0 flex-col'
    // 主画面决定网格行高，侧栏只占这一行，多出的缩略图在栏内滚动。
    return cn('grid min-w-0 gap-2', props.size === 'full' && 'h-full',
        thumbnailsFirst.value ? 'grid-cols-[auto_minmax(0,1fr)]' : 'grid-cols-[minmax(0,1fr)_auto]')
})

const wrapperClass = computed(() => cn(FOCUS_RING_CLASSES, wrapperLayout.value))

const carouselFrameClass = computed(() => props.thumbnails?.show
    ? cn('min-w-0', sideThumbnails.value && props.size === 'default' && 'min-h-24', rootClass.value)
    : 'h-full')

const parallaxStyle = computed(() => {
    if (!props.parallax?.enabled) return undefined
    return {
        '--parallax-scale': props.parallax.scale ?? 1.1,
        // opacity 关闭时变量为 1（无过渡变化），开启时为 0，供 CSS 过渡到 1
        '--parallax-opacity': props.parallax.opacity === true ? 0 : 1,
        '--parallax-duration': `${props.parallax.duration ?? 300}ms`,
        '--parallax-easing': props.parallax.easing ?? 'ease-out',
    }
})

const indicator = computed(() => props.autoplay && hasPages.value ? props.autoplayIndicator?.type : undefined)
const fractionAtBottom = computed(() => indicator.value === 'fraction' && props.autoplayIndicator?.position === 'bottom')
const showDotButtons = computed(() =>
    props.showDots && hasPages.value && !props.thumbnails?.show && indicator.value !== 'dots'
)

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

function handleMouseEnter() {
    isPointerInside.value = true;
}

function handleMouseLeave() {
    isPointerInside.value = false;
}

function handleFocusIn() {
    hasFocusWithin.value = true;
}

function handleFocusOut(event: FocusEvent) {
    const ownerWindow = root.value?.ownerDocument.defaultView;
    if (ownerWindow && event.relatedTarget instanceof ownerWindow.Node && root.value?.contains(event.relatedTarget)) return;
    hasFocusWithin.value = false;
}

onDeactivated(() => {
    isPointerInside.value = false;
    hasFocusWithin.value = false;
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
        @focusin="handleFocusIn"
        @focusout="handleFocusOut"
    >
        <div :class="carouselFrameClass" @mouseenter="handleMouseEnter" @mouseleave="handleMouseLeave">
            <div
                v-if="indicator === 'progress'"
                aria-hidden="true"
                class="pointer-events-none absolute inset-x-0 z-10"
                :class="autoplayIndicator?.position === 'bottom' ? 'bottom-0' : 'top-0'"
            >
                <div class="h-1 bg-brutal-fg/20 forced-colors:bg-[Canvas]">
                    <div
                        class="h-full bg-brutal-primary transition-all duration-100 motion-reduce:transition-none forced-colors:forced-color-adjust-none forced-colors:bg-[Highlight]"
                        :style="{ width: `${autoplayProgress}%` }"
                    />
                </div>
            </div>

            <div ref="emblaRef" class="overflow-hidden h-full">
                <div class="flex h-full">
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
                <component :is="rtl ? ChevronRight : ChevronLeft" class="w-5 h-5" />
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
                <component :is="rtl ? ChevronLeft : ChevronRight" class="w-5 h-5" />
            </Button>

            <div
                v-if="showDotButtons || indicator === 'fraction'"
                class="pointer-events-none absolute inset-y-0 z-10 flex flex-wrap content-end items-end justify-end gap-x-2"
                :class="showNavigationArrows ? 'inset-x-14' : 'inset-x-2'"
            >
                <div
                    v-if="showDotButtons"
                    ref="dotScroller"
                    class="pointer-events-auto mx-auto flex min-w-0 gap-1 overflow-x-auto p-1 scrollbar-brutal"
                    :class="fractionAtBottom ? 'basis-8 grow' : 'w-max'"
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
                <div
                    v-if="indicator === 'fraction'"
                    aria-hidden="true"
                    class="shrink-0 px-2 py-1 border-3 border-brutal rounded-brutal bg-brutal-bg text-brutal-fg text-xs font-bold tabular-nums"
                    :class="fractionAtBottom ? 'mb-1' : 'absolute top-2 end-0'"
                >
                    <bdi dir="ltr">{{ selectedIndex + 1 }} / {{ scrollSnaps.length }}</bdi>
                </div>
            </div>

            <div
                v-if="indicator === 'dots'"
                ref="dotScroller"
                aria-hidden="true"
                class="pointer-events-none absolute inset-x-0 z-10 mx-auto flex w-max max-w-full gap-2 overflow-hidden p-1"
                :class="autoplayIndicator?.position === 'top' ? 'top-3' : 'bottom-3'"
            >
                <div
                    v-for="(_, i) in scrollSnaps"
                    :key="i"
                    :aria-current="i === selectedIndex ? 'true' : undefined"
                    class="w-2.5 h-2.5 shrink-0 border-3 border-brutal rounded-brutal transition-all duration-300 motion-reduce:transition-none"
                    :class="i === selectedIndex ? selectedDotClasses : 'bg-brutal-bg'"
                />
            </div>
        </div>

        <div
            v-if="thumbnails?.show && hasPages"
            ref="thumbnailStrip"
            :class="thumbnailContainerClasses"
            :style="thumbnailGapStyle"
            @focusin="revealThumbnail"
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
</template>
