---
title: GlitchText
description: Add a color offset to a headline with click, hover, timed or manual playback and reduced motion support.
translated: true
---

# GlitchText

Press the headline to toggle its color offset. Edit the text and try different directions and speeds. The text and its click target stay in place during playback.

## Demo

<ComponentPreview>
  <GlitchTextDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="glitch-text" />

## Usage

```vue
<script setup lang="ts">
import { GlitchText } from 'brutx-ui-vue'
</script>

<template>
    <GlitchText text="SIGNAL LOST" trigger="click" class="text-3xl" />
</template>
```

## Variants

### Trigger Modes

| Mode | Behavior |
| --- | --- |
| `hover` | Play while the pointer is over the text. This is the default for decorative text. |
| `click` | Toggle with a click, tap, Enter or Space. |
| `autoplay` | Play at each `interval` and pause on hover. Give users a stop control that switches to `none`. |
| `none` | Call `play()` and `stop()` on the component ref. |

### Speed Variants

| Speed | CSS Variable Value |
| ---- | --------- |
| `slow` | `--glitch-duration: 800ms` |
| `medium` | `--glitch-duration: 300ms` (default) |
| `fast` | `--glitch-duration: 100ms` |

### Tear Directions

Use `horizontal` for a sideways offset, `vertical` for an up-and-down offset or `both` for a diagonal offset.

```vue
<script setup lang="ts">
import { GlitchText } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <GlitchText text="Horizontal" direction="horizontal" trigger="click" />
        <GlitchText text="Vertical" direction="vertical" trigger="click" />
        <GlitchText text="Both" direction="both" trigger="click" />
    </div>
</template>
```


## Programmatic Control

Use `none` to control playback with external buttons. The effect follows the rendered slot text. A nonempty `text` sets separate text for the color offset.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, GlitchText } from 'brutx-ui-vue'

const title = ref<InstanceType<typeof GlitchText>>()
</script>

<template>
    <div class="grid min-w-0 gap-4">
        <GlitchText ref="title" trigger="none" class="text-2xl">RECEIVING</GlitchText>
        <div class="flex flex-wrap gap-3">
            <Button @click="title?.play()">Play</Button>
            <Button variant="outline" @click="title?.stop()">Stop</Button>
        </div>
    </div>
</template>
```

## API Reference

<ComponentApi name="glitch-text" />

## Accessibility

- In `click` mode the headline is a focusable button with `aria-pressed`. Place links and other controls outside it. Keyboard activation also sends a single native click.
- Reduced motion and forced colors hide the animation. Underlines and selected styles still indicate the toggle state.
