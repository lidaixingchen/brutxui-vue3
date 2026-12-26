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
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { Button, InfiniteScroll } from 'brutx-ui-vue'

const INITIAL_ITEMS = 20
const PAGE_SIZE = 10
const TOTAL_ITEMS = 50
const scrollRef = ref<{ resetLoading: () => void } | null>(null)
const items = ref(Array.from({ length: INITIAL_ITEMS }, (_, index) => `Item ${index + 1}`))
const hasMore = ref(true)
const loadFailed = ref(false)

// Replace this function with your paginated API in production.
async function fetchPage(offset: number) {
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

The loading slot below pairs a spinner with text. This example simulates a short request and releases the loading state once the new rows render.

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { InfiniteScroll, Spinner } from 'brutx-ui-vue'

const PAGE_SIZE = 20
const TOTAL_ITEMS = 60
const count = ref(PAGE_SIZE)
const scrollRef = ref<{ resetLoading: () => void } | null>(null)
const PREVIEW_DELAY_MS = 600

async function loadMore() {
    await new Promise(resolve => setTimeout(resolve, PREVIEW_DELAY_MS))
    count.value = Math.min(count.value + PAGE_SIZE, TOTAL_ITEMS)
    await nextTick()
    scrollRef.value?.resetLoading()
}
</script>

<template>
    <InfiniteScroll ref="scrollRef" :disabled="count >= TOTAL_ITEMS" @load="loadMore">
        <p v-for="index in count" :key="index" class="p-4">Item {{ index }}</p>
        <template #loading>
            <div class="flex items-center justify-center gap-2 py-4">
                <Spinner size="sm" />
                <span>Loading…</span>
            </div>
        </template>
    </InfiniteScroll>
    <p role="status">Showing {{ count }} / {{ TOTAL_ITEMS }}</p>
</template>
```

### Disabled State

The pagination example above pauses loading with `:disabled="!hasMore || loadFailed"`. After receiving a page, update the pagination state from the response's `hasMore`, wait for the view to update, and call `resetLoading()`. Scrolling to the bottom can load another page as long as more data is available. Choose Retry to resume pagination after a failure. Requests stop when the list is complete.

## API Reference

<span id="exposed-methods"></span>

<ComponentApi name="infinite-scroll" />

## Composable

Attach the target ref to a small element after the last row. With `immediate: false`, the first request waits until that element approaches the viewport.

The target ref can change over time. The composable observes the current element and pauses observation while the target is `null`. Changing the target cancels pending loads queued by the previous element. Loads that have already started continue. If a load started for a previous target fails, the composable checks whether the current target intersects the viewport again.

```vue
<script setup lang="ts">
import { nextTick, ref } from 'vue'
import { useInfiniteScroll } from 'brutx-ui-vue/infinite-scroll'

const PAGE_SIZE = 20
const TOTAL_ITEMS = 60
const count = ref(PAGE_SIZE)
const sentinel = ref<HTMLElement | null>(null)

const { isLoading, resetLoading } = useInfiniteScroll(sentinel, {
    immediate: false,
    get disabled() {
        return count.value >= TOTAL_ITEMS
    },
    async onLoad() {
        count.value = Math.min(count.value + PAGE_SIZE, TOTAL_ITEMS)
        await nextTick()
        resetLoading()
    },
})
</script>

<template>
    <div :aria-busy="isLoading">
        <p v-for="index in count" :key="index" class="p-4">Item {{ index }}</p>
        <div ref="sentinel" class="h-px" aria-hidden="true" />
    </div>
    <p role="status">Showing {{ count }} / {{ TOTAL_ITEMS }}</p>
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
