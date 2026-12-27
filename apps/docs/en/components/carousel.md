---
title: Carousel
description: Navigate slides with arrows, thumbnails or swipes. Add looping, autoplay controls or custom navigation.
translated: true
---

# Carousel

Wrap each slide in a `CarouselItem` inside a `Carousel`. Readers can swipe, step through the slides with arrows or jump to a position using a dot or thumbnail.

## Demo

<ComponentPreview>
  <CarouselDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="carousel" />

## Usage

```vue
<script setup lang="ts">
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'

const stops = ['Old town', 'Coast', 'Camp']
</script>

<template>
    <Carousel aria-label="Stops on the route" size="sm">
        <CarouselItem v-for="stop in stops" :key="stop">
            <div class="grid h-full place-items-center bg-brutal-accent p-3 text-xl font-black text-brutal-accent-foreground">
                {{ stop }}
            </div>
        </CarouselItem>
    </Carousel>
</template>
```

## Sizes

The frame includes arrows, dots and playback controls. To reserve space for a gallery with a known aspect ratio, use the default size and set the ratio on the image.

| Size | Frame height |
| --- | --- |
| `default` | Grows with its content |
| `sm` | `12rem` |
| `md` | `16rem` |
| `lg` | `24rem` |
| `full` | Fills a parent with a defined height |

## Sub-components

| Component | Description |
|------|------|
| `Carousel` | Carousel container, manages scroll logic and navigation controls |
| `CarouselItem` | Single slide container |

## Composables

For a custom layout, call `useCarousel` at the top level of `setup`. Bind `emblaRef` to the clipping viewport, then place a horizontal track directly inside it. Each item here occupies one page. This example is text only. For slides with links or buttons, the component above manages focus for offscreen content.

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
import { useCarousel } from 'brutx-ui-vue/useCarousel'

const stops = ['Old town', 'Coast', 'Camp']
const { emblaRef, selectedIndex, canScrollPrev, canScrollNext, scrollPrev, scrollNext } = useCarousel({ loop: true })
</script>

<template>
    <div role="group" aria-label="Custom route" class="space-y-3">
        <div ref="emblaRef" class="overflow-hidden border-3 border-brutal">
            <div class="flex touch-pan-y touch-pinch-zoom">
                <div
                    v-for="(stop, i) in stops"
                    :key="stop"
                    class="w-full min-w-0 shrink-0 p-6 text-center font-black"
                    :aria-hidden="selectedIndex !== i"
                >
                    {{ stop }}
                </div>
            </div>
        </div>
        <div class="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" size="sm" :disabled="!canScrollPrev" @click="scrollPrev">Previous</Button>
            <span class="font-mono font-bold tabular-nums" aria-live="polite">{{ selectedIndex + 1 }} / {{ stops.length }}</span>
            <Button type="button" size="sm" :disabled="!canScrollNext" @click="scrollNext">Next</Button>
        </div>
    </div>
</template>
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
| `selectedIndex` | `Readonly<Ref<number>>` | Current zero-based snap index. A snap can include multiple slides |
| `scrollSnaps` | `DeepReadonly<Ref<readonly number[]>>` | All scrollable snap positions |
| `canScrollPrev` | `ComputedRef<boolean>` | Whether scrolling backward is possible (in non-loop mode, `false` when at the first slide) |
| `canScrollNext` | `ComputedRef<boolean>` | Whether scrolling forward is possible (in non-loop mode, `false` when at the last slide) |
| `scrollPrev()` | `() => void` | Scroll to the previous slide |
| `scrollNext()` | `() => void` | Scroll to the next slide |
| `scrollTo(index)` | `(index: number) => void` | Scroll to the specified index |
| `startAutoplay()` | `() => boolean` | Request autoplay and return `true` if the viewport and Embla are ready and the timer starts |
| `stopAutoplay()` | `() => void` | Stop autoplay |

> `useCarouselEnhanced` adds a read-only `autoplayProgress` to these controls. Enable `trackProgress` to measure each playback interval on a scale of 0 to 100.

## Programmatic Control

Read the current index through the component ref and use the stop names as shortcuts. When the carousel itself has focus, the arrow keys, Home and End also work.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { Carousel, CarouselItem } from 'brutx-ui-vue/carousel'

const stops = ['Old town', 'Coast', 'Camp']
const carousel = ref<InstanceType<typeof Carousel>>()
const current = computed(() => carousel.value?.selectedIndex ?? 0)
</script>

<template>
    <Carousel ref="carousel" aria-label="Travel route" :show-arrows="false" :show-dots="false">
        <CarouselItem v-for="(stop, i) in stops" :key="stop">
            <div class="bg-brutal-secondary p-6 text-center font-black text-brutal-secondary-foreground">
                {{ i + 1 }} · {{ stop }}
            </div>
        </CarouselItem>
    </Carousel>
    <div class="mt-4 flex flex-wrap justify-center gap-3">
        <Button
            v-for="(stop, i) in stops"
            :key="stop"
            type="button"
            size="sm"
            :variant="i === current ? 'accent' : 'outline'"
            :aria-current="i === current ? 'true' : undefined"
            @click="carousel?.scrollTo(i)"
        >
            {{ stop }}
        </Button>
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

The gallery below combines autoplay, pause and thumbnail navigation. The `thumbnail` slot renders the whole strip. It receives the current snap `index` and a `scrollTo` function. Give each button an accessible name and mark the current one with `aria-current`.

### Usage

Copy `apps/docs/public/gallery/` to your app's `public/gallery/` or supply your own poster URLs and alternative text.

```vue
<script setup lang="ts">
import { Button, Carousel, CarouselItem, Image } from 'brutx-ui-vue'

const viewingTimeMs = 6000
const prints = [
    { src: '/gallery/tram.webp', title: 'Coastal tram', alt: 'A yellow tram descending a hill by the sea' },
    { src: '/gallery/lighthouse.webp', title: 'On the headland', alt: 'Waves below a red and white lighthouse' },
    { src: '/gallery/camp.webp', title: 'Lakeside camp', alt: 'An orange tent below snowy peaks' },
]
</script>

<template>
    <Carousel
        aria-label="Travel posters"
        loop
        autoplay
        :autoplay-delay="viewingTimeMs"
        :thumbnails="{ show: true }"
        :autoplay-indicator="{ type: 'progress', pauseOnHover: true }"
        :parallax="{ enabled: true, opacity: true }"
    >
        <CarouselItem v-for="print in prints" :key="print.src">
            <Image :src="print.src" :alt="print.alt" class="block aspect-3/2 h-auto rounded-none border-0 shadow-none" />
        </CarouselItem>
        <template #thumbnail="{ index, scrollTo }">
            <Button
                v-for="(print, i) in prints"
                :key="print.src"
                type="button"
                :variant="i === index ? 'accent' : 'outline'"
                :aria-current="i === index ? 'true' : undefined"
                :aria-label="print.title"
                class="h-auto min-w-0 flex-1 p-1"
                @click="scrollTo(i)"
            >
                <img :src="print.src" alt="" draggable="false" class="block aspect-3/2 w-full min-w-0 object-cover">
            </Button>
        </template>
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
| `position` | `'top' \| 'bottom'` | — | Progress and fractions default to the top. Dots default to the bottom |
| `pauseOnHover` | `boolean` | — | Hover pauses playback by default when no indicator is configured. With an indicator, set this to `true` to opt in |

### ParallaxEffect

| Prop | Type | Default | Description |
|------|------|--------|------|
| `enabled` | `boolean` | `false` | Whether to enable parallax animation |
| `scale` | `number` | `1.1` | Positive initial scale of the incoming content |
| `opacity` | `boolean` | `false` | Whether to enable opacity transition |
| `duration` | `number` | `300` | Animation duration in milliseconds |
| `easing` | `string` | `'ease-out'` | A single CSS easing function. An invalid value shows the content immediately |

## Accessibility

- Dragging pauses playback. When you release or cancel the gesture, a fresh interval starts if focus and hover allow it. Vertical swipes still scroll the page.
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
- The effect applies to direct child elements of `CarouselItem`. Wrap an image and caption in a block to scale and fade them together. Items already in view stay still. Focus, reduced motion or a `duration` of 0 shows the content immediately.

## FAQ

**How does loop mode affect navigation?**

Looping depends on the slide widths and available space. If the slides fit in one view, the carousel hides navigation and indicators and stops its timer. If there are several scroll positions but too little content to wrap, the arrows stop at the ends. Read `canScrollPrev` and `canScrollNext` to control external buttons.

**Why did autoplay pause?**

Check reduced motion, keyboard focus and hover. Switching to another tab also pauses playback. When you return, the interval restarts if playback is allowed, you have not stopped it manually and there is another page. For a non-looping carousel, use the restart button or call `scrollTo(0)` followed by `startAutoplay()`.

**How do I react to a page change?**

In the programmatic example, import `watch` from `vue` and use `watch(current, handleChange)` to observe changes. With `useCarousel`, watch the returned `selectedIndex` directly. The index describes the target position, so the transition can still be running.
