---
title: InfiniteScroll
description: Automatically load more data when scrolling to the bottom.
---

# InfiniteScroll

Automatically load more data when scrolling to the bottom. Uses `IntersectionObserver` for efficient scroll detection.

## Preview

<ComponentPreview>
  <InfiniteScrollDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="infinite-scroll" />

## Usage

```vue
<script setup>
import { ref } from 'vue'
import { InfiniteScroll } from 'brutx-ui-vue'

const items = ref(Array.from({ length: 20 }, (_, i) => `Item ${i + 1}`))
const loading = ref(false)

async function loadMore() {
    loading.value = true
    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 1000))
    const newItems = Array.from(
        { length: 10 },
        (_, i) => `Item ${items.value.length + i + 1}`
    )
    items.value.push(...newItems)
    loading.value = false
}
</script>

<template>
    <InfiniteScroll @load="loadMore">
        <div v-for="item in items" :key="item" class="p-4 border-b">
            {{ item }}
        </div>
    </InfiniteScroll>
</template>
```

### With Custom Loading

```vue
<script setup>
import { ref } from 'vue'
import { InfiniteScroll, Spinner } from 'brutx-ui-vue'

const items = ref([])

async function loadMore() {
    // Load data
}
</script>

<template>
    <InfiniteScroll @load="loadMore">
        <div v-for="item in items" :key="item.id">
            {{ item.name }}
        </div>

        <template #loading>
            <div class="flex items-center justify-center py-4">
                <Spinner size="sm" />
                <span class="ml-2">Loading more...</span>
            </div>
        </template>
    </InfiniteScroll>
</template>
```

### Disabled State

```vue
<script setup>
import { ref } from 'vue'
import { InfiniteScroll } from 'brutx-ui-vue'

const items = ref([])
const hasMore = ref(true)

async function loadMore() {
    if (!hasMore.value) return
    // Load data...
    // If no more data:
    // hasMore.value = false
}
</script>

<template>
    <InfiniteScroll :disabled="!hasMore" @load="loadMore">
        <div v-for="item in items" :key="item.id">
            {{ item.name }}
        </div>
    </InfiniteScroll>
</template>
```

## API Reference

<span id="exposed-methods"></span>

<ComponentApi name="infinite-scroll" />

## Composable

For more flexible usage, use the `useInfiniteScroll` composable:

The target ref can change over time. The composable observes the current element and pauses observation while the target is `null`. Changing the target cancels pending loads queued by the previous element. Loads that have already started continue. If a load started for a previous target fails, the composable checks whether the current target intersects the viewport again.

```vue
<script setup>
import { ref } from 'vue'
import { useInfiniteScroll } from 'brutx-ui-vue/infinite-scroll'

const containerRef = ref(null)
const items = ref([])

const { isLoading, resetLoading } = useInfiniteScroll(containerRef, {
    distance: 100,
    delay: 200,
    onLoad: async () => {
        // Load data
        const newItems = await fetchItems()
        items.value.push(...newItems)
        resetLoading()
    },
})
</script>

<template>
    <div ref="containerRef">
        <div v-for="item in items" :key="item.id">
            {{ item.name }}
        </div>
    </div>
</template>
```

`isLoading` is read-only. After a successful load, call `resetLoading()` to release the current load and check the target again. To pause loading, set `disabled`, for example by updating it in a reactive options object based on whether more data is available.

### useInfiniteScroll Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `distance` | `number` | `100` | Trigger distance threshold in pixels |
| `delay` | `number` | `200` | Debounce delay in milliseconds |
| `disabled` | `boolean` | `false` | Whether disabled |
| `immediate` | `boolean` | `true` | Whether to check immediately on mount |
| `onLoad` | `() => void \| Promise<void>` | — (required) | Load callback |

### useInfiniteScroll Returns

| Property | Type | Description |
| --- | --- | --- |
| `isLoading` | `Readonly<Ref<boolean>>` | Whether currently loading |
| `resetLoading` | `() => void` | Reset loading state and check the current target again |

## Accessibility

- **Screen Readers**: Loading state is announced
- **Reduced Motion**: Loading animation respects `prefers-reduced-motion`
