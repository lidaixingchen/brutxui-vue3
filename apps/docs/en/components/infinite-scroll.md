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
import { nextTick, ref } from 'vue'
import { Button, InfiniteScroll } from 'brutx-ui-vue'

const INITIAL_ITEMS = 20
const PAGE_SIZE = 10
const TOTAL_ITEMS = 50
const scrollRef = ref(null)
const items = ref(Array.from({ length: INITIAL_ITEMS }, (_, index) => `Item ${index + 1}`))
const hasMore = ref(true)
const loadFailed = ref(false)

// Replace this function with your paginated API in production.
async function fetchPage(offset) {
    const length = Math.min(PAGE_SIZE, TOTAL_ITEMS - offset)
    return {
        items: Array.from({ length }, (_, index) => `Item ${offset + index + 1}`),
        hasMore: offset + length < TOTAL_ITEMS,
    }
}

async function loadMore() {
    try {
        const page = await fetchPage(items.value.length)
        items.value.push(...page.items)
        hasMore.value = page.hasMore
    } catch {
        loadFailed.value = true
    } finally {
        await nextTick()
        scrollRef.value?.resetLoading()
    }
}
</script>

<template>
    <InfiniteScroll
        ref="scrollRef"
        :disabled="!hasMore || loadFailed"
        @load="loadMore"
    >
        <div v-for="item in items" :key="item" class="p-4 border-b">
            {{ item }}
        </div>
    </InfiniteScroll>
    <div v-if="loadFailed">
        Loading failed. <Button @click="loadFailed = false">Retry</Button>
    </div>
    <p v-else-if="!hasMore">All items loaded.</p>
</template>
```

After appending a page, wait for the list and `disabled` binding to update with `nextTick()`, then call `resetLoading()` to finish the current load. On failure, automatic loading pauses until the user chooses Retry. Keep the component disabled once all items have loaded.

### With Custom Loading

Keep the pagination example above, add `Spinner` to the imports from `brutx-ui-vue`, and insert this slot inside `<InfiniteScroll>`. Keep `ref="scrollRef"` and `loadMore()` from the example so that `loadMore()` clears the loading state after every page.

```vue
<template #loading>
    <div class="flex items-center justify-center py-4">
        <Spinner size="sm" />
        <span class="ml-2">Loading more...</span>
    </div>
</template>
```

### Disabled State

The pagination example above pauses loading with `:disabled="!hasMore || loadFailed"`. After receiving a page, update the pagination state from the response's `hasMore`, wait for the view to update, and call `resetLoading()`. Scrolling to the bottom can load another page as long as more data is available. Choose Retry to resume pagination after a failure. Requests stop when the list is complete.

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
