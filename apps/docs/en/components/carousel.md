---
title: Carousel
description: High-performance carousel component based on Embla Carousel, supporting autoplay, looping, dot navigation, and neo-brutalist visual style.
translated: true
---

# Carousel

A touch-friendly carousel powered by Embla Carousel, featuring smooth physics-based swipe inertia, suitable for image galleries, product showcases, feature introductions, and more.

## Demo

<ComponentPreview>
  <CarouselDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="carousel" />

## Usage

```vue
<script setup>
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'
</script>

<template>
    <Carousel :loop="true" :autoplay="true" :autoplay-delay="3000" size="md">
        <CarouselItem>
            <div class="w-full h-full flex items-center justify-center bg-brutal-primary border-3 border-brutal">
                Slide 1
            </div>
        </CarouselItem>
        <CarouselItem>
            <div class="w-full h-full flex items-center justify-center bg-brutal-secondary border-3 border-brutal">
                Slide 2
            </div>
        </CarouselItem>
    </Carousel>
</template>
```

## Sizes

| Size | Description |
|------|------|
| `sm` | Small size |
| `md` | Medium size |
| `lg` | Large size |
| `full` | Full-screen height |
| `default` | Default size |

## Sub-components

| Component | Description |
|------|------|
| `Carousel` | Carousel container, manages scroll logic and navigation controls |
| `CarouselItem` | Single slide container |

## Composables

The internal logic of the `Carousel` component has been extracted into a standalone `useCarousel` composable, which can be used independently to build fully custom carousel UIs. It wraps `embla-carousel-vue` with built-in autoplay, loop control, selected index tracking, and automatically respects the `prefers-reduced-motion` system preference (stops autoplay and disables transition animations when reduced motion is enabled).

```ts
import { useCarousel } from 'brutx-ui-vue/useCarousel'
import type { UseCarouselOptions } from 'brutx-ui-vue/useCarousel'

const options: UseCarouselOptions = {
    loop: true,
    autoplay: true,
    autoplayDelay: 3000,
}

const {
    emblaRef,        // Ref to bind to the carousel container
    selectedIndex,   // Currently selected slide index
    scrollSnaps,     // All scroll snap points
    canScrollPrev,   // Whether scrolling backward is possible
    canScrollNext,   // Whether scrolling forward is possible
    scrollPrev,      // Scroll to the previous slide
    scrollNext,      // Scroll to the next slide
    scrollTo,        // Scroll to a specific index
    startAutoplay,   // Start autoplay
    stopAutoplay,    // Stop autoplay
} = useCarousel(options)
```

### Options

| Prop | Type | Default | Description |
|------|------|--------|------|
| `loop` | `MaybeRefOrGetter<boolean \| undefined>` | `false` | Whether to enable loop scrolling |
| `autoplay` | `MaybeRefOrGetter<boolean \| undefined>` | `false` | Whether to enable autoplay |
| `autoplayDelay` | `MaybeRefOrGetter<number \| undefined>` | `3000` | Autoplay interval in milliseconds |
| `autoplayPaused` | `MaybeRefOrGetter<boolean \| undefined>` | `false` | Temporarily pause autoplay for conditions such as hover or focus |

### Return Values

| Prop | Type | Description |
|------|------|------|
| `emblaRef` | `Ref<HTMLElement \| undefined>` | Ref to bind to the carousel container (pass to the container element in `<template>`) |
| `selectedIndex` | `Ref<number>` | Currently selected slide index |
| `scrollSnaps` | `Ref<number[]>` | All scrollable snap positions |
| `canScrollPrev` | `ComputedRef<boolean>` | Whether scrolling backward is possible (in non-loop mode, `false` when at the first slide) |
| `canScrollNext` | `ComputedRef<boolean>` | Whether scrolling forward is possible (in non-loop mode, `false` when at the last slide) |
| `scrollPrev()` | `() => void` | Scroll to the previous slide |
| `scrollNext()` | `() => void` | Scroll to the next slide |
| `scrollTo(index)` | `(index: number) => void` | Scroll to the specified index |
| `startAutoplay()` | `() => boolean` | Request autoplay and return `true` if the viewport and Embla are ready and the timer starts |
| `stopAutoplay()` | `() => void` | Stop autoplay |

> Note: `useCarousel` registers Embla events internally in `onMounted` and cleans up listeners and timers in `onUnmounted`. It must be called at the top level of `setup`.

## Programmatic Control

Carousel exposes a set of methods and state via `defineExpose`, allowing you to actively control the carousel's scrolling and read its current state from the parent component through a component `ref`, without needing to take over the Embla instance yourself.

```vue
<script setup>
import { ref } from 'vue'
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'

const carouselRef = ref()
</script>

<template>
    <Carousel ref="carouselRef" :loop="true">
        <CarouselItem v-for="i in 5" :key="i">
            <div class="w-full h-full flex items-center justify-center">Slide {{ i }}</div>
        </CarouselItem>
    </Carousel>

    <div class="flex gap-2 mt-4">
        <button @click="carouselRef?.scrollPrev()">Previous</button>
        <button @click="carouselRef?.scrollNext()">Next</button>
        <button @click="carouselRef?.scrollTo(0)">Go to first</button>
    </div>
</template>
```

## API Reference

<span id="exposed-api"></span>
<span id="carousel-1"></span>
<span id="carouselitem"></span>
<span id="carousel-2"></span>
<span id="carouselitem-1"></span>
<span id="base-props"></span>
<span id="exposed-api-1"></span>
<span id="slots-1"></span>

<ComponentApi name="carousel" />

## Carousel Enhanced Features

`Carousel` includes **thumbnail navigation**, **autoplay indicators** (progress bar / dots / fraction), and **parallax animation** effects, suitable for image galleries, product showcases, and other scenarios requiring richer interaction.

### Usage

```vue
<script setup>
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'
</script>

<template>
    <Carousel
        :loop="true"
        :autoplay="true"
        :autoplay-delay="3000"
        size="md"
        :thumbnails="{ show: true, position: 'bottom', size: 'sm', gap: 8, highlightCurrent: true }"
        :autoplay-indicator="{ type: 'progress', position: 'top', pauseOnHover: true }"
        :parallax="{ enabled: true, scale: 1.05, opacity: true, duration: 400 }"
    >
        <CarouselItem v-for="slide in slides" :key="slide.label">
            <div class="w-full h-full flex items-center justify-center">{{ slide.label }}</div>
        </CarouselItem>
    </Carousel>
</template>
```

### CarouselThumbnails

| Prop | Type | Default | Description |
|------|------|--------|------|
| `show` | `boolean` | `false` | Whether to show thumbnails |
| `position` | `'bottom' \| 'left' \| 'right'` | `'bottom'` | Thumbnail position |
| `size` | `'sm' \| 'md' \| 'lg'` | `'sm'` | Thumbnail size |
| `gap` | `number` | `8` | Thumbnail gap in pixels |
| `highlightCurrent` | `boolean` | `true` | Whether to highlight the current thumbnail |

### AutoplayIndicator

| Prop | Type | Default | Description |
|------|------|--------|------|
| `type` | `'progress' \| 'dots' \| 'fraction'` | —(required) | Indicator type: progress bar / dots / fraction |
| `position` | `'top' \| 'bottom'` | — | Indicator position |
| `pauseOnHover` | `boolean` | — | Pause autoplay on mouse hover |

### ParallaxEffect

| Prop | Type | Default | Description |
|------|------|--------|------|
| `enabled` | `boolean` | `false` | Whether to enable parallax animation |
| `scale` | `number` | `1.1` | Slide scale ratio |
| `opacity` | `boolean` | `false` | Whether to enable opacity transition |
| `duration` | `number` | `300` | Animation duration in milliseconds |
| `easing` | `string` | `'ease-out'` | CSS easing function |

## Accessibility

- Arrows and page dots sit below the slide. Height presets include navigation. Except in `full` mode, the frame is at least `9rem` tall with a playback button and `8rem` with a fraction alone.
- When autoplay is available, pause or resume with the playback button. At the last slide, use the same button to restart from the beginning. A manual pause persists when you move focus, move the pointer away or switch tabs.
- If a focused navigation or playback button disappears or becomes disabled, focus moves to the current dot, current thumbnail or carousel itself.
- Navigation arrows and dots have accessible names. The current dot has `aria-current="true"`. When the dots overflow, the row scrolls horizontally to keep the current dot in view.
- Use `aria-label` or `aria-labelledby` to name the carousel and its slides. A slide defaults to its position in the set, even if several slides fit in the frame.
- Slides with less than 1% visible leave the Tab order and the accessibility tree. Setting `:aria-hidden="true"` also disables interaction within that slide.
- With arrows, navigation dots and thumbnails hidden, Tab focuses the carousel. Use Left and Right to move in the corresponding visual direction, or Home and End to reach either end. Controls inside slides keep their own keyboard behavior.
- **Motion degradation**: The component respects the `prefers-reduced-motion` system setting. When the user enables "reduce motion" (monitored by the internal `useCarousel` composable via `useReducedMotion`):
  - **Stops autoplay**: `autoplay` no longer triggers, and existing timers are cleared
  - Enabling reduced motion immediately settles the current transition. Arrows, dots, thumbnails and public navigation methods move directly to the requested slide.
  - When motion is allowed again, the next slide change uses the original transition duration. If autoplay is enabled and ready to run, the current slide gets a full interval.

Keyboard focus inside the carousel pauses autoplay. Hover also pauses playback by default when there is no indicator. With an indicator, enable `autoplayIndicator.pauseOnHover` to pause on hover. After focus and hover leave, the current slide gets a full interval. Choosing Resume or Restart takes effect immediately. Moving focus to another control or the pointer into the content applies the pause settings again.

### Enhanced Feature Notes

- Thumbnail buttons use `carousel.goToSlide` for localized names. A highlight and `aria-current="true"` identify the current thumbnail.
- The `left` and `right` options for `thumbnails.position` refer to the physical sides of the frame. The strip matches the frame height and moves below it when the container is narrower than `16rem`. Bottom thumbnails scroll horizontally in one row. The strip keeps the current thumbnail in view as slides change or the frame resizes, giving keyboard focus priority.
- **Navigation deduplication**: When thumbnails are shown, the default bottom dot navigation is automatically hidden (`showDots` and `thumbnails.show` are mutually exclusive) to avoid duplicate navigation
- **Autoplay indicators**: Progress bar / fraction / dots are decorative visual elements (`<div>`), non-interactive and do not steal focus
- **Parallax animation**: Driven by CSS variables, inherits `useCarousel`'s `prefers-reduced-motion` handling — parallax scale and opacity transitions are also disabled when reduced motion is enabled

## FAQ

**How does loop mode affect navigation?**

Looping depends on the slide widths and available space. If the slides fit in one view, the carousel hides navigation and indicators and stops its timer. If there are several scroll positions but too little content to wrap, the arrows stop at the ends. Read `canScrollPrev` and `canScrollNext` to control external buttons.

**Q: Autoplay doesn't work on certain devices. What's the cause?**

A: Autoplay pauses when the system's reduced motion preference is enabled. When the page is hidden, the carousel keeps the current slide and resets its progress. When the page is visible and other pause conditions have cleared, playback resumes from the current slide with a full interval. Switching tabs leaves autoplay stopped after a manual stop or after a non-looping carousel reaches its last slide. Call `startAutoplay()` or re-enable `autoplay` to resume when the carousel can scroll forward.

**Q: How do I execute custom logic when the carousel transitions?**

A: After obtaining the component instance via `ref`, you can watch for changes to `selectedIndex`. You can also use the `useCarousel` composable to build your own carousel UI, which exposes the full Embla event interface for registering `select`, `scroll`, and other event callbacks.
