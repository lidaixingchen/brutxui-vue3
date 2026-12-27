---
title: Pagination
description: Pagination control component with solid page-turning buttons, adaptable to various list and data table scenarios.
translated: true
---

# Pagination

A neo-brutalist style pagination component built with a built-in pagination range calculation algorithm. Supports responsive pagination range computation (automatic ellipsis display), first/last page quick navigation, configurable sibling count (`siblingCount`) to control the visible range, multiple variants and size options, full accessibility support (`aria-label`, `aria-current`), and clickable ellipsis for custom page-jump interactions.

## Demo

<ComponentPreview>
  <PaginationDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="pagination" />

## Usage

```vue
<script setup>
import { ref } from 'vue'
import { Pagination } from 'brutx-ui-vue'

const currentPage = ref(1)
const totalPages = 10
</script>

<template>
    <Pagination
        v-model="currentPage"
        :total-pages="totalPages"
    />
</template>
```

### With Full Options

```vue
<script setup>
import { ref } from 'vue'
import { Pagination } from 'brutx-ui-vue'

const currentPage = ref(1)
</script>

<template>
    <Pagination
        v-model="currentPage"
        :total-pages="50"
        :sibling-count="2"
        :show-first-last="true"
        :show-page-numbers="true"
        variant="default"
        size="default"
    />
</template>
```

### Custom Layout & Quick Jumper

Use the `layout` prop to choose the visible sections, including: total items count (`total`), page size selector (`sizes`), previous page (`prev`), page numbers (`pager`), next page (`next`), and quick jumper (`jumper`).
Sections render in the fixed order total, sizes, prev, pager, next, jumper. In the jumper input field, you can input a target page number and press `Enter` to jump.

```vue
<script setup>
import { ref } from 'vue'
import { Pagination } from 'brutx-ui-vue'

const currentPage = ref(1)
const pageSize = ref(10)
</script>

<template>
    <Pagination
        v-model="currentPage"
        v-model:page-size="pageSize"
        :total="100"
        layout="total, sizes, prev, pager, next, jumper"
    />
</template>
```

When the page count comes from `total` and `pageSize`, the selector first emits `update:pageSize`. Bind `v-model:page-size` to accept immediately, or use `:page-size` and `@update:page-size` to decide when to accept in the parent. Once the parent passes back the requested size, the component emits `update:modelValue` for the last page if the current page is out of range. Until then, pagination uses the effective page size.

### Without Page Numbers

When `showPageNumbers` is set to `false`, the component displays a counter showing the current page and total pages (e.g., "3 / 10") instead of page number buttons.

```vue
<script setup>
import { ref } from 'vue'
import { Pagination } from 'brutx-ui-vue'

const currentPage = ref(1)
</script>

<template>
    <Pagination
        v-model="currentPage"
        :total-pages="10"
        :show-page-numbers="false"
    />
</template>
```

### Clickable Ellipsis

Ellipses stand for hidden pages. Activating one emits `jump`. By default it focuses the `jumper` input and selects its text. A layout that omits the input requests the nearest hidden page on that side. A `jump` listener takes over the action, as in this example that goes to the middle page. With `@jump.once`, the listener handles the first activation. Later activations use the built-in jump.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Pagination } from 'brutx-ui-vue'

const TOTAL_PAGES = 50
const middlePage = Math.ceil(TOTAL_PAGES / 2)
const currentPage = ref(1)
</script>

<template>
    <Pagination
        v-model="currentPage"
        :total-pages="TOTAL_PAGES"
        layout="prev, pager, next"
        @jump="currentPage = middlePage"
    />
    <p role="status">Page {{ currentPage }} of {{ TOTAL_PAGES }}</p>
</template>
```

## Variants

| Variant | Description |
| --- | --- |
| `default` | Standard button style |
| `rounded` | Buttons use `--brutal-radius` border radius |
| `minimal` | Buttons without border and shadow |

## Sizes

| Size | Button Height | Gap | Icon Size |
| --- | --- | --- | --- |
| `sm` | `h-8` | `gap-1` | `h-3 w-3` |
| `default` | `h-10` | `gap-2` | `h-4 w-4` |
| `lg` | `h-12` | `gap-3` | `h-5 w-5` |

## API Reference

<ComponentApi name="pagination" />

## Accessibility

- Navigation and page buttons have localized names. The current page has `aria-current="page"`.
- With `jumper` enabled, the jump input describes the valid page range. Enter a whole page number and press `Enter` to go there. Invalid input stays available for correction with `aria-invalid`. The range and validation state update when the page count changes.
- The first, previous, next, and last page arrows follow the local reading direction.
- When you choose a page with the keyboard, focus stays on that page even when the list changes. If a navigation button becomes disabled at the first or last page, focus moves to the current page number. If page numbers are hidden, focus moves to the available button for paging in the opposite direction.
