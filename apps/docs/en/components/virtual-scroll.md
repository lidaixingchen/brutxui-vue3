---
title: Virtual Scroll
description: High-performance virtual scrolling component based on @tanstack/vue-virtual, ideal for large data lists.
translated: true
---

# Virtual Scroll

A virtual scrolling component wrapped around `@tanstack/vue-virtual`, designed for high-performance scrolling scenarios with large data lists. Only elements within the visible area are rendered, significantly improving rendering performance for long lists.

> **Note:** This component depends on `@tanstack/vue-virtual` via dynamic import as an optional dependency. If not installed, the component displays a prompt message instead of throwing an error. Install with: `pnpm add @tanstack/vue-virtual`

## Demo

<ComponentPreview>
  <VirtualScrollDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="virtual-scroll" />

## Usage

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 10000
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    name: `Item ${index + 1}`,
}))
</script>

<template>
    <VirtualScroll :items="items" dynamic-height aria-label="Items">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
</template>
```

### Striped List

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 10000
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    name: `Item ${index + 1}`,
}))
</script>

<template>
    <VirtualScroll variant="striped" size="lg" :items="items" dynamic-height aria-label="Striped items">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
</template>
```

### Load More

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { VirtualScroll } from 'brutx-ui-vue'

const PAGE_SIZE = 30
const TOTAL_ITEMS = 120
const count = ref(PAGE_SIZE)
const items = computed(() => Array.from({ length: count.value }, (_, index) => ({
    id: index,
    name: `Item ${index + 1}`,
})))

function loadMore() {
    count.value = Math.min(count.value + PAGE_SIZE, TOTAL_ITEMS)
}
</script>

<template>
    <VirtualScroll @scroll-end="loadMore" :items="items" dynamic-height aria-label="Paged records">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
    <p role="status">Showing {{ count }} / {{ TOTAL_ITEMS }}</p>
</template>
```

### Empty State

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const items: { id: number, name: string }[] = []
</script>

<template>
    <VirtualScroll :items="items" dynamic-height aria-label="Search results">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
        <template #empty>
            <p class="p-4 text-center">No results yet</p>
        </template>
    </VirtualScroll>
</template>
```

### Bordered List

```vue
<script setup lang="ts">
import { VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 200
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    email: `member-${index + 1}@example.com`,
    name: `Member ${index + 1}`,
}))
</script>

<template>
    <VirtualScroll variant="bordered" :items="items" dynamic-height aria-label="Members">
        <template #default="{ item }">
            <div class="min-w-0 wrap-anywhere px-4 py-3">
                <p class="font-bold">{{ item.name }}</p>
                <p class="text-sm text-brutal-muted-foreground">{{ item.email }}</p>
            </div>
        </template>
    </VirtualScroll>
</template>
```

## Variants

| Variant | Description |
|------|------|
| `default` | Default style |
| `striped` | Zebra striping (even row background color) |
| `bordered` | Bottom border |

## Sizes

| Size | Max Height |
|------|----------|
| `sm` | `max-h-64` (16rem) |
| `default` | `max-h-96` (24rem) |
| `lg` | `max-h-[32rem]` |
| `xl` | `max-h-[48rem]` |
| `full` | `max-h-full` (requires parent container to have a definite height, e.g. `h-screen`/`h-96`) |

## Data Types

```ts
interface VirtualScrollItem {
    id?: string | number
    [key: string]: unknown
}
```

## Programmatic Control

Call `scrollToIndex(index)` as soon as the component ref is available. When items are present, the list keeps the latest request made during initialization. Once the content renders, it clamps the index to the current item range.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, VirtualScroll } from 'brutx-ui-vue'

const ITEM_COUNT = 10000
const items = Array.from({ length: ITEM_COUNT }, (_, index) => ({
    id: index,
    name: `Item ${index + 1}`,
}))
const listRef = ref<{ scrollToIndex: (index: number) => void } | null>(null)

function jumpToMiddle() {
    listRef.value?.scrollToIndex(Math.floor(items.length / 2))
}
</script>

<template>
    <Button type="button" @click="jumpToMiddle">Jump to middle</Button>
    <VirtualScroll ref="listRef" :items="items" dynamic-height aria-label="Jump to an item">
        <template #default="{ item }">
            <div class="w-full min-w-0 wrap-anywhere px-4 py-3">{{ item.name }}</div>
        </template>
    </VirtualScroll>
</template>
```

## API Reference

<span id="exposed-api"></span>

<ComponentApi name="virtual-scroll" />

## Accessibility

- **ARIA Attributes**: Uses `role="list"` and `role="listitem"` for semantic markup; supports `aria-setsize` and `aria-posinset` attributes
- A scrollable list accepts focus with `Tab`. Use the arrow keys or `Page Up` and `Page Down` to scroll. Give each list a distinct name with `aria-label` or `aria-labelledby`.
- In a table, a scrollable `role="rowgroup"` lets `Tab` reach row controls directly. If the rows contain only text, the scrolling area itself accepts focus.

## FAQ

**Q: What should I do when list items have variable heights and the virtual scroll jumps around?**

Enable `dynamic-height` for wrapped text or variable content. In that mode, `item-height` estimates the initial height until rows are measured. For fixed rows, set it to their actual height including padding and borders.

**Q: The component shows a prompt message instead of rendering normally after installation. Why?**

A: `VirtualScroll` depends on `@tanstack/vue-virtual`, which is an optional dependency. If the package is not installed, the component displays an installation prompt instead of throwing an error. Run `pnpm add @tanstack/vue-virtual` to install the dependency and restart your project.

**Q: The `scroll-end` event is not firing when I scroll to the bottom?**

A: The container needs vertically scrollable content. With a positive `scrollEndThreshold`, scrolling down emits the event once the remaining distance is less than that value. With `0`, the event fires at the bottom. It can fire again after you leave and re-enter the bottom range.
