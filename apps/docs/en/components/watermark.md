---
title: Watermark
description: Tile text, seals, or images over content with adjustable rotation and spacing. Controls remain interactive.
---

# Watermark

Tile text, a seal, or an image across a proof or report. The watermark lets pointer events through, so readers can select text and use controls.

## Preview

<ComponentPreview>
  <WatermarkDemo />
</ComponentPreview>

Edit the watermark and drag the slider or use the arrow keys to adjust the angle. Clear the text to see the original proof.

## Installation

<InstallationTabs componentName="watermark" />

## Usage

### Text watermark

The pattern covers the host area. Give the content enough height to show the repeating tiles.

```vue
<script setup lang="ts">
import { Watermark } from 'brutx-ui-vue/watermark'
</script>

<template>
    <Watermark content="PROOF">
        <article class="min-h-48 p-6">
            <h3 class="text-xl font-black">Night Ride</h3>
            <p>A3 poster · Two colors</p>
        </article>
    </Watermark>
</template>
```

### Multiple lines and rotation

Pass an array for multiple lines. Long words wrap at grapheme boundaries and each tile fits the rotated pattern. Use `gap` to control horizontal and vertical spacing.

```vue
<script setup lang="ts">
import { Watermark } from 'brutx-ui-vue/watermark'

const gap: [number, number] = [36, 40]
</script>

<template>
    <Watermark
        :content="['PROOF', '#024']"
        :rotate="-15"
        :gap="gap"
        :font="{ fontSize: '1em', fontWeight: 'bold' }"
    >
        <p class="min-h-56 p-6">Check the poster size and print quantity.</p>
    </Watermark>
</template>
```

### Seal

Use `seal` to add a double ring and a star to the text. Include important status information in the content too.

```vue
<script setup lang="ts">
import { Watermark } from 'brutx-ui-vue/watermark'
</script>

<template>
    <Watermark seal content="CHECKED" :rotate="0">
        <p class="min-h-52 p-6 font-bold">Print specifications checked. Scheduling is pending.</p>
    </Watermark>
</template>
```

### Images and fallback text

Pass an image URL or data URL to `image`. Set `width` and `height` to match the image aspect ratio. Cross-origin images need to allow anonymous requests. The component shows `content` while loading or after an error, and hides the layer when that text is blank.

## API Reference

<span id="watermark-1"></span>

<ComponentApi name="watermark" />

### WatermarkFont Type Definitions

```ts
interface WatermarkFont {
    color?: string
    fontSize?: number | string
    fontWeight?: 'normal' | 'light' | 'weight' | 'bold' | number
    fontStyle?: 'normal' | 'italic' | 'oblique'
    fontFamily?: string
}
```

Text uses the theme foreground at 15% opacity by default. An explicit color uses its own opacity. Font sizes accept numbers, `px`, `em`, `rem`, and `pt`. The component resolves `em` against the host and `rem` against the document root. You can use numeric weights. The `light` value maps to 300 and `weight` renders as normal.

## Layer behavior

- The `zIndex` value applies within the host. Use `overflow-hidden` on an outer container to clip the slot content.
- Text and seals use SVG when Canvas is unavailable.
- With `MutationObserver` support, the component can rebuild a removed or restyled decorative layer. A watermark labels content. It cannot prevent screenshots or copying.

## Accessibility

Assistive technology skips the decorative layer. Check text contrast in light and dark themes and keep keyboard focus indicators visible.
