---
title: Separator
description: Separator component for modular visual division in brutalist layouts.
translated: true
---

# Separator

Use horizontal lines between sections and vertical lines between adjacent items. Add a short label between the segments to name a group.

## Demo

<ComponentPreview>
  <SeparatorDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="separator" />

## Usage

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-3">
        <p>Poster order #024</p>
        <Separator />
        <p>Two-color screen print</p>
    </div>
</template>
```

### Orientation

A horizontal separator fills the available width by default.

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <Separator orientation="horizontal" />
</template>
```

A vertical separator follows its parent’s height. Use `flex` to place items on either side of the line.

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex h-8 items-center gap-3">
        <span>A3</span>
        <Separator orientation="vertical" />
        <span>24 prints</span>
    </div>
</template>
```

### Separator with Text

Place a short label in the default slot. Horizontal lines flank the label. Vertical lines sit above and below it.

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <Separator variant="primary" size="lg" :decorative="false">Print specs</Separator>
</template>
```

Allow enough height for the label and both vertical segments.

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-h-20 items-center justify-center gap-3">
        <span>Pickup</span>
        <Separator orientation="vertical" variant="muted" size="sm">or</Separator>
        <span>Mail</span>
    </div>
</template>
```

`class` styles the line. Both segments share those classes when a label is present. Style the label directly in the slot.

## Variants

| Variant | Description |
|------|------|
| `default` | Foreground color (`bg-brutal-fg`) |
| `primary` | A blend of the primary and foreground colors for key sections |
| `muted` | Secondary text color (`bg-brutal-muted-foreground`) |

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Separator variant="default" />
        <Separator variant="primary" />
        <Separator variant="muted" />
    </div>
</template>
```

## Sizes

| Size | Thickness |
|------|------|
| `sm` | `2px` |
| `default` | `var(--brutal-border-width, 3px)` |
| `lg` | `5px` |

```vue
<script setup lang="ts">
import { Separator } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Separator size="sm" />
        <Separator size="default" />
        <Separator size="lg" />
    </div>
</template>
```

## API Reference

<ComponentApi name="separator" />

## Accessibility

- Decorative lines keep their visible text available to assistive technology. The line itself has no separator role.
- Set `:decorative="false"` to mark a section boundary. The separator exposes its role and orientation and uses the slot text as its default name.
- Use `aria-labelledby` to reference a heading or `aria-label` to supply a name. Place controls and links outside the separator.
