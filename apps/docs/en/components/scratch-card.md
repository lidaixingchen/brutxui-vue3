---
title: ScratchCard
description: A Canvas overlay-driven scratch card component with custom overlay support, progress callback, and keyboard accessibility.
translated: true
---

# ScratchCard

Drag a finger or mouse across the coating. The result appears once you reach the target, or you can reveal it with a key or button.

Scratched areas survive resizing, hiding and showing the card with `v-show`, and changes to the coating color.

## Demo

<ComponentPreview>
  <ScratchCardDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="scratch-card" />

## Usage

```vue
<script setup lang="ts">
import { ScratchCard } from 'brutx-ui-vue'
</script>

<template>
    <ScratchCard :percentage="35" class="w-full max-w-sm shadow-brutal">
        <div class="grid min-h-40 place-items-center bg-brutal-accent p-4 text-center font-black text-brutal-accent-foreground">
            Free poster
        </div>
    </ScratchCard>
</template>
```

### Custom Overlay

The default coating uses two theme colors in diagonal stripes. Set `overlay-color` for a solid coating and `brush-radius` for the brush radius in pixels.

```vue
<script setup lang="ts">
import { ScratchCard } from 'brutx-ui-vue'
</script>

<template>
    <ScratchCard overlay-color="royalblue" :brush-radius="28" class="max-w-sm">
        <p class="grid min-h-40 place-items-center p-4 text-center font-black">Pick any A3 print</p>
    </ScratchCard>
</template>
```

## Programmatic Control

Call `revealAll()` to reveal the result. `reset()` restores the coating and cancels any pending `completed` event. Use the read-only `isRevealed` state to change the button label.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, ScratchCard } from 'brutx-ui-vue'

const card = ref<InstanceType<typeof ScratchCard>>()
</script>

<template>
    <div class="grid min-w-0 max-w-sm grid-cols-1 gap-4">
        <ScratchCard ref="card">
            <p class="grid min-h-40 place-items-center p-4 text-center font-black">Market voucher</p>
        </ScratchCard>
        <Button class="justify-self-start" @click="card?.isRevealed ? card.reset() : card?.revealAll()">
            {{ card?.isRevealed ? 'Try again' : 'Reveal prize' }}
        </Button>
    </div>
</template>
```

## API Reference

<span id="exposed-api"></span>

<ComponentApi name="scratch-card" />

## Accessibility

- Focus the card with `Tab` and press `Enter` or `Space`. Offer a reveal button so touch users can skip dragging.
- Covered content stays hidden from assistive technology. A status message announces the reveal and `Tab` moves to controls in the result. Reset returns focus from the result to the card.
- Add instructions with `aria-describedby` alongside the built-in keyboard hint. Reduced motion skips the fade.
