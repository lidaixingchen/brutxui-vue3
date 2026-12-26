---
title: Backtop
description: Scroll-to-top shortcut button supporting throttle optimization and high-contrast retro borders.
---

# Backtop

A shortcut button that returns the page or a scrollable panel to the top.

## Preview

<ComponentPreview>
  <BacktopDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="backtop" />

## Usage

### Basic Global Usage

Include `<Backtop>` inside your main wrapper template. The shortcut button appears automatically once page scroll offset passes 200px.

```vue
<script setup lang="ts">
import { Backtop } from 'brutx-ui-vue'

const ROW_COUNT = 60
const VISIBILITY_HEIGHT = 200
</script>

<template>
    <p v-for="row in ROW_COUNT" :key="row" class="p-3">Item {{ row }}</p>
    <Backtop :visibility-height="VISIBILITY_HEIGHT" />
</template>
```

### Local Target Scroll Container

Place the scroll container and the button inside a positioned parent so the button stays in view. Pass a selector or an element reference to `target`. Set `tabindex="0"` on the container to resume keyboard navigation there after activating the button.

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Backtop } from 'brutx-ui-vue'

const targetId = useId()
const ROW_COUNT = 20
const VISIBILITY_HEIGHT = 100
</script>

<template>
    <div class="relative">
        <div
            :id="targetId"
            role="region"
            aria-label="Item list"
            tabindex="0"
            class="h-60 overflow-y-auto border-3 border-brutal"
        >
            <p v-for="row in ROW_COUNT" :key="row" class="p-3">Item {{ row }}</p>
        </div>
        <Backtop :target="'#' + targetId" :visibility-height="VISIBILITY_HEIGHT" />
    </div>
</template>
```

### Custom Positioning and Themes

Apply customized alignment offsets via `right` or `bottom` coordinates, and toggle color layouts by modifying `variant`.

```vue
<script setup lang="ts">
import { Backtop } from 'brutx-ui-vue'

const ROW_COUNT = 60
const VISIBILITY_HEIGHT = 150
const INSET = 80
</script>

<template>
    <p v-for="row in ROW_COUNT" :key="row" class="p-3">Item {{ row }}</p>
    <Backtop variant="accent" :right="INSET" :bottom="INSET" :visibility-height="VISIBILITY_HEIGHT" />
</template>
```

## API Reference

<span id="backtop-1"></span>
<span id="backtop-2"></span>

<ComponentApi name="backtop" />

## Accessibility

- **Keyboard**: The button supports focus with Tab and activation with Enter or Space.
- **ARIA Semantics**: The button uses the localized `backtop.backToTop` message as its accessible name.
- By default, the button scrolls smoothly. With **reduced motion** enabled, it jumps to the top immediately.
