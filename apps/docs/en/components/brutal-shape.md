---
title: BrutalShape
description: Browse five families of SVG shapes, adjust the stroke and copy a name to decorate cards, buttons and headings.
---

# BrutalShape

Choose a category and shape, adjust the stroke and copy the name into `name`. Shapes use the accent and foreground colors of your theme.

## Preview

<ComponentPreview>
  <BrutalShapeDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="brutal-shape" />

## Usage

### Basic Totem

A numeric `size` sets the edge length in pixels. Shapes scale down in narrow containers. Use `class="max-w-none"` for a fixed size.

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <BrutalShape name="star-8" :size="44" />
</template>
```

### Color & Stroke Customization

Set the fill with `color` and the outline with `stroke`. The viewBox expands for thick strokes set as numbers, pixels or percentages below 100%. Dynamic lengths such as CSS variables keep the original viewBox.

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <BrutalShape name="lightning" :size="48" color="var(--brutal-primary)" />
        <BrutalShape name="diamond" :size="48" color="transparent" :stroke-width="6" />
    </div>
</template>
```

### Corner Sticker

Position a sticker in the corner and leave space for the card label. Links and buttons beneath it still receive clicks.

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <div class="relative rounded-brutal border-3 border-brutal bg-brutal-bg p-4 pe-16 font-black wrap-anywhere">
        <BrutalShape name="seal-badge" :size="52" class="absolute end-1 top-1 rotate-12" />
        Limited edition
    </div>
</template>
```

### Meaningful Shapes

Give the image a short name when nearby text does not convey the same information.

```vue
<script setup lang="ts">
import { BrutalShape } from 'brutx-ui-vue'
</script>

<template>
    <BrutalShape name="pixel-heart" :decorative="false" aria-label="Saved" />
</template>
```

## Shape Catalog

| Category | Names |
|----------|-------|
| Burst Stars | `star-4` · `star-5` · `star-6` · `star-8` · `star-12` · `star-16` |
| Industrial Seals | `seal-saw-16` · `seal-cog-8` · `seal-scallop-8` · `seal-badge` |
| Crosshairs | `crosshair-plus` · `crosshair-target` · `crosshair-corner` |
| Pixel Icons | `pixel-burst` · `pixel-heart` · `pixel-spark` |
| Glyphs | `lightning` · `heart` · `skull` · `thumb` · `diamond` |

Import `SHAPE_NAMES` and `getShapeCategory` from `brutx-ui-vue/brutal-shape` to list shapes and look up their categories. Unknown names produce a console warning and skip rendering.

## API Reference

<ComponentApi name="brutal-shape" />

## Accessibility

- Decorative shapes are hidden from screen readers. For a meaningful image, set `:decorative="false"` and provide `aria-label` or `aria-labelledby`.
- Place interactive shapes in a named button. Keep the shape decorative and let the button handle focus and pointer input.
