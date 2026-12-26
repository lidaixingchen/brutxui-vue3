---
title: Toggle
description: Standalone toggle button for on/off or selected/unselected states.
translated: true
---

# Toggle

Neobrutalist-styled toggle button built on reka-ui's Toggle primitive, with pressed state support.

## Demo

<ComponentPreview>
  <ToggleDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="toggle" />

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Toggle } from 'brutx-ui-vue'
import { Bold, Italic, Underline } from '@lucide/vue'

const bold = ref(false)
const italic = ref(false)
const underline = ref(false)
</script>

<template>
    <div class="flex flex-wrap items-center gap-2">
        <Toggle v-model="bold" aria-label="Bold">
            <Bold class="size-4" aria-hidden="true" />
        </Toggle>
        <Toggle v-model="italic" aria-label="Italic">
            <Italic class="size-4" aria-hidden="true" />
        </Toggle>
        <Toggle v-model="underline" aria-label="Underline">
            <Underline class="size-4" aria-hidden="true" />
        </Toggle>
    </div>
</template>
```

### Native Form

When `name` is provided, a pressed Toggle submits the value `true`; an unpressed Toggle omits the field. `required` requires the Toggle to be pressed. Disabled and loading Toggles are excluded from submission and required validation. Uncontrolled mode starts unpressed (`aria-pressed="false"`). Use `defaultValue` to set the initial state.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Toggle } from 'brutx-ui-vue'

const result = ref('')

function readForm(event: Event) {
    const form = event.currentTarget as HTMLFormElement
    result.value = 'bold = ' + new FormData(form).get('bold')
}
</script>

<template>
    <form class="min-w-0 space-y-3 wrap-anywhere" @submit.prevent="readForm" @reset="result = ''">
        <Toggle name="bold" required @update:model-value="result = ''">Bold</Toggle>
        <div class="flex flex-wrap gap-3">
            <Button type="submit" size="sm">Submit</Button>
            <Button type="reset" size="sm" variant="outline">Reset</Button>
        </div>
        <p role="status">{{ result }}</p>
    </form>
</template>
```

### Loading State

Display a loading indicator (`Loader2` spinning icon) via the `loading` prop. The button is automatically disabled and sets `aria-busy="true"`, suitable for async operation scenarios. During loading, the original slot content is replaced with the spinning icon.

```vue
<script setup lang="ts">
import { Toggle } from 'brutx-ui-vue'
import { Bold } from '@lucide/vue'
</script>

<template>
    <Toggle loading aria-label="Bold">
        <Bold class="size-4" aria-hidden="true" />
    </Toggle>
</template>
```

### Accessibility Label

Toggle does not automatically generate a default `aria-label`. When slot content is icon-only, it is recommended to provide readable text via the `ariaLabel` prop so screen readers can correctly announce the button's purpose.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Toggle } from 'brutx-ui-vue'
import { Bold } from '@lucide/vue'

const bold = ref(false)
</script>

<template>
    <Toggle v-model="bold" aria-label="Bold">
        <Bold class="size-4" aria-hidden="true" />
    </Toggle>
</template>
```

## Variants

| Variant | Description |
| --- | --- |
| `default` | With background and small shadow, primary color background when pressed |
| `outline` | Transparent with border, secondary color background when pressed |

## Sizes

| Size | Height | Min Width | Font Size |
| --- | --- | --- | --- |
| `sm` | `h-8` | `min-w-8` | `text-xs` |
| `default` | `h-10` | `min-w-10` | `text-sm` |
| `lg` | `h-12` | `min-w-12` | `text-sm` |

`required` participates in native validation even without `name`; only enabled fields with a `name` are included in native form submission.

## API Reference

<ComponentApi name="toggle" />

## Accessibility

- **Keyboard**: Supports `Space` / `Enter` to trigger toggle
- **ARIA attributes**: Automatically manages `aria-pressed` state; sets `aria-busy="true"` during `loading`
- **Accessibility label**: Toggle does not automatically generate a default `aria-label`; when slot content is icon-only, provide readable text via the `ariaLabel` prop
