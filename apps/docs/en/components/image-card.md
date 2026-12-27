---
title: ImageCard
description: Polaroid-style image card with a solid hard-edged frame and hard shadow, built-in aspect ratio locking and a high-contrast label footer.
---

# ImageCard

Frame a picture with a bold border, a hard shadow and an optional caption. The frame keeps its aspect ratio while the picture loads. The caption stays in place if the image fails.

## Preview

<ComponentPreview>
  <ImageCardDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="image-card" />

## Usage

### Basic Usage

The default frame is 4∶3. Use `title` for a short heading and `description` for details. Copy the illustrations from `apps/docs/public/gallery/` in the docs project to your app’s `public/gallery/` or use your own images.

```vue
<script setup lang="ts">
import { ImageCard } from 'brutx-ui-vue/image-card'
</script>

<template>
    <ImageCard
        class="max-w-xs"
        src="/gallery/tram.webp"
        alt="A yellow tram on the road to the harbour"
        title="Coastal tram"
        description="The last stop is the harbour."
    />
</template>
```

### Aspect Ratio & Footer Accent

Choose `4/3`, `video` (16∶9) or `square` (1∶1) for `aspect`. Images are cropped from the centre to fill the frame. `accent` sets both the caption background and the foreground colour.

```vue
<script setup lang="ts">
import { ImageCard } from 'brutx-ui-vue/image-card'
</script>

<template>
    <ImageCard
        class="max-w-xs"
        src="/gallery/lighthouse.webp"
        alt="Waves breaking below a red and white lighthouse"
        aspect="square"
        accent="success"
        title="On the headland"
    />
</template>
```

### Custom Footer Slot

The default slot replaces the caption. Let the details wrap on narrow screens or show them on demand.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { ImageCard } from 'brutx-ui-vue/image-card'

const showCaption = ref(true)
</script>

<template>
    <div class="grid max-w-xs gap-4">
        <ImageCard
            src="/gallery/camp.webp"
            alt="An orange tent beside a lake under a crescent moon"
            accent="accent"
        >
            <template v-if="showCaption" #default>
                <div class="flex flex-wrap justify-between gap-2 font-mono text-sm font-bold">
                    <span>Lakeside camp</span>
                    <span>Night series</span>
                </div>
            </template>
        </ImageCard>
        <Button type="button" variant="outline" size="sm" class="justify-self-start" @click="showCaption = !showCaption">
            {{ showCaption ? 'Hide caption' : 'Show caption' }}
        </Button>
    </div>
</template>
```

## API Reference

<ComponentApi name="image-card" />

::: tip Image-only frames
Leave the title, description and default slot empty to display only the image. The caption and its divider disappear together.
:::

## Accessibility

- Give informative images descriptive `alt` text. Assistive technology can still access the description and failure state if loading fails. Use an empty `alt` for decoration. The caption remains available.
- A `figure` and its `figcaption` keep the picture and its caption together. Hovering lifts the card. To offer a detail view, put a labelled link or button in the caption.
