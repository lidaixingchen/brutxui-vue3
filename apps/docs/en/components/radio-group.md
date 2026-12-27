---
title: Radio Group
description: Radio button group component for single selection among mutually exclusive options.
translated: true
---

# Radio Group

Neobrutalist-styled radio group built on reka-ui's RadioGroup primitive, used for single selection.

## Demo

<ComponentPreview>
  <RadioGroupDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="radio-group" />

## Usage

Give each radio option a unique `id` and associate it with a `Label` using `for`. Clicking the label selects the option.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { RadioGroup, RadioGroupItem, Label } from 'brutx-ui-vue'

const selected = ref('comfortable')
const groupLabelId = useId()
const defaultId = useId()
const comfortableId = useId()
const compactId = useId()
</script>

<template>
    <p :id="groupLabelId">Layout density</p>
    <RadioGroup v-model="selected" :aria-labelledby="groupLabelId" orientation="vertical">
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="defaultId" value="default" />
            <Label :for="defaultId">Default</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="comfortableId" value="comfortable" />
            <Label :for="comfortableId">Comfortable</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="compactId" value="compact" />
            <Label :for="compactId">Compact</Label>
        </div>
    </RadioGroup>
</template>
```

### Accessibility Label

Provide a readable name for the radio group via `ariaLabel`, making it easier for screen readers to identify the group's purpose. This is especially useful when there is no visible group heading (such as a `Label` or fieldset legend).

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { RadioGroup, RadioGroupItem, Label } from 'brutx-ui-vue'

const density = ref('comfortable')
const defaultId = useId()
const comfortableId = useId()
const compactId = useId()
</script>

<template>
    <RadioGroup v-model="density" aria-label="Layout density" orientation="vertical">
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="defaultId" value="default" />
            <Label :for="defaultId">Default</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="comfortableId" value="comfortable" />
            <Label :for="comfortableId">Comfortable</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="compactId" value="compact" />
            <Label :for="compactId">Compact</Label>
        </div>
    </RadioGroup>
</template>
```

## Variants

| Variant | Description |
| --- | --- |
| `default` | Default style, uses Primary (coral) background when selected |
| `secondary` | Uses Secondary background when selected |
| `accent` | Uses Accent background when selected |
| `success` | Uses Success background when selected |
| `danger` | Uses Danger background when selected |

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { RadioGroup, RadioGroupItem, Label } from 'brutx-ui-vue'

const action = ref('keep')
const keepId = useId()
const deleteId = useId()
</script>

<template>
    <RadioGroup v-model="action" aria-label="File action" orientation="vertical">
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="keepId" value="keep" />
            <Label :for="keepId">Keep</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="deleteId" value="delete" variant="danger" />
            <Label :for="deleteId">Delete</Label>
        </div>
    </RadioGroup>
</template>
```

## Sizes

The small control keeps a compact square. Its clickable area matches the default size. The surrounding space separates adjacent controls.

| Size | Description |
| --- | --- |
| `sm` | Small (20 x 20) |
| `default` | Default (24 x 24) |
| `lg` | Large (28 x 28) |

## Sub-components

| Component | Description |
| --- | --- |
| `RadioGroup` | Root container, manages selected state and keyboard navigation |
| `RadioGroupItem` | Radio option, each option corresponds to a selectable value |

## API Reference

<span id="radiogroup"></span>
<span id="radiogroupitem"></span>
<span id="radiogroup-1"></span>

<ComponentApi name="radio-group" />

## Accessibility

- **Keyboard**: Arrow keys navigate between radio options, Space key selects the currently focused option
- **ARIA attributes**: Selected option uses `aria-checked="true"`, supports providing a readable group name via `ariaLabel`
- **Focus management**: `Tab` key focuses the selected option or the first option, arrow keys cycle focus between options
