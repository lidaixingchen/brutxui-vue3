---
title: Slider
description: A sliding input component for continuous value range adjustment or drag input.
translated: true
---

# Slider

A neo-brutalist style slider built on top of reka-ui's Slider primitive, with v-model support.

## Demo

<ComponentPreview>
  <SliderDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="slider" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Slider } from 'brutx-ui-vue'

const value = ref([50])
</script>

<template>
    <Slider v-model="value" aria-label="Volume" />
</template>
```

### Range Slider

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Slider } from 'brutx-ui-vue'

const value = ref([25, 75])
</script>

<template>
    <Slider v-model="value" aria-label="Price range" />
</template>
```

### With Min/Max

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Slider } from 'brutx-ui-vue'

const value = ref([500])
</script>

<template>
    <Slider v-model="value" aria-label="Budget" :max="1000" :step="50" />
</template>
```

### Disabled State

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Slider } from 'brutx-ui-vue'

const value = ref([50])
</script>

<template>
    <Slider v-model="value" aria-label="Fixed volume" disabled />
</template>
```

### Orientation

Use the `orientation` prop to switch between horizontal (`horizontal`) or vertical (`vertical`) layout. This prop is passed through to the reka-ui primitive. Vertical mode requires a height to be set on the container.

Vertical sliders increase from bottom to top by default. With `inverted`, the minimum is at the top and moving down increases the value. On horizontal sliders, `inverted` reverses the reading direction. Tick marks, the fill and the tooltip follow the thumb direction.

Horizontal sliders follow the configured reading direction or their parent. Set `dir="ltr"` or `dir="rtl"` for an explicit direction. Let the height of a horizontal slider and the width of a vertical slider adjust to the thumb.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Slider } from 'brutx-ui-vue'

const value = ref([50])
</script>

<template>
    <div class="h-48">
        <Slider v-model="value" aria-label="Gain" orientation="vertical" />
    </div>
</template>
```

### Tick Marks

Pass a numeric array to the `marks` prop to render tick marks at the corresponding positions on the track.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Slider } from 'brutx-ui-vue'

const value = ref([50])
</script>

<template>
    <Slider v-model="value" aria-label="Brightness" :marks="[0, 25, 50, 75, 100]" />
</template>
```

### Tooltip on Drag

Enable `showTooltip` to display the value while hovering, dragging or focusing the thumb with the keyboard.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Slider } from 'brutx-ui-vue'

const value = ref([50])
</script>

<template>
    <Slider v-model="value" aria-label="Volume" show-tooltip />
</template>
```

## API Reference

<ComponentApi name="slider" />

## Accessibility

- **Keyboard**: Supports arrow keys to adjust the value, `Home` / `End` to jump to min/max
- **ARIA Attributes**: Automatically manages `aria-valuemin`, `aria-valuemax`, `aria-valuenow`, `aria-orientation`, etc.
- **Focus Management**: The slider can be focused via the Tab key

## Exposed Methods (defineExpose)

Use a component ref to call `setValue` and request a new slider value from the parent:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Slider } from 'brutx-ui-vue'

const center = 50
const value = ref([center])
const slider = ref<InstanceType<typeof Slider> | null>(null)
</script>

<template>
    <div class="min-w-0 space-y-3">
        <Slider ref="slider" v-model="value" aria-label="Balance" />
        <Button type="button" @click="slider?.setValue([center])">Reset to center</Button>
    </div>
</template>
```
