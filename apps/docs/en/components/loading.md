---
title: Loading
description: Loading component and custom directive to provide clear Neo-Brutalist loader masks during data fetching or heavy computations.
---

# Loading

Provides a wrapper `Loading` component and a convenient `v-loading` custom directive to lock interactions during heavy tasks, displaying a bold bordered loading indicator and themed text.

## Preview

<ComponentPreview>
  <LoadingDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="loading" />

## Usage

### Declarative Wrapper Usage

Wrap around the block element that needs a loading overlay. Control the active state via the `loading` prop, and customize the description via the `text` prop.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Loading } from 'brutx-ui-vue'

const loading = ref(false)
</script>

<template>
    <Button type="button" :aria-pressed="loading" @click="loading = !loading">
        Toggle loading
    </Button>
    <Loading :loading="loading" text="Loading account…">
        <div class="min-h-40 border-3 border-brutal p-4">
            <h4>Account details</h4>
            <p>Available balance ¥1,500</p>
        </div>
    </Loading>
</template>
```

### Directive Usage

Apply `v-loading` to an element and set `loading-text` to a short message. Use `:loading-text="message"` for dynamic text. The same text names the loading status. Omitting it uses the current locale’s loading label.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, vLoading } from 'brutx-ui-vue'

const loading = ref(false)
const orderAttributes = {
    role: 'region',
    'aria-label': 'Order summary',
    'loading-text': 'Loading orders…',
} as const
</script>

<template>
    <Button type="button" :aria-pressed="loading" @click="loading = !loading">
        Toggle loading
    </Button>
    <div v-loading="loading" v-bind="orderAttributes" class="min-h-40 border-3 border-brutal p-4">
        <h4>Order summary</h4>
        <p>Orders today 1,250</p>
        <p>Shipped 98.5%</p>
    </div>
</template>
```

## API Reference

<span id="loading-component"></span>

<ComponentApi name="loading" />
## Accessibility

- **Interaction scope**. Regular `Loading` and `v-loading` block pointer and keyboard interactions in the covered area. `fullscreen` blocks the whole page, while `page` provides a loading view in the normal document flow. Handle duplicate asynchronous requests in application code.
- **Focus restoration**. When loading ends, focus returns to the previous control if it is still focusable and the user has not moved focus elsewhere.
- **Host positioning**. The directive sets `position: relative` on the host when needed and restores its positioning when loading ends.
