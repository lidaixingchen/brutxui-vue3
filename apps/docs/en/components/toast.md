---
title: Toast
translated: true
description: Global notification bubble component supporting success, error, info, and other notification types.
---

# Toast

A neo-brutalist notification toast system providing the `useToast` composable, 5 variants, and `ToastContainer` for rendering.

## Demo

<ComponentPreview>
  <ToastDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="toast" />

## Usage

In an app that uses Vue Router, place the toast container next to the route view so it stays mounted across page changes.

```vue
<script setup>
import { RouterView } from 'vue-router'
import { ToastContainer } from 'brutx-ui-vue'
</script>

<template>
    <RouterView />
    <ToastContainer />
</template>
```

### Using useToast

```vue
<script setup>
import { useToast } from 'brutx-ui-vue'

const { success, error, warning, info, addToast } = useToast()

function handleSave() {
    success('Saved!', 'Your changes have been saved.')
}

function handleError() {
    error('Error', 'Something went wrong. Please try again.')
}
</script>

<template>
    <button @click="handleSave">Save</button>
    <button @click="handleError">Trigger Error</button>
</template>
```

### Custom Toast

```vue
<script setup>
import { useToast } from 'brutx-ui-vue'

const { addToast } = useToast()

function showCustomToast() {
    addToast({
        variant: 'warning',
        title: 'Warning',
        description: 'Your session will expire in 5 minutes.',
        duration: 10000,
    })
}
</script>
```

### Hover Pause

`Toast` has `pauseOnHover` enabled by default (`true`): when the mouse enters the toast, the countdown timer and top progress bar animation are paused; when the mouse leaves, the timer resumes from the remaining time. This helps users read longer content. Set `:pause-on-hover="false"` to disable this behavior.

> Note: `pauseOnHover` is a prop on the `<Toast>` component itself, not passed through `useToast`'s `addToast` / `ToastItem`. When rendering `<Toast>` inside a custom `ToastContainer`, bind it directly.

The default slot provides the list to render. Each entry contains its `toast` data, a stable render `key`, and the current display’s `revision` and `close` callback. Put the `key` on the outermost node for each entry and pass `revision` to `Toast` as `presentation-revision`. A grouped update keeps the DOM, cancels any exit in progress, and restarts the countdown. If the exit had moved focus and it is still on that destination, the updated toast restores its previous focus. Bind `close` to the completion event. The previous callback expires when a new display begins.

```vue
<script setup>
import { useToast, ToastContainer, Toast } from 'brutx-ui-vue'

const { addToast } = useToast()
</script>

<template>
    <ToastContainer v-slot="{ toasts }" position="bottom-right">
        <Toast
            v-for="{ toast, key, revision, close } in toasts"
            :key="key"
            :title="toast.title"
            :description="toast.description"
            :duration="toast.duration"
            :count="toast.count"
            :presentation-revision="revision"
            :pause-on-hover="true"
            @close="close"
        />
    </ToastContainer>

    <button @click="addToast({ title: 'Hover Me', description: 'Hover over the toast to pause the countdown.', duration: 10000 })">
        Show Pausable Toast
    </button>
</template>
```

## Variants

| Variant | Background | Icon |
|---------|------------|------|
| `default` | `bg-brutal-bg` | `Zap` |
| `success` | `bg-brutal-success` | `CheckCircle` |
| `error` | `bg-brutal-destructive` | `AlertCircle` |
| `warning` | `bg-brutal-accent` | `AlertTriangle` |
| `info` | `bg-brutal-secondary` | `Info` |

All variants use `text-brutal-fg` text color and `shadow-brutal-lg` shadow.

## Sizes

| Size | Width |
|------|-------|
| `sm` | `w-72` (288px) |
| `default` | `w-80` (320px) |
| `lg` | `w-96` (384px) |

## Data Types

### ToastItem

```ts
interface ToastItem {
    id: string
    variant?: 'default' | 'success' | 'error' | 'warning' | 'info'
    size?: 'sm' | 'default' | 'lg'
    title?: string
    description?: string
    duration?: number
}
```

### PromiseToastOptions

```ts
interface PromiseToastOptions<T> {
    loading: string                                        // loading state text
    success: string | ((data: T) => string)                // success text or formatter function
    error: string | ((error: Error) => string)             // error text or formatter function
    duration?: number                                      // display duration after success/error
    loadingVariant?: 'default' | 'success' | 'error' | 'warning' | 'info'  // loading state variant
    successVariant?: 'default' | 'success' | 'error' | 'warning' | 'info'  // success state variant
    errorVariant?: 'default' | 'success' | 'error' | 'warning' | 'info'    // error state variant
}
```

## Composables

### useToast

```ts
import { useToast } from 'brutx-ui-vue'

const {
    toasts,          // DeepReadonly<Ref<readonly ToastItem[]>> - reactive toast list
    addToast,        // (toast: Omit<ToastItem, 'id'>) => string
    removeToast,     // (id: string) => void
    clearToasts,     // () => void
    success,         // (title: string, description?: string) => string
    error,           // (title: string, description?: string) => string
    warning,         // (title: string, description?: string) => string
    info,            // (title: string, description?: string) => string
    promise,         // <T>(promise: Promise<T> | (() => Promise<T>), options: PromiseToastOptions<T>) => Promise<T>
} = useToast()
```

#### Return Values

| Prop | Type | Description |
|------|------|-------------|
| `toasts` | `DeepReadonly<Ref<readonly ToastItem[]>>` | Reactive toast list |
| `addToast` | `(toast: Omit<ToastItem, 'id'>) => string` | Add a custom toast, returns the toast ID |
| `removeToast` | `(id: string) => void` | Remove a specific toast directly by its queue ID |
| `clearToasts` | `() => void` | Clear all toasts |
| `success` | `(title: string, description?: string) => string` | Show a success toast |
| `error` | `(title: string, description?: string) => string` | Show an error toast |
| `warning` | `(title: string, description?: string) => string` | Show a warning toast |
| `info` | `(title: string, description?: string) => string` | Show an info toast |
| `promise` | `<T>(promise: Promise<T> \| (() => Promise<T>), options: PromiseToastOptions<T>) => Promise<T>` | Automatically track Promise state |

### provideToast

Call `provideToast()` in the app root component to provide the toast instance. Child components will automatically inject the instance via `useToast()`.

```vue
<!-- App.vue -->
<script setup>
import { provideToast } from 'brutx-ui-vue'

provideToast()
</script>
```

> When no instance is provided, `useToast()` warns on the client and shares a fallback within the current app. Calls outside a Vue component context share a browser-scoped instance. Install `BrutxUIPlugin` or call `provideToast()` to supply your own instance. For test isolation or hot reload, call `destroyBrutxUI()` to clear shared fallbacks and imperative overlays.

### createToast

Use `createToast(options?)` to create an independent queue for an explicit provider or for use outside a Vue component. Pass `{ grouping: true }` to enable grouping for the queue. When called within an active Vue effect scope, the queue clears when that scope stops.

### Promise Toast

Automatically tracks Promise state, showing a loading -> success/error flow:

```vue
<script setup>
import { useToast } from 'brutx-ui-vue'

const { promise } = useToast()

async function handleSave() {
    await promise(saveData(), {
        loading: 'Saving...',
        success: 'Saved successfully!',
        error: 'Save failed, please try again',
    })
}
</script>
```

## API Reference

<span id="toast-1"></span>
<span id="toastcontainer"></span>

<ComponentApi name="toast" />

## Accessibility

- **Keyboard**: Supports `Escape` to close the current toast
- `ToastContainer` is a named region. It keeps a `status` node for routine messages and an `alert` node for errors and warnings. Announcements use the queued `title`, grouped count and `description`.
- Pass `:presentation-revision="revision"` when rendering `Toast` in a custom slot. The container announces the queued text. When both title and description are empty, the custom `Toast` announces its own visible content. For plain elements, supply equivalent text in the queued title or description.
- **Focus**: When focus is inside a departing toast, it moves to the next available toast’s close button, then tries preceding toasts, the previous page focus, and the main content region. The departing toast leaves the tab order and stops receiving pointer input.
- **Reduced Motion**: Respects the `prefers-reduced-motion` system setting and automatically disables or simplifies animations

## Style customization

Set `--brutal-toast-enter-duration` and `--brutal-toast-exit-duration` to adjust the entrance and exit durations. Both default to `150ms`. The `close` event follows finite root-level exit motion, including CSS animations whose timing changes for the exit. A finished, cancelled, or paused motion is settled. Closing completes immediately when motion is disabled.
