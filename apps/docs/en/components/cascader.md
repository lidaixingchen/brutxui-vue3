---
title: Cascader
description: A Neo-Brutalist cascading selection component for multi-level hierarchical options, supporting path binding, single/multiple selection, and keyboard navigation.
---

# Cascader

A Neo-Brutalist styled cascading dropdown selection component. It displays multi-level hierarchical options in grid-cascaded panels, supporting path binding (single/multiple select), parent-child relation control, and complete keyboard interactions.

## Item interaction

Click or tap the arrow at the end of a row to open the child column and keep the current selection. When space allows, hover over a row to preview its children. Near a screen edge, use the arrow to open the column and scroll it into view. Long names wrap within each column.

In multi-select mode, click a parent label or its checkbox to toggle selection. To select just one leaf, follow the arrows and select the leaf in the last column. With `checkStrictly` enabled, clicking the parent label selects the parent itself.

The active row is highlighted and the arrows on its ancestors mark the navigation path. Selected paths and the three states of a parent checkbox have distinct indicators. Classic uses lemon yellow with black text. Other themes use their own highlight colors. See [theme customization](/en/guide/theme#collection-item-highlighting).

## Preview

<ComponentPreview>
  <CascaderDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="cascader" />

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Cascader, Label, type CascaderOption, type ComponentProps } from 'brutx-ui-vue'

const id = useId()
const selected = ref<ComponentProps<typeof Cascader>['modelValue']>([])
const options: CascaderOption[] = [
    {
        value: 'us',
        label: 'USA',
        children: [
            {
                value: 'ny',
                label: 'New York',
                children: [
                    { value: 'man', label: 'Manhattan' },
                    { value: 'qns', label: 'Queens' },
                ]
            },
            {
                value: 'ca',
                label: 'California',
            }
        ]
    },
    {
        value: 'cn',
        label: 'China',
        children: [
            { value: 'bj', label: 'Beijing' },
            { value: 'sh', label: 'Shanghai' },
        ]
    }
]
</script>

<template>
    <Label :for="id">Region</Label>
    <Cascader
        :id="id"
        v-model="selected"
        :options="options"
        placeholder="Select region"
        clearable
    />
</template>
```

### Multiple Selection

Set the `multiple` attribute to enable multi-select. The `v-model` bound value will be a two-dimensional array representing the selected full path arrays. By default, checking a parent node checks all its descendant leaf nodes.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Cascader, Label, type CascaderOption, type ComponentProps } from 'brutx-ui-vue'

const id = useId()
const selected = ref<ComponentProps<typeof Cascader>['modelValue']>([])
const options: CascaderOption[] = [
    {
        value: 'us',
        label: 'USA',
        children: [
            { value: 'ny', label: 'New York' },
            { value: 'ca', label: 'California' },
        ],
    },
]
</script>

<template>
    <Label :for="id">Regions</Label>
    <Cascader
        :id="id"
        v-model="selected"
        :options="options"
        multiple
        placeholder="Select multiple regions"
        clearable
    />
</template>
```

### Check Strictly (Any level selection)

By default, only leaf nodes can be selected. Set `checkStrictly` to `true` to allow selecting nodes of any level (parent nodes can be bound as paths).

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Cascader, Label, type CascaderOption, type ComponentProps } from 'brutx-ui-vue'

const id = useId()
const selected = ref<ComponentProps<typeof Cascader>['modelValue']>([])
const options: CascaderOption[] = [
    {
        value: 'us',
        label: 'USA',
        children: [
            { value: 'ny', label: 'New York' },
            { value: 'ca', label: 'California' },
        ],
    },
]
</script>

<template>
    <Label :for="id">Any level</Label>
    <Cascader
        :id="id"
        v-model="selected"
        :options="options"
        check-strictly
        placeholder="Select any level"
        clearable
    />
</template>
```

### Asynchronous Option Updates

The trigger's labels and count and the panel's selection indicators use complete paths that match the current `options` at every level and are valid for the current selection mode. Leaf paths are valid by default. With `checkStrictly` enabled, parent paths are valid too.

When `options` updates asynchronously, temporarily unavailable paths stay in `v-model`. Updating the options alone emits neither `update:modelValue` nor `change`. Selection reappears when the options return and the path is still in the model. In multiple mode, checking or unchecking a parent only affects paths currently available for selection. Clearing removes every path in the model, and choosing a new path in single mode replaces the previous one.

## API Reference

<span id="cascader-1"></span>

<ComponentApi name="cascader" />

## Data Types

```ts
type CascaderValue = string | number

interface CascaderOption<T = unknown> {
    value: CascaderValue
    label: string
    children?: CascaderOption<T>[]
    disabled?: boolean
    data?: T
}
```

`CascaderOption` supports a generic for the business data type: in `CascaderOption<MyData>[]` the `data` field gets type inference; it defaults to `unknown` to stay permissive.

## Exported Types

```ts
import type { CascaderOption, CascaderValue } from 'brutx-ui-vue'
```

## Accessibility

- With `clearable` enabled, an active selector with a value shows a separate clear button. Tap it or press `Tab` from the trigger, then `Enter` or `Space`. Focus returns to the trigger.
- With the trigger focused, press `↓`, `↑`, or `Alt + ↓` to open the panel. The current path stays in place during IME composition or when the host cancels a key event. Use unmodified keys to navigate and select in the panel. Modified keys remain available for shortcuts.
- **Keyboard Interaction**:
  - `ArrowDown` / `ArrowUp`: Move within the active column and scroll the active option into view, skipping disabled options
  - Use `PageDown` and `PageUp` to browse the current column. After paging or scrolling the highlighted row out of view, press `↓` to resume at the first visible enabled option or `↑` at the last. Until a row is highlighted, Enter keeps the current value.
  - `Home` and `End` move to the first and last enabled options in the column. When all options are disabled, use these keys to read the start and end of the column.
  - `ArrowRight` (`ArrowLeft` in right-to-left layouts) enters the child column and moves to the first enabled option
  - `ArrowLeft` (`ArrowRight` in right-to-left layouts) returns to the parent column
  - `Enter` / `Space`: Select option, or toggle Checkbox state in multi-select mode
  - `Escape`: Close dropdown panel
- **ARIA Attributes**: The trigger has the `combobox` role, reports its expanded state with `aria-expanded`, and references the open `dialog` popup through `aria-controls`. Each column has the `listbox` role, and each item has the `option` role. Options expose their selected and disabled states through `aria-selected` and `aria-disabled`. For example, locate Shanghai by its name and the `option` role within the popup's listbox.
- **Name association**: The native trigger button supports a visible `Label` associated through `id` and `for`. Name priority is `ariaLabelledby`, `ariaLabel`, associated visible `Label`, then the current placeholder. The placeholder is exposed through the native `title` fallback, which also shows the browser hover tooltip.
- The empty panel defaults to the trigger width. Its status message describes the trigger through `aria-describedby`. Press `PageDown` and `PageUp` to read longer messages while keeping focus on the trigger.
- The popup and first column share the trigger’s accessible name. Each subsequent column uses its level and parent option.
- **Focus management** In both selection modes, focus stays on the trigger when the popup opens. `aria-activedescendant` points to the last option in the selected path, or to the first option you navigate to when nothing is selected. The active column scrolls into view as you navigate or switch layout direction. In multi-select mode, you can also use `Tab` to focus a checkbox and press Space to toggle it.
- **Reduced Motion**: Transition animations support `prefers-reduced-motion` settings and automatically downgrade (if applicable)

