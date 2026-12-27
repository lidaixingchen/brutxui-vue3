---
title: NoiseBackground
description: A noise texture background component based on SVG feTurbulence filter, supporting animation effects and various configurations.
translated: true
---

# NoiseBackground

Give a card, poster, or color swatch a paper texture. Switch between two types of noise, adjust opacity, or turn on motion to see how the grain changes.

## Demo

<ComponentPreview>
    <NoiseBackgroundDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="noise-background" />

## Usage

```vue
<script setup lang="ts">
import { NoiseBackground } from 'brutx-ui-vue'
</script>

<template>
    <NoiseBackground rounded="default" :opacity="0.3" class="border-3 border-brutal bg-brutal-accent p-6 shadow-brutal">
        <span class="inline-block bg-brutal-bg px-2 py-1 font-black text-brutal-fg">Paper stock</span>
    </NoiseBackground>
</template>
```

### Animation Effects

Use `animated` to play or pause. `animation-duration` sets the cycle length in seconds and `animation-range` controls the amplitude.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, NoiseBackground } from 'brutx-ui-vue'

const playing = ref(false)
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 justify-items-start gap-4">
        <NoiseBackground :animated="playing" :animation-duration="6" :animation-range="0.2" class="w-full bg-brutal-primary p-6">
            <span class="inline-block bg-brutal-bg px-2 py-1 font-black text-brutal-fg">Fine grit</span>
        </NoiseBackground>
        <Button class="motion-reduce:hidden" @click="playing = !playing">
            {{ playing ? 'Pause animation' : 'Play animation' }}
        </Button>
    </div>
</template>
```

### Custom Noise Types

```vue
<script setup lang="ts">
import { NoiseBackground } from 'brutx-ui-vue'
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <NoiseBackground type="fractalNoise" :frequency="0.65" :opacity="0.6" class="bg-brutal-secondary p-4">
            <span class="inline-block bg-brutal-bg px-2 font-bold text-brutal-fg">Fractal noise</span>
        </NoiseBackground>
        <NoiseBackground type="turbulence" :frequency="0.045" :opacity="0.6" class="bg-brutal-secondary p-4">
            <span class="inline-block bg-brutal-bg px-2 font-bold text-brutal-fg">Turbulence</span>
        </NoiseBackground>
    </div>
</template>
```

### Rounded Variants

```vue
<script setup lang="ts">
import { NoiseBackground } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <NoiseBackground rounded="default" class="size-24 border-3 border-brutal bg-brutal-primary" />
        <NoiseBackground rounded="full" class="size-24 border-3 border-brutal bg-brutal-accent" />
    </div>
</template>
```

## API Reference

<ComponentApi name="noise-background" />

## Noise Type Reference

| Type | Description | Use Cases |
|------|-------------|-----------|
| `fractalNoise` | Fractal noise, soft and natural | General backgrounds, card decorations |
| `turbulence` | Turbulence effect, more pronounced texture | Special effects, artistic styles |

## Accessibility

- When reduced motion is on, the texture stays at its base frequency. Use `motion-reduce:hidden` on playback controls and keep color and opacity settings available.
- The texture ignores pointer events. Buttons and focus rings in the slot can extend past rounded edges. Add `overflow-hidden` to the root to clip the content too.
- Give text a solid backing so it stays legible on heavy textures.

## Customization

### Rounded Variant CSS Classes

| Variable | CSS Class |
|----------|-----------|
| `none` | `rounded-none` |
| `default` | `rounded-brutal` |
| `lg` | `rounded-brutal` |
| `full` | `rounded-full` |

## FAQ

**How can I change the grain size?**

Lower `frequency` for larger patches or raise it for finer grain. More `octaves` add detail and increase rendering cost.

**Why is the texture still when animation is enabled?**

Check the system motion preference, opacity, base frequency, amplitude, and duration. Motion runs while the texture is visible in an active tab and the settings allow a change.
