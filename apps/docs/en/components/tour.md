---
title: Tour
translated: true
description: A step-by-step guided tour component with canvas cutout mask and popover panels for onboarding users.
---

# Tour

A neo-brutalist step-by-step guided tour component. Uses a canvas cutout mask to highlight target elements with popover panels for step descriptions. Supports four-directional placement, keyboard navigation, and viewport boundary constraints to help users quickly learn interface features.

## Demo

<ComponentPreview>
  <TourDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="tour" />

## Usage

### Basic Usage

Define a steps array and control the tour's visibility and current step via `v-model:open` and `v-model:current`:

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    {
        target: '#step-nav',
        title: 'Navigation',
        description: 'This is the main navigation area with links to key sections.',
        placement: 'bottom',
    },
    {
        target: '#step-search',
        title: 'Search',
        description: 'Use the search bar to quickly find what you need.',
        placement: 'right',
    },
    {
        target: '#step-profile',
        title: 'Profile',
        description: 'Click your avatar to manage your profile settings.',
        placement: 'left',
    },
]
</script>

<template>
    <Tour v-model:open="isOpen" v-model:current="current" :steps="steps" />
</template>
```

### Custom Placement and Mask

Each step can independently set the popover direction (`placement`) and whether to show the mask (`mask`). When not specified on a step, the component-level `mask` prop is inherited (defaults to `true`).

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    {
        target: '#hero-section',
        title: 'Welcome',
        description: 'This is the hero section.',
        placement: 'top',
        mask: true,
    },
    {
        target: '#sidebar',
        title: 'Sidebar',
        description: 'The sidebar has no mask overlay.',
        placement: 'right',
        mask: false,
    },
]
</script>

<template>
    <Tour v-model:open="isOpen" v-model:current="current" :steps="steps" />
</template>
```

### Listening to Events

Respond to user actions via the `@skip`, `@finish`, and `@close` events:

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    { target: '#feature-a', title: 'Feature A', description: 'Learn about Feature A.' },
    { target: '#feature-b', title: 'Feature B', description: 'Learn about Feature B.' },
]

const onSkip = () => {
    console.log('User skipped the tour')
}

const onFinish = () => {
    console.log('User completed all steps')
}

const onClose = () => {
    console.log('Tour closed')
}
</script>

<template>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="onSkip"
        @finish="onFinish"
        @close="onClose"
    />
</template>
```

### Custom Scroll Behavior

Customize how the target element scrolls into view via `scrollIntoViewOptions`:

```vue
<script setup>
import { ref } from 'vue'
import { Tour } from 'brutx-ui-vue'

const isOpen = ref(true)
const current = ref(0)

const steps = [
    { target: '#section-1', title: 'Section 1', description: 'Content at the top of the page.' },
    { target: '#section-2', title: 'Section 2', description: 'Requires scrolling down to see.' },
]
</script>

<template>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        :scroll-into-view-options="{ behavior: 'smooth', block: 'center' }"
    />
</template>
```

## Data Types

### TourStep

```ts
interface TourStep {
    target: string | HTMLElement
    title?: string
    description?: string
    placement?: 'top' | 'bottom' | 'left' | 'right'
    mask?: boolean
}
```

| Field | Type | Default | Description |
|-------|------|---------|-------------|
| `target` | `string \| HTMLElement` | — | Target element as a CSS selector string or DOM element reference (required) |
| `title` | `string` | — | Step title |
| `description` | `string` | — | Step description text |
| `placement` | `'top' \| 'bottom' \| 'left' \| 'right'` | `'bottom'` | Popover direction relative to the target element |
| `mask` | `boolean` | — | Whether to show the mask for this step; inherits from the component-level `mask` prop when not specified |

## Exported Types

```ts
import type { TourStep, TourProps } from 'brutx-ui-vue'
```

## API Reference

<span id="tourstep-1"></span>
<span id="tour-1"></span>

<ComponentApi name="tour" />

## Accessibility

- **Keyboard**. Press `Escape` from the tour panel to skip. Buttons and highlighted controls keep their native keyboard behavior.
- The current step title names the dialog. If the description overflows, use `Tab` or `Shift+Tab` to focus the text and scroll with the arrow keys, `Home`, or `End`. Each step opens at the start of its text.
- On masked steps, `Tab` and `Shift+Tab` cycle through the tour panel and the highlighted target. If the target opens a dialog or dropdown, that layer takes keyboard focus. Other page regions are inactive. On unmasked steps, the page retains its keyboard interactions. Closing the tour restores focus if the previous control is still available and focus has not moved elsewhere.
- The panel looks for a position that fits the full step. In tight spaces it keeps the actions in view by limiting the height of the text area or moving alongside the highlighted target.

## FAQ

**Q: What happens if the target element is outside the visible area?**

Tour calls `scrollIntoView` when the step changes. It centers the target by default. When space is tight, it can align the target with the bottom of the viewport to leave room above for the panel. To keep the target centered, set `:scroll-into-view-options="{ block: 'center', inline: 'nearest' }"`.

**Q: The mask position is incorrect after the target element resizes.**

A: The Tour internally uses `ResizeObserver` to monitor target element size changes and automatically recalculates the mask cutout area and popover position. Global `scroll` and `resize` event listeners are also registered to prevent positioning drift caused by page scrolling or window resizing. All listeners are automatically cleaned up when the component unmounts.

**Q: How do I use a DOM element reference instead of a CSS selector?**

A: Read the `HTMLElement` from the template ref and render the tour once the element is available.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Tour, type TourStep } from 'brutx-ui-vue'

const targetEl = ref<HTMLElement | null>(null)
const isOpen = ref(true)
const current = ref(0)
const steps = computed<TourStep[]>(() => {
    const target = targetEl.value
    return target ? [{ target, title: 'Title', description: 'Description' }] : []
})
</script>

<template>
    <div ref="targetEl">Target element</div>
    <Tour v-if="steps.length" v-model:open="isOpen" v-model:current="current" :steps="steps" />
</template>
```

**Q: How do I run custom logic after the last step?**

A: Listen to the `@finish` event. It is emitted when the user completes all steps and clicks the "Finish" button. The `@close` event is also emitted in both skip and finish scenarios, making it suitable for unified cleanup logic after the tour ends.
