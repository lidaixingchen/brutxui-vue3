---
title: Checkbox
description: Checkbox component with thick borders and a bold check icon, with full keyboard support.
translated: true
---

# Checkbox

Neobrutalist-styled checkbox built on reka-ui's CheckboxRoot primitive, with a check indicator.

## Demo

<ComponentPreview>
  <CheckboxDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="checkbox" />

## Usage

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">Accept terms</Label>
    </div>
</template>
```

## Variants

| Variant | Description |
| --- | --- |
| `default` | Default background, standard foreground |
| `primary` | Primary (coral) background |
| `secondary` | Secondary (mint) background |
| `accent` | Accent (yellow) background |
| `danger` | Danger (red) background |

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" variant="primary" default-value />
        <Label :for="id">Show preview</Label>
    </div>
</template>
```

## Sizes

The small control keeps a compact square. Its clickable area matches the default size. The surrounding space separates adjacent controls.

| Size | Description |
| --- | --- |
| `sm` | Small |
| `default` | Default |
| `lg` | Large |

## With Label

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">Accept the terms and conditions</Label>
    </div>
</template>
```

## Disabled State

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" disabled />
        <Label :for="id" disabled>Sync settings</Label>
    </div>
</template>
```

## Indeterminate State

Set `checked` to `'indeterminate'` to display the indeterminate state. The indicator shows a `Minus` icon, commonly used for "partially selected" hierarchical selection scenarios.

Uncontrolled mode supports it too: `<Checkbox defaultValue="indeterminate" />` initially renders the `Minus` icon with `aria-checked="mixed"`. Per reka-ui semantics, clicking switches the state to `checked` — it does not return to indeterminate automatically.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>('indeterminate')
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">Select all</Label>
    </div>
</template>
```

## API Reference

<ComponentApi name="checkbox" />

## Accessibility

- **Keyboard**: Supports `Space` key to toggle checked state
- **Accessible name priority**: `ariaLabelledby` takes precedence over `ariaLabel`, followed by visible text from an associated or wrapping `Label`. Locale fallback text is visually hidden and used only when no other name is provided.
- **Focus management**: Uses `--brutal-ring` token for visible focus ring

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">Receive marketing emails</Label>
    </div>
</template>
```
