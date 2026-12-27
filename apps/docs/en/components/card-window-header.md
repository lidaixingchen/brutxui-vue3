---
title: CardWindowHeader
description: Retro OS window title bar with tri-color status lamps, monospace uppercase title and ASCII window controls, giving cards a mechanical terminal feel.
---

# CardWindowHeader

A window title bar with three lamps, a monospace title and controls on the right. Keep it decorative or enable collapse, expand and close actions as needed.

## Preview

<ComponentPreview>
  <CardWindowHeaderDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="card-window-header" />

## Usage

### Basic Usage (Decorative)

The lamps and characters on the right are decorative by default. Set `:show-controls="false"` to hide the characters.

```vue
<script setup lang="ts">
import { CardWindowHeader } from 'brutx-ui-vue/card-window-header'
</script>

<template>
    <div class="overflow-hidden rounded-brutal border-3 border-brutal shadow-brutal">
        <CardWindowHeader title="Printer status" />
        <p class="p-4">Ready · Recycled paper loaded</p>
    </div>
</template>
```

### Interactive Control Mode

`closable`, `minimizable` and `maximizable` enable the close, minimize and maximize buttons. Update the content or window state in `@close`, `@minimize` and `@maximize`.

With `interactive-lamps` alone, all three lamps are actionable and the right side stays clear. When buttons are enabled, only the matching lamps display icons and respond to clicks.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { CardWindowHeader } from 'brutx-ui-vue/card-window-header'

const collapsed = ref(false)
</script>

<template>
    <div class="overflow-hidden rounded-brutal border-3 border-brutal shadow-brutal">
        <CardWindowHeader
            title="Print queue"
            interactive-lamps
            :minimizable="!collapsed"
            :maximizable="collapsed"
            minimize-aria-label="Collapse queue"
            maximize-aria-label="Expand queue"
            @minimize="collapsed = true"
            @maximize="collapsed = false"
        />
        <p v-show="!collapsed" class="p-4">poster.pdf · Printing</p>
    </div>
</template>
```

### Custom Actions Area Slot

The `actions` slot replaces the right side and keeps the lamp behavior intact. An empty slot restores the built-in controls or decorations.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { CardWindowHeader } from 'brutx-ui-vue/card-window-header'
import { Button } from 'brutx-ui-vue/button'

const warningsOnly = ref(false)
</script>

<template>
    <div class="overflow-hidden rounded-brutal border-3 border-brutal shadow-brutal">
        <CardWindowHeader title="Preflight">
            <template #actions>
                <Button type="button" size="sm" :pressed="warningsOnly" @click="warningsOnly = !warningsOnly">
                    Warnings only
                </Button>
            </template>
        </CardWindowHeader>
        <ul class="space-y-2 p-4">
            <li v-show="!warningsOnly">Pass · Fonts embedded</li>
            <li>Warning · Missing trim marks</li>
        </ul>
    </div>
</template>
```

## API Reference

<span id="emits"></span>

<ComponentApi name="card-window-header" />

## Accessibility

- Decorative characters and lamps stay out of the tab order. Actionable lamps have icons and support Tab, Enter and Space like the buttons on the right.
- `close-aria-label`, `minimize-aria-label` and `maximize-aria-label` each name the corresponding button and lamp.
- Switching between collapse and expand keeps focus in the same group. If you close the entire window, move focus to the reopen control or the next task.
