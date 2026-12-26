---
title: Rate
description: A rate component with high-contrast borders, custom HSL themed yellow stars, and micro-hover transitions.
---

# Rate

A rating component built on Lucide Star vector icons. Active stars feature high-saturation HSL-themed golden fills, heavy black borders, and springy hover-scaling micro-interactions.

## Preview

<ComponentPreview>
  <RateDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="rate" />

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(3)
</script>

<template>
    <Rate v-model="value" aria-label="Product rating" />
</template>
```

Rate uses the current locale for its default accessible name. Use `aria-label` to provide a custom name, or `aria-labelledby` to reference visible page text. When `aria-labelledby` is present, the external label takes precedence.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Rate } from 'brutx-ui-vue'

const id = useId()
const value = ref(3)
</script>

<template>
    <p :id="id">Product rating</p>
    <Rate v-model="value" :aria-labelledby="id" />
</template>
```

### Half Star Support

With `allow-half`, choose the leading half of a star for a half point and the other half for a full point. In a right-to-left layout, the right half gives a half point.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(2.5)
</script>

<template>
    <Rate v-model="value" aria-label="Product rating" allow-half />
</template>
```

### Max Stars Count

Change the upper limit of the rating scale (default is `5`) using the `max` property.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(6)
</script>

<template>
    <Rate v-model="value" aria-label="Product rating" :max="10" />
</template>
```

### Readonly Mode

Add `readonly` to display a rating while preventing hover previews, pointer selection, and keyboard changes.

Use `disabled` to disable the control. Switching to read-only or disabled immediately clears the preview and restores the bound rating.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Rate } from 'brutx-ui-vue'

const value = ref(3.5)
</script>

<template>
    <Rate v-model="value" aria-label="Product rating" readonly allow-half />
</template>
```

## Sizes

| Size | Description |
|------|-------------|
| `sm` | Small icons with compact spacing |
| `md` | Default icons and spacing |
| `lg` | Large icons with wider spacing |

## API Reference

<span id="rate-1"></span>
<span id="rate-2"></span>

<ComponentApi name="rate" />

## Accessibility

- **Keyboard interaction** follows the order of the stars. Right increases the rating in a left-to-right layout and Left increases it in a right-to-left layout. Up always increases the rating and Down decreases it. `Home` selects zero and `End` selects the maximum. With `allowHalf`, arrow keys use half-point steps. Read-only ratings skip the Tab order and ignore keyboard input.
- **ARIA Attributes**: The root element has `role="slider"`, `aria-valuenow` representing the current rating score, `aria-valuemin="0"`, `aria-valuemax` mapped to `max`, and `aria-readonly` indicating readonly state
- **Accessible Name**: The default name comes from the current locale. `aria-labelledby` references a visible external label and takes precedence over `aria-label`; use `aria-label` when no external label is available
- **Reduced Motion**: The stamp animation after icon selection reads `prefers-reduced-motion` and does not play when reduced motion is requested

