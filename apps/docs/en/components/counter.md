---
title: Counter
description: Number scrolling animation component based on requestAnimationFrame, supporting easing functions, prefixes, suffixes, and thousand separators. Ideal for displaying statistics.
translated: true
---

# Counter

Use `Counter` to show a change from a starting value to a target. Playback starts on mount by default. With reduced motion enabled, the target appears immediately. Long readings adapt to the available width and can wrap at group boundaries.

## Demo

<ComponentPreview>
  <CounterDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="counter" />

## Usage

```vue
<script setup lang="ts">
import { Counter } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Counter title="Posters" :from="8600" :to="12800" card size="lg" />
        <Counter title="Delivery rate" :to="99.9" :decimals="1" suffix="%" />
    </div>
</template>
```

### Custom Component Prefix/Suffix

A component can replace the text prefix or suffix. Set `animate-prefix` or `animate-suffix` to `false` to show the corresponding text instead. Name the unit in the title when using an icon.

```vue
<script setup lang="ts">
import { Counter } from 'brutx-ui-vue'
import { DollarSign, Percent } from '@lucide/vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Counter title="Sales in USD" prefix="$" :to="12800" :prefix-component="DollarSign" />
        <Counter title="Completion rate" :to="98" suffix="%" :suffix-component="Percent" />
    </div>
</template>
```

## Variants

`variant` controls the text color. The `primary`, `accent`, `success` and `danger` variants mix theme colors with the foreground. Check contrast when using a custom surface.

```vue
<script setup lang="ts">
import { Counter } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap gap-4">
        <Counter :to="128" />
        <Counter :to="128" variant="primary" />
        <Counter :to="128" variant="accent" />
        <Counter :to="128" variant="success" />
        <Counter :to="128" variant="danger" />
    </div>
</template>
```

## Sizes

| Size | Description |
|------|------|
| `sm` | Small font size |
| `md` | Default font size |
| `lg` | Large font size |
| `xl` | Extra large font size |

## Programmatic Control

Set `:auto-start="false"` to hold the value at `from`. Call `play()` to start and `stop()` to hold the current reading. Calling `play()` again restarts from `from`. Reaching the target emits `complete`. Stopping manually leaves the current value in place.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Counter } from 'brutx-ui-vue'

const counter = ref<InstanceType<typeof Counter>>()
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Counter ref="counter" title="Sheets printed" :to="500" :auto-start="false" />
        <div class="flex flex-wrap gap-3">
            <Button @click="counter?.play()">Play from start</Button>
            <Button variant="outline" @click="counter?.stop()">Stop</Button>
        </div>
    </div>
</template>
```


## API Reference

<span id="exposed-api"></span>

<ComponentApi name="counter" />

## Accessibility

- Screen readers can access the target during playback. Once stopped or complete, the reading exposes the current value.
- Label stop and replay actions clearly. Keep completion feedback available with reduced motion enabled.
