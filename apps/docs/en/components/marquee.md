---
title: Marquee
description: Infinite horizontal marquee banner with CSS reduced-motion support and stable SSR hydration structure.
translated: true
---

# Marquee

Loop text and images in a banner. Try a different direction, color or size. Hover over the banner or use the pause button to stop it. Links and controls switch the banner to a stationary, wrapping layout.

## Demo

<ComponentPreview>
  <MarqueeDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="marquee" />

## Usage

The `speed` value is the duration of one loop in seconds. Control `paused` from a button outside the track. With `pause-on-hover` the banner also pauses while the pointer is over it.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Marquee } from 'brutx-ui-vue'

const paused = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Marquee :speed="20" :paused="paused" pause-on-hover fade>
            <span>Weekend Print Fair</span>
            <span>Handmade Posters</span>
            <span>Indie Zines</span>
        </Marquee>
        <Button class="justify-self-start motion-reduce:hidden" @click="paused = !paused">
            {{ paused ? 'Resume scrolling' : 'Pause scrolling' }}
        </Button>
    </div>
</template>
```

## Variants

Choose `default`, `primary`, `accent` or `muted` with `variant`. Each uses a background and text color pair from the active theme.

```vue
<script setup lang="ts">
import { Marquee } from 'brutx-ui-vue'
</script>

<template>
    <Marquee variant="primary" direction="right" pause-on-hover>
        <span>Open Studios</span>
        <span>Free Entry</span>
    </Marquee>
</template>
```

## Sizes

Control text size and padding via the `size` property.

| Size | Description |
|------|------|
| `sm` | Small text, compact padding |
| `default` | Default size |
| `lg` | Large text, generous padding |

```vue
<script setup lang="ts">
import { Marquee } from 'brutx-ui-vue'
</script>

<template>
    <Marquee size="lg" variant="accent">
        <span>Weekend Market</span>
        <span>Live Screen Printing</span>
    </Marquee>
</template>
```

## API Reference

<span id="marquee-1"></span>

<ComponentApi name="marquee" />

## Accessibility

- Reduced motion stops the animation and wraps all items. It also hides the faded edges and the decorative track.
- Links, form fields, media, canvas and custom elements stay in one stationary track so focus, labels and form ownership remain intact. Place controls outside the banner to keep it moving.
- The decorative track fills after mounting and has `aria-hidden` and `inert`. Only the original track retains IDs and accessible content.

## Customization

| Variable | Default | Description |
|------|--------|------|
| `--speed` | `20s` | Single cycle animation duration, automatically set by the `speed` property |
