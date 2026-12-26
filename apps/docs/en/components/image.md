---
title: Image
description: Neo-brutalist image component with lazy loading, fallback, and a full-featured preview viewer.
translated: true
---

# Image

Neo-brutalist image display component with IntersectionObserver lazy loading, fallback image support, and a full-screen preview modal featuring zoom, rotate, flip, and drag interactions — all wrapped in bold borders, hard shadows, and diagonal stripe placeholder backgrounds.

## Demo

<ComponentPreview>
  <ImageDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="image" />

## Usage

### Basic Usage

Pass `src` and `alt` to render an image. Use `fit` to control how the image fills its container:

```vue
<script setup>
import { Image } from 'brutx-ui-vue'
</script>

<template>
    <Image src="/photo.jpg" alt="Sample image" fit="cover" class="w-64 h-48" />
</template>
```

### Lazy Loading

Use `loading="lazy"` to load an image when it enters the viewport. Reserve its aspect ratio to keep the content below it in place during loading. The example uses `aspect-8/5` for an 800 × 500 image. Adjust the ratio when changing the asset.

```vue
<template>
    <div class="w-full aspect-8/5">
        <Image src="/large-photo.jpg" alt="Mountain trail" loading="lazy" class="block" />
    </div>
</template>
```

### Fallback Image

When the primary image fails to load, the component automatically switches to the `fallback` URL:

```vue
<template>
    <Image
        src="/broken-url.jpg"
        alt="Fallback demo"
        fallback="/fallback.jpg"
        class="w-64 h-48"
    />
</template>
```

### Image Preview

Enable `preview` to open a full-screen preview when you click the thumbnail. Pass `previewSrcList` to navigate between images.

```vue
<script setup>
import { Image } from 'brutx-ui-vue'

const images = ['/photo1.jpg', '/photo2.jpg', '/photo3.jpg']
</script>

<template>
    <div class="flex gap-4">
        <Image
            v-for="img in images"
            :key="img"
            :src="img"
            :alt="img"
            :preview="true"
            :preview-src-list="images"
            class="w-32 h-32"
        />
    </div>
</template>
```

The preview modal supports the following interactions:
- Zoom in / zoom out (via toolbar buttons, step controlled by `zoomRate`)
- Rotate left / right by 90°
- Horizontal flip
- Drag with the mouse or swipe with one finger to see parts of the zoomed image beyond the preview frame. Zooming out recenters each axis as it fits inside the frame.
- `ArrowLeft` / `ArrowRight` to navigate between images
- `Escape` to close the preview
- Set `hideOnClickModal` to `true` to close by clicking the backdrop

### Custom Placeholder and Error Slots

Use the `placeholder` and `error` slots to customize loading and failure states:

```vue
<template>
    <Image src="/photo.jpg" alt="Custom slots example" class="w-64 h-48">
        <template #placeholder>
            <div class="absolute inset-0 flex items-center justify-center bg-brutal-muted">
                <span class="font-bold">Loading...</span>
            </div>
        </template>
        <template #error>
            <div class="absolute inset-0 flex items-center justify-center bg-brutal-destructive/10">
                <span class="text-brutal-destructive font-bold">Failed to load</span>
            </div>
        </template>
    </Image>
</template>
```

## Data Types

```ts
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

- Reach a previewable thumbnail with `Tab` and press `Enter` or `Space` to open it. Use the left and right arrows to switch images. `Escape` closes the preview and restores focus to the thumbnail, or to the image container if loading failed.
- **ARIA Attributes**: Close, previous, and next buttons in the preview modal all include `aria-label` attributes. Always provide meaningful `alt` text for screen readers and when images fail to load
- **Focus Management**: The preview modal uses reka-ui's `FocusScope` component with `trapped` and `loop` modes, preventing focus from escaping the modal

## FAQ

**Q: The image doesn't appear when `loading="lazy"` is set?**

A: Lazy loading relies on IntersectionObserver, which requires the component container to have definite dimensions (set via `class` or a parent container). If the container has zero dimensions, the IntersectionObserver callback will never fire.

**Q: How do I navigate between images in the preview?**

A: Pass a `previewSrcList` array and use the arrow buttons or arrow keys to cycle through it. On open, the viewer selects the entry matching `src`, or starts at `initialIndex` clamped to the first or last entry when needed. An empty list previews the current thumbnail.

**Q: What happens when a preview image fails to load?**

A: When the thumbnail uses `fallback`, the single-image preview and the gallery entry matching `src` use the same fallback. Other gallery entries keep their own URLs. If a gallery image fails to load, the viewer displays an error and disables zoom, rotation, and flipping. You can still switch images or close the viewer. The thumbnail’s `error` event only reports failures in the thumbnail itself.

**Q: What happens if the `fallback` image also fails to load?**

A: The component displays the `error` slot or the default error placeholder and emits `error`. If the primary and fallback resolve to the same URL, one failure is enough to enter the error state. Set a different `fallback` to load another image.
