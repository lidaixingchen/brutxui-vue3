---
title: Badge
description: Badge component for displaying status and classification labels with high-contrast bright or dark visuals.
translated: true
---

# Badge

Mark a status or category with a bold border and a solid or subtle fill. Add a close button at the end to let people remove a filter.

## Demo

<ComponentPreview>
  <BadgeDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="badge" />

## Usage

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge>Draft</Badge>
        <Badge variant="primary">In review</Badge>
        <Badge variant="success">Published</Badge>
    </div>
</template>
```

### Dot Indicator

`dot` adds a dot in the foreground color before the text. The gap follows the size and writing direction.

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge dot>Online</Badge>
        <Badge variant="success" dot>Available</Badge>
        <Badge variant="danger" dot>Offline</Badge>
    </div>
</template>
```

### Pulse Animation

`pulse` shows an animated dot. Include a visible status label so the meaning stays clear with reduced motion.

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge variant="success" pulse>Syncing</Badge>
        <Badge variant="primary" pulse>Live</Badge>
    </div>
</template>
```

### Closable Badge

`closable` adds a close button at the end. Handle `close` to update the list. The click stops at the close button.

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { Button } from 'brutx-ui-vue/button'

const all = ['Vue', 'TypeScript', 'Tailwind CSS']
const tags = ref([...all])
const group = ref<HTMLElement | null>(null)

async function restore() {
    tags.value = [...all]
    await nextTick()
    group.value?.querySelector('button')?.focus()
}
</script>

<template>
    <div ref="group" class="flex flex-wrap items-center gap-3">
        <Badge
            v-for="tag in tags"
            :key="tag"
            variant="primary"
            closable
            @close="tags = tags.filter(item => item !== tag)"
        >
            {{ tag }}
        </Badge>
        <Button type="button" size="sm" variant="outline" :disabled="tags.length === all.length" @click="restore">
            Restore all
        </Button>
    </div>
</template>
```

### Icon Slot

Use the `icon` slot for a symbol. When a conditional icon disappears, the gap disappears with it.

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
import { CheckCircle, AlertTriangle } from '@lucide/vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge variant="success">
            <template #icon><CheckCircle class="size-3.5" aria-hidden="true" /></template>
            Complete
        </Badge>
        <Badge variant="danger-subtle">
            <template #icon><AlertTriangle class="size-3.5" aria-hidden="true" /></template>
            Review needed
        </Badge>
    </div>
</template>
```

### Combined Usage

Use `close-aria-label` to provide the full name of the action. After removal a button in the same position restores the filter.

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { Button } from 'brutx-ui-vue/button'
import { Star } from '@lucide/vue'

const visible = ref(true)
const group = ref<HTMLElement | null>(null)

async function restore() {
    visible.value = true
    await nextTick()
    group.value?.querySelector('button')?.focus()
}
</script>

<template>
    <div ref="group">
        <Badge
            v-if="visible"
            variant="accent"
            closable
            close-aria-label="Remove starred filter"
            @close="visible = false"
        >
            <template #icon><Star class="size-3.5" aria-hidden="true" /></template>
            Starred
        </Badge>
        <Button v-else type="button" size="sm" @click="restore">Restore starred filter</Button>
    </div>
</template>
```

## Variants

| Variant | Treatment |
| --- | --- |
| `default` | Base background and hard shadow |
| `primary` / `secondary` / `accent` | Themed fills |
| `danger` / `success` | Danger and success states |
| `outline` | Transparent fill and a bold outline |
| `primary-subtle` / `secondary-subtle` / `accent-subtle` | Subtle theme colors |
| `danger-subtle` / `success-subtle` / `info-subtle` | Subtle status colors |

## Sizes

| Size | Padding | Font Size |
| ---- | ------ | -------- |
| `sm` | `px-2 py-0.5` | `text-xs` |
| `default` | `px-3 py-1` | `text-sm` |
| `lg` | `px-4 py-1.5` | `text-base` |

```vue
<script setup lang="ts">
import { Badge } from 'brutx-ui-vue/badge'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <Badge variant="primary" size="sm">Small</Badge>
        <Badge variant="primary">Default</Badge>
        <Badge variant="primary" size="lg">Large</Badge>
    </div>
</template>
```

## Exported Types

The component also exports the `badgeVariants` utility function, which can be used to reuse Badge style variants in custom components:

```ts
import { badgeVariants } from 'brutx-ui-vue/badge'

// Returns a combined Tailwind class string
const classes = badgeVariants({ variant: 'primary', size: 'sm' })
```

## API Reference

<ComponentApi name="badge" />

## Accessibility

- Press Enter or Space to close a badge. The default name combines the localized action and badge text. Supply `close-aria-label` for an icon-only badge.
- Focus moves to the next available close button, then the previous one. Put a restore button in the same container so keyboard users can continue after clearing the last badge.
- The dot stays still with reduced motion.
