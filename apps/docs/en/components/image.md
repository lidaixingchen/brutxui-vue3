---
title: Image
description: Neo-brutalist image component with lazy loading, fallback, and a full-featured preview viewer.
translated: true
---

# Image

Display images in a bold frame with a hard shadow. Reserve space while an image loads, supply a fallback and let people explore the details with touch, a mouse or a keyboard.

## Demo

<ComponentPreview>
  <ImageDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="image" />

## Usage

### Basic Usage

Describe the image with `alt`. Use `fit="cover"` to fill the frame or `fit="contain"` to show the entire image. The frame respects the width of its parent by default.

The examples use three illustrations under `/gallery/`. Copy `apps/docs/public/gallery/` from the docs project to your app’s `public/gallery/` or use your own URLs and descriptions.

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'
</script>

<template>
    <Image
        src="/gallery/tram.webp"
        alt="A yellow tram on a coastal street"
        fit="contain"
        class="block aspect-video h-auto max-w-sm"
    />
</template>
```

### Lazy Loading

With `loading="lazy"`, the request starts when the frame enters the viewport. Match the original 1536 × 1024 aspect ratio to keep nearby content in place.

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'
</script>

<template>
    <Image
        src="/gallery/lighthouse.webp"
        alt="Waves breaking below the lighthouse"
        loading="lazy"
        class="block aspect-3/2 h-auto max-w-sm"
    />
</template>
```

### Fallback Image

The example uses an empty image as the primary source. When it fails to load, the component tries the URL in `fallback`.

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'
</script>

<template>
    <Image
        src="data:image/png;base64,"
        fallback="/gallery/camp.webp"
        alt="An orange tent by a lake at dusk"
        class="block aspect-3/2 h-auto max-w-sm"
    />
</template>
```

### Image Preview

Pass the same `previewSrcList` to each thumbnail. Opening a thumbnail starts at the matching `src`. You can mix URLs and `{ src, alt }` objects. Give each image a distinct description to help people tell them apart.

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'

const prints = [
    { src: '/gallery/tram.webp', alt: 'Yellow tram on a coastal street' },
    { src: '/gallery/lighthouse.webp', alt: 'Red and white lighthouse on the rocks' },
    { src: '/gallery/camp.webp', alt: 'Orange tent beside a lake' },
]
</script>

<template>
    <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-4">
        <Image
            v-for="print in prints"
            :key="print.src"
            :src="print.src"
            :alt="print.alt"
            :preview-src-list="prints"
            preview
            class="block aspect-square h-auto"
        />
    </div>
</template>
```

- Use the toolbar to zoom, rotate by 90° in either direction or flip horizontally. `zoomRate` controls each step. Zoom ranges from 20% to 1000%.
- After zooming in, drag the image or press `Shift` with an arrow key to pan. Select the zoom percentage to reset zoom, rotation, flipping and position.
- Use the left and right arrows to switch images. Each opens in its initial view. Press `Escape` to close. Enable `hideOnClickModal` to close by selecting the backdrop.

### Custom Placeholder and Error Slots

The `placeholder` slot appears during loading. The `error` slot appears after all available sources fail. Preserve the image description in custom error content.

```vue
<script setup lang="ts">
import { Image } from 'brutx-ui-vue/image'

const description = 'Lakeside campsite'
const message = `${description} · Image failed to load`
</script>

<template>
    <Image src="data:image/png;base64," :alt="description" class="block h-44 max-w-sm">
        <template #placeholder>
            <div role="status" class="grid size-full place-items-center bg-brutal-muted font-bold">
                Loading…
            </div>
        </template>
        <template #error>
            <div role="img" :aria-label="message" class="grid size-full place-items-center bg-brutal-destructive p-3 text-center font-bold text-brutal-destructive-foreground">
                {{ message }}
            </div>
        </template>
    </Image>
</template>
```

## Data Types

```ts
type PreviewEntry = string | { src: string, alt?: string }
type ImageFit = 'fill' | 'contain' | 'cover' | 'none' | 'scale-down'
```

| Value | Description |
|-------|-------------|
| `'fill'` | Stretches to fill the container without preserving aspect ratio |
| `'contain'` | Scales to fit within the container while preserving aspect ratio |
| `'cover'` | Scales to fill the container while preserving aspect ratio (may crop) |
| `'none'` | Preserves the original size |
| `'scale-down'` | Like `contain`, but never scales up beyond the original size |

## API Reference

<ComponentApi name="image" />

## Accessibility

- Tab to a thumbnail and press `Enter` or `Space` to open it. Focus cycles within the viewer and returns to the thumbnail on close, or to its container if the thumbnail failed to load.
- Describe each image with meaningful alt text. The viewer announces the position and description on navigation. Focus stays on the current zoom button when it reaches a limit.

## FAQ

**Q: The image doesn't appear when `loading="lazy"` is set?**

Check that the frame is in view and the URL is valid. Reserve space with `aspect-3/2 h-auto` or give the parent explicit dimensions.

**Q: How do I navigate between images in the preview?**

A: Pass a `previewSrcList` array and use the arrow buttons or arrow keys to cycle through it. On open, the viewer selects the entry matching `src`, or starts at `initialIndex` clamped to the first or last entry when needed. An empty list previews the current thumbnail.

**Q: What happens when a preview image fails to load?**

A: When the thumbnail uses `fallback`, the single-image preview and the gallery entry matching `src` use the same fallback. Other gallery entries keep their own URLs. If a gallery image fails to load, the viewer displays an error and disables zoom, rotation, and flipping. Switch to another image and back to retry, or close the viewer. The thumbnail’s `error` event only reports failures in the thumbnail itself.

**Q: What happens if the `fallback` image also fails to load?**

A: The component displays the `error` slot or the default error placeholder and emits `error`. If the primary and fallback resolve to the same URL, one failure is enough to enter the error state. Set a different `fallback` to load another image.
