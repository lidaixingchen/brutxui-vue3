---
title: BeforeAfter Comparison Slider
description: Compare two images with a pointer or keyboard, change direction, lock the divider and handle missing images.
translated: true
---

# BeforeAfter Comparison Slider

Move the divider to compare two versions of an image. The `before` image sits underneath `after`. The slider controls how much of the after image is visible, from 0% for the original to 100% for the result.

## Demo

<ComponentPreview>
  <BeforeAfterDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="before-after" />

## Usage

The examples apply a greyscale filter to the original print. Copy `apps/docs/public/gallery/tram.webp` to your project's `public/gallery/` directory or use your own URL. To compare two different files, choose matching compositions and remove the `grayscale` class.

```vue
<script setup lang="ts">
import { BeforeAfter } from 'brutx-ui-vue'

const print = '/gallery/tram.webp'
</script>

<template>
    <BeforeAfter
        :before="print"
        :after="print"
        before-alt="Monochrome print of a coastal tram"
        after-alt="A yellow tram approaching the blue bay"
        aria-label="Compare tram print colours"
        class="[&>img]:grayscale"
    />
</template>
```

### Vertical Orientation

With `orientation="vertical"`, dragging down reveals more of the result. Use `v-model` to read or set the divider position and `disabled` to lock it.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { BeforeAfter, Button } from 'brutx-ui-vue'

const print = '/gallery/tram.webp'
const position = ref(40)
const locked = ref(false)
</script>

<template>
    <div class="grid min-w-0 gap-4">
        <BeforeAfter
            v-model="position"
            :before="print"
            :after="print"
            before-alt="Monochrome tram print"
            after-alt="Colour tram print"
            aria-label="Compare both prints"
            orientation="vertical"
            :disabled="locked"
            class="[&>img]:grayscale"
        />
        <Button type="button" variant="outline" @click="locked = !locked">
            {{ locked ? 'Unlock' : 'Lock' }} {{ position }}%
        </Button>
    </div>
</template>
```

## Variants

Both directions follow the image coordinates. Switching the page to right-to-left text keeps the same origin.

| Orientation | 0% → 100% | Reveal more |
| --- | --- | --- |
| `horizontal` | Left to right | `→` |
| `vertical` | Top to bottom | `↓` |

## API Reference

<ComponentApi name="before-after" />

## Accessibility

- Press `Tab` to focus the slider and show its focus ring. Arrow keys move the divider, `Home` goes to 0% and `End` goes to 100%. In vertical mode, `PageUp` adds 10 percentage points and `PageDown` subtracts 10.
- Use `before-alt` and `after-alt` to describe how the images differ. Reference a visible title with `aria-labelledby` or name the slider with `aria-label`. Use `aria-describedby` for instructions. The slider reports the percentage of the after image that is visible.
- A padlock marks a locked slider. Pointer and keyboard interaction resume when unlocked. With reduced motion enabled, the divider and crop follow input immediately.

## FAQ

### When does the slider appear?

The slider appears when both images are ready. If only one loads, the full frame shows that image and a status for the other. If both fail, a single error appears. Supply working URLs to restore the previous divider position.

### How do I align the images?

The initial frame is 16:9 for horizontal comparisons and 9:16 for vertical ones. The original image sets the aspect ratio once it loads. If it fails, the available after image sets the ratio. Both use `object-fit: cover`, so different aspect ratios can crop part of the image.
