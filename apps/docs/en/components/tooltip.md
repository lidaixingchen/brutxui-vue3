---
title: Tooltip
translated: true
description: Tooltip overlay component that quickly displays auxiliary text on hover or focus.
---

# Tooltip

Show a short explanation on hover or keyboard focus. The inverse colors, bold border and solid shadow keep it distinct from the trigger.

## Demo

<ComponentPreview>
  <TooltipDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="tooltip" />

## Usage

### Basic Usage

Import `TooltipProvider` and `TooltipContent` from `brutx-ui-vue`. Import `TooltipRoot` as `Tooltip` and `TooltipTrigger` from `reka-ui`. With `as-child`, the `Button` is the only trigger element.

```vue
<script setup lang="ts">
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'
</script>

<template>
    <TooltipProvider>
        <Tooltip>
            <TooltipTrigger as-child>
                <Button variant="outline">Keyboard tip</Button>
            </TooltipTrigger>
            <TooltipContent>Press Esc to close the tip.</TooltipContent>
        </Tooltip>
    </TooltipProvider>
</template>
```

### Using with Provider

A single `TooltipProvider` can serve several triggers. The first hover waits 400 ms by default. Hover another trigger in the group within `skipDelayDuration` after closing the first and its tip opens immediately.

```vue
<script setup lang="ts">
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'
</script>

<template>
    <TooltipProvider>
        <div class="flex flex-wrap gap-4">
            <Tooltip>
                <TooltipTrigger as-child>
                    <Button variant="outline">Private</Button>
                </TooltipTrigger>
                <TooltipContent>Only you can view this draft.</TooltipContent>
            </Tooltip>
            <Tooltip>
                <TooltipTrigger as-child>
                    <Button variant="secondary">Team</Button>
                </TooltipTrigger>
                <TooltipContent>Your team can view and comment.</TooltipContent>
            </Tooltip>
        </div>
    </TooltipProvider>
</template>
```

### Trigger Delay

`delayDuration` is measured in milliseconds. This example sets a shared delay of zero and overrides it on the second tooltip. A zero skip window lets you compare the delays. Keyboard focus opens either tip immediately.

```vue
<script setup lang="ts">
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'

const longDelay = 1500
</script>

<template>
    <TooltipProvider :delay-duration="0" :skip-delay-duration="0">
        <div class="flex flex-wrap gap-4">
            <Tooltip>
                <TooltipTrigger as-child>
                    <Button variant="outline">Instant</Button>
                </TooltipTrigger>
                <TooltipContent>Shown on hover.</TooltipContent>
            </Tooltip>
            <Tooltip :delay-duration="longDelay">
                <TooltipTrigger as-child>
                    <Button variant="outline">Slow</Button>
                </TooltipTrigger>
                <TooltipContent>Shown after 1.5 seconds.</TooltipContent>
            </Tooltip>
        </div>
    </TooltipProvider>
</template>
```

### Controlled Mode

Bind `v-model:open` to keep the state visible. The first click clears any pending hover timer. Once open, `disable-closing-trigger` lets the button dismiss the tip on a second tap. The preview uses the same interaction.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'

const open = ref(false)
</script>

<template>
    <TooltipProvider>
        <Tooltip v-model:open="open" :disable-closing-trigger="open">
            <TooltipTrigger as-child>
                <Button variant="outline" :pressed="open" @click="open = !open">
                    Format help
                </Button>
            </TooltipTrigger>
            <TooltipContent>Use year, month, then day.</TooltipContent>
        </Tooltip>
        <p role="status">{{ open ? 'Tip open' : 'Tip closed' }}</p>
    </TooltipProvider>
</template>
```

## Scoped Themes

`TooltipContent` inherits the trigger scope's theme preset, dark mode, and `--brutal-*` tokens. It retains its inverse colors: the foreground token supplies the background, and the background token supplies the text color. Ancestor theme classes and inline token changes update open content when portalled to `body` or the container specified by `to`.

The content panel's own `class` and inline tokens can override inherited values. See [theme tokens](/en/guide/theme#scoped-themes-for-portals).

## Sub-components

| Component | Description |
|-----------|-------------|
| `TooltipProvider` | Context provider (required ancestor component) |
| `Tooltip` | Local alias for `TooltipRoot` from `reka-ui` |
| `TooltipTrigger` | Opens the tooltip on hover or focus |
| `TooltipContent` | Tooltip content panel |

## API Composition

The API reference lists the props for the local `TooltipProvider` and `TooltipContent` wrappers. The tables below cover Reka UI’s root and trigger.

### TooltipProvider

Provides shared configuration for descendant tooltips. Set `content` to share positioning options, for example `:content="{ sideOffset: 12, collisionPadding: 16 }"`.

### Tooltip

`TooltipRoot` from `reka-ui` manages a single tooltip.

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `defaultOpen` | `boolean` | — | Initial open state in uncontrolled mode |
| `open` | `boolean` | — | Controlled open state |
| `delayDuration` | `number` | Inherited (400 ms by default) | Overrides the nearest provider’s hover delay |
| `disableHoverableContent` | `boolean` | — | Inherited from Provider, can be overridden individually |
| `disableClosingTrigger` | `boolean` | `false` | When `true`, clicking the trigger element will not close the tooltip |
| `disabled` | `boolean` | `false` | When `true`, disables this tooltip |
| `ignoreNonKeyboardFocus` | `boolean` | `false` | When `true`, only keyboard focus triggers |

### TooltipTrigger

Trigger component that opens the tooltip on hover or focus.

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `as` | `string \| Component` | `'button'` | Element type to render |
| `asChild` | `boolean` | — | Render styles onto the child element |

### TooltipContent

Tooltip content panel with neo-brutalist styling. Rendered via Portal to `body` by default. Its height adapts to the available viewport space on the current side of the trigger, with overflow scrolling inside the panel. Collision handling still adjusts the placement when space is limited, while short content keeps its natural height.

`sideOffset` and `collisionPadding` use the panel’s own values first, then the nearest `TooltipProvider`’s `content` settings, then a default of `6` pixels. Zero is a valid value. When both the panel and the provider set `collisionPadding` as an object, the panel overrides the edges it specifies and inherits the remaining edges from the provider.

## Reka UI Primitive Events

### Tooltip

| Event | Payload | Description |
|-------|---------|-------------|
| `update:open` | `value: boolean` | Emitted when the open state changes |

### TooltipContent

| Event | Payload | Description |
|-------|---------|-------------|
| `escapeKeyDown` | `KeyboardEvent` | Emitted when the Escape key is pressed, can prevent default behavior |
| `pointerDownOutside` | `Event` | Emitted when pressing a pointer outside, can prevent default behavior |

## Reka UI Primitive Slots

### Tooltip

| Slot | Scope | Description |
|------|-------|-------------|
| `default` | `{ open: boolean }` | Scoped slot, provides current open state |

### TooltipTrigger / TooltipContent

| Slot | Scope | Description |
|------|-------|-------------|
| `default` | — | Default slot content |

## API Reference

<ComponentApi name="tooltip" />

## Accessibility

- Tab to the trigger to show the tip. Escape closes it and leaves focus on the trigger.
- When open, the trigger uses `aria-describedby` to point to the tooltip. Set `ariaLabel` on `TooltipContent` when the visible content needs a clearer description.
- `ignoreNonKeyboardFocus` limits focus activation to triggers matching `:focus-visible`. Pointer hover still works.
- Keep essential instructions visible on touchscreens. For actions, links or inputs, use a [Popover](./popover) that users can open deliberately.
