---
title: Card3D
description: 3D floating card with physics-based rotation deflection and inverse shadow projection on mouse hover.
translated: true
---

# Card3D

The face tilts with the pointer while the hard shadow moves the other way. A clickable card also responds to touch and keyboard input.

## Demo

<ComponentPreview>
  <Card3DDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="card-3d" />

## Usage

```vue
<script setup lang="ts">
import { Card3D } from 'brutx-ui-vue/card-3d'
</script>

<template>
    <Card3D class="w-full max-w-sm">
        <div class="space-y-2 p-4">
            <h3 class="text-lg font-black">Print studio</h3>
            <p class="text-sm">Move the pointer from the center to an edge to see the shadow shift.</p>
        </div>
    </Card3D>
</template>
```

## Variants

### Shadow Variants

`shadow` controls the resting offset. The card reserves room for it on the right and bottom.

| Variant | Offset |
| --- | --- |
| `default` | 4 px |
| `lg` | 8 px |
| `xl` | 12 px |

`maxRotation` and `shadowOffset` set the maximum angle and shadow travel from the center to an edge. `scale` sets the target hover scale. Near a viewport edge or inside a scrolling container, the card limits its projected width to avoid horizontal scrolling.

### Color Variants

Set `variant` to `default`, `primary`, `accent` or `muted` to use the corresponding background and foreground pair from the theme.

```vue
<script setup lang="ts">
import { Card3D } from 'brutx-ui-vue/card-3d'
</script>

<template>
    <Card3D variant="primary" shadow="lg" class="w-full max-w-sm">
        <div class="p-4">
            <h3 class="text-lg font-black">Screen printing</h3>
            <p>Saturday afternoon · Studio</p>
        </div>
    </Card3D>
</template>
```

## Clickable

Enable `clickable` to emit `click` on a pointer click, an Enter press or a Space release. Holding the key triggers one action. Standalone clicks from assistive technology work too.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Card3D } from 'brutx-ui-vue/card-3d'

const selected = ref(false)
</script>

<template>
    <Card3D
        clickable
        aria-label="Letterpress"
        :aria-pressed="selected"
        :variant="selected ? 'accent' : 'default'"
        @click="selected = !selected"
    >
        <div class="space-y-2 p-4">
            <p class="text-lg font-black">Letterpress</p>
            <p>{{ selected ? 'Selected. Activate to clear.' : 'Select session' }}</p>
        </div>
    </Card3D>
</template>
```

## API Reference

<ComponentApi name="card-3d" />

## Accessibility

- The group has a localized name. Use `aria-label` or `aria-labelledby` to name the primary action, especially on an image-only card.
- When the card contains other controls, the primary action gets a separate button named from the heading when available. The other controls act independently.
- Touch scrolling and reduced motion keep the face still while preserving activation. `disabled` turns off both tilt and the primary action.
