---
title: Transfer
description: A Neo-Brutalist transfer component to move items between double columns.
---

# Transfer

A double-column transfer selector featuring thick borders, hard shadow offsets, and active press feedback characteristic of Neo-Brutalist design.

## Item interaction

Row checkboxes represent pending transfer choices; `modelValue` determines target-panel membership. Checking a row does not transfer it. Headers retain checked and indeterminate states. Classic uses lemon yellow with black text; other presets retain their own highlight pairs. See [theme customization](/en/guide/theme#collection-item-highlighting).

## Preview

<ComponentPreview>
  <TransferDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="transfer" />

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Transfer, type TransferDataItem } from 'brutx-ui-vue'

const data: TransferDataItem[] = [
    { key: 1, label: 'Design' },
    { key: 2, label: 'Development' },
    { key: 3, label: 'Testing', disabled: true },
    { key: 4, label: 'Support' },
]
const value = ref<(string | number)[]>([1])
</script>

<template>
    <Transfer v-model="value" :data="data" />
</template>
```

### Search & Filter

Enable search and filtering functionality by setting the `filterable` property to `true`.

Each panel header shows the number of items checked for transfer out of the panel total, including disabled items in the total. Search filters the visible rows, and the header checkbox acts on visible, enabled items. Checked items hidden by the search still count toward the pending total and move when you press the transfer button.

Inside a native form, pressing plain `Enter` in either search field keeps the query and checked items in place. Input methods can still use `Enter` to confirm a candidate. The transfer buttons move checked items, and the form's own submit button handles submission.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Transfer, type TransferDataItem } from 'brutx-ui-vue'

const data: TransferDataItem[] = [
    { key: 1, label: 'Design' },
    { key: 2, label: 'Development' },
    { key: 3, label: 'Testing', disabled: true },
    { key: 4, label: 'Support' },
]
const value = ref<(string | number)[]>([1])
</script>

<template>
    <Transfer v-model="value" :data="data" filterable />
</template>
```

### Custom Titles and Button Texts

You can customize the headers and action buttons using the `titles` and `buttonTexts` props respectively.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Transfer, type TransferDataItem } from 'brutx-ui-vue'

const data: TransferDataItem[] = [
    { key: 1, label: 'Design' },
    { key: 2, label: 'Development' },
    { key: 3, label: 'Testing', disabled: true },
    { key: 4, label: 'Support' },
]
const value = ref<(string | number)[]>([1])
</script>

<template>
    <Transfer
        v-model="value"
        :data="data"
        :titles="['Available', 'Selected']"
        :button-texts="['Return', 'Add']"
    />
</template>
```

## API Reference

<span id="transfer-1"></span>
<span id="transfer-2"></span>

<ComponentApi name="transfer" />

## Data Types

```ts
interface TransferDataItem {
    key: string | number
    label: string
    disabled?: boolean
}
```

## Exported Types

```ts
import type { TransferDataItem } from 'brutx-ui-vue'
```

## Accessibility

- **Keyboard Interaction**:
  - Checkboxes inside each column panel support selection using `Space` / `Enter` keys
  - Action buttons support focus via `Tab` key and activation using `Enter` / `Space` keys
- The accessible names of the search field and select-all control include their panel title. Each checkbox is associated with its visible label.
- Arrows point to the receiving panel. Side-by-side panels follow the reading direction and stack vertically in narrow containers. In the `change` event, `right` means moving to the target list and `left` means returning to the source list. Once the parent confirms the change, the component announces the number of items moved and their destination.
- After a keyboard move, focus goes to a nearby enabled item in the original list. If that list is empty, focus follows a visible item to its destination. Focus stays on another control if the user moved away while waiting.
