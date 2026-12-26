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

Select Start tour to explore the project, progress and status. Reopening starts at the first step.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const id = useId()
const areas = [
    { title: 'Project', value: 'Workspace', description: 'Identify the project you are viewing.' },
    { title: 'Progress', value: '72%', description: 'Check how much work is complete.' },
    { title: 'Status', value: 'In review', description: 'Track your review here after submission.' },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        Start tour
    </Button>
    <div class="flex flex-wrap gap-3">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-w-0 basis-32 grow border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = 'Tour skipped'"
        @finish="result = 'Tour completed'"
    />
</template>
```

### Custom Placement and Mask

Each step can independently set the popover direction (`placement`) and whether to show the mask (`mask`). When not specified on a step, the component-level `mask` prop is inherited (defaults to `true`).

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const id = useId()
const areas = [
    { title: 'Team', value: 'Design', description: 'Focus on your team first.', placement: 'top', mask: true },
    { title: 'Access', value: 'Can edit', description: 'The rest of the page is available in this step.', placement: 'right', mask: false },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        Start tour
    </Button>
    <div class="flex flex-wrap gap-3">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-w-0 basis-32 grow border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = 'Tour skipped'"
        @finish="result = 'Tour completed'"
    />
</template>
```

### Listening to Events

Use `@skip` and `@finish` to record how the tour ended. Both paths emit `@close`, which reveals the result below the cards.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const closed = ref(false)
const id = useId()
const areas = [
    { title: 'Draft', value: 'Saved', description: 'Choose Skip to leave early.' },
    { title: 'Release', value: 'Pending', description: 'Choose Finish to see the result.' },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    closed.value = false
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        Start tour
    </Button>
    <div class="flex flex-wrap gap-3">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-w-0 basis-32 grow border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ closed ? result : '' }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = 'Tour skipped'"
        @finish="result = 'Tour completed'"
        @close="closed = true"
    />
</template>
```

### Custom Scroll Behavior

Go to the second step to bring Delivery into view. The example uses `scrollIntoViewOptions` to center the target when space permits.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const id = useId()
const areas = [
    { title: 'Recipient', value: 'Design team', description: 'Check who will receive the update.' },
    { title: 'Delivery', value: 'In-app alert', description: 'This section scrolls into view automatically.' },
] as const
const steps: TourStep[] = areas.map((area, index) => ({
    ...area,
    target: `#${id}-${index}`,
}))

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        Start tour
    </Button>
    <div class="max-h-44 space-y-8 overflow-y-auto">
        <article
            v-for="(area, index) in areas"
            :id="`${id}-${index}`"
            :key="area.title"
            class="min-h-36 border-3 border-brutal p-3 wrap-anywhere"
        >
            <h3 class="font-black">{{ area.title }}</h3>
            <p>{{ area.value }}</p>
        </article>
    </div>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        :scroll-into-view-options="{ block: 'center', inline: 'nearest' }"
        @skip="result = 'Tour skipped'"
        @finish="result = 'Tour completed'"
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
| `title` | `string` | Tour | Step title. A blank title uses the current language’s default. |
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

- A status region announces the title, step number and total as you navigate. Holding `Enter` activates a panel action once. Release it before continuing.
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
import { Button, Tour, type TourStep } from 'brutx-ui-vue'

const isOpen = ref(false)
const current = ref(0)
const result = ref('')
const target = ref<HTMLElement | null>(null)
const steps = computed<TourStep[]>(() => target.value
    ? [{ target: target.value, title: 'Storage', description: 'Check how much space is available.' }]
    : [])

function start(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    current.value = 0
    result.value = ''
    isOpen.value = true
}
</script>

<template>
    <Button type="button" class="mb-3" aria-haspopup="dialog" :aria-expanded="isOpen" @click="start">
        Start tour
    </Button>
    <article ref="target" class="border-3 border-brutal p-3 font-bold">
        Available storage · 2 GB
    </article>
    <p role="status" class="mt-3 font-bold">{{ result }}</p>
    <Tour
        v-if="steps.length"
        v-model:open="isOpen"
        v-model:current="current"
        :steps="steps"
        @skip="result = 'Tour skipped'"
        @finish="result = 'Tour completed'"
    />
</template>
```

**Q: How do I run custom logic after the last step?**

A: Listen to the `@finish` event. It is emitted when the user completes all steps and clicks the "Finish" button. The `@close` event is also emitted in both skip and finish scenarios, making it suitable for unified cleanup logic after the tour ends.
