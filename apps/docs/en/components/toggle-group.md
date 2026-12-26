---
title: Toggle Group
description: Toggle button group supporting single or multiple selection, ideal for controlling views or formatting.
translated: true
---

# Toggle Group

Neobrutalist-styled toggle button group built on reka-ui's ToggleGroup primitive, supporting single or multiple selection. Variants and sizes are distributed to all child items via provide/inject, with support for horizontal and vertical orientations.

## Demo

<ComponentPreview>
  <ToggleGroupDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="toggle-group" />

## Usage

### Single Selection

When `type="single"`, only one button can be selected at a time. `modelValue` is `string`.

The update event accepts either selection mode. Use a union for the model in strict TypeScript templates. With a fixed mode, single selection emits a string and multiple selection emits an array of strings.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'
import { AlignLeft, AlignCenter, AlignRight } from '@lucide/vue'

const align = ref<string | string[]>('left')
</script>

<template>
    <ToggleGroup v-model="align" type="single" aria-label="Paragraph alignment">
        <ToggleGroupItem value="left" aria-label="Align left">
            <AlignLeft class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="center" aria-label="Align center">
            <AlignCenter class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="right" aria-label="Align right">
            <AlignRight class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
    </ToggleGroup>
</template>
```

### Multiple Selection

When `type="multiple"`, multiple buttons can be selected simultaneously. `modelValue` is `string[]`.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'
import { Bold, Italic, Underline } from '@lucide/vue'

const styles = ref<string | string[]>([])
</script>

<template>
    <ToggleGroup v-model="styles" type="multiple" aria-label="Text formatting">
        <ToggleGroupItem value="bold" aria-label="Bold">
            <Bold class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="italic" aria-label="Italic">
            <Italic class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="underline" aria-label="Underline">
            <Underline class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
    </ToggleGroup>
</template>
```

### Orientation

Control the layout direction via the `orientation` prop. When set to `vertical`, the container uses `flex-col` and passes the value to the reka-ui primitive to set `aria-orientation`.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'

const styles = ref<string | string[]>([])
</script>

<template>
    <ToggleGroup v-model="styles" type="multiple" orientation="vertical" aria-label="Text formatting">
        <ToggleGroupItem value="bold">Bold</ToggleGroupItem>
        <ToggleGroupItem value="italic">Italic</ToggleGroupItem>
        <ToggleGroupItem value="underline">Underline</ToggleGroupItem>
    </ToggleGroup>
</template>
```

### Native Form

When `name` is provided, a single-selection group submits the selected item as `name=value`. A multiple-selection group submits each value under keys such as `name[0]` and `name[1]`. `required` requires at least one selected item. A disabled group is omitted from submission and required validation. Use `defaultValue` to set the initial selection in uncontrolled mode.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'

const result = ref('')

function readForm(event: Event) {
    const form = event.currentTarget as HTMLFormElement
    result.value = 'alignment = ' + new FormData(form).get('alignment')
}
</script>

<template>
    <form class="min-w-0 space-y-3 wrap-anywhere" @submit.prevent="readForm" @reset="result = ''">
        <ToggleGroup type="single" name="alignment" required aria-label="Paragraph alignment" @update:model-value="result = ''">
            <ToggleGroupItem value="left">Left</ToggleGroupItem>
            <ToggleGroupItem value="center">Center</ToggleGroupItem>
        </ToggleGroup>
        <div class="flex flex-wrap gap-3">
            <Button type="submit" size="sm">Submit</Button>
            <Button type="reset" size="sm" variant="outline">Reset</Button>
        </div>
        <p role="status">{{ result }}</p>
    </form>
</template>
```

## Variants

| Variant | Description |
| --- | --- |
| `default` | With background and small shadow, primary color background when pressed |
| `outline` | Transparent with border, secondary color background when pressed |

Variants are set on `ToggleGroup` and distributed to all `ToggleGroupItem` children via provide/inject. Children can also override individually.

## Sizes

| Size | Height | Min Width | Font Size |
| --- | --- | --- | --- |
| `sm` | `h-8` | `min-w-8` | `text-xs` |
| `default` | `h-10` | `min-w-10` | `text-sm` |
| `lg` | `h-12` | `min-w-12` | `text-sm` |

## Sub-components

| Component | Description |
| --- | --- |
| `ToggleGroup` | Root component, manages selected state and group configuration |
| `ToggleGroupItem` | Child item button, inherits variant and size from parent |

`required` participates in native validation even without `name`; only enabled fields with a `name` are included in native form submission.

## API Reference

<span id="togglegroup"></span>
<span id="togglegroupitem"></span>
<span id="togglegroup-slots"></span>
<span id="togglegroupitem-slots"></span>

<ComponentApi name="toggle-group" />

## Accessibility

- **ARIA attributes**: Automatically manages `aria-pressed` state; sets `aria-orientation="vertical"` when direction is `vertical`
- **Keyboard**: Supports arrow keys for navigation within the group, `Space` / `Enter` to toggle selected state
