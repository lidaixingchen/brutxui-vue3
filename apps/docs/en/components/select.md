---
title: Select
description: A select component that replaces the native browser dropdown with better accessibility support.
translated: true
---

# Select

A neo-brutalist style dropdown select built on top of reka-ui's Select primitive, with full sub-component support.

## Item interaction

Highlight identifies the current item; the checkmark identifies the selected value. Arrow keys navigate and confirmation commits the value. Explicit `itemVariant` colors remain available. Classic uses lemon yellow with black text; other presets retain their own highlight pairs. See [theme customization](/en/guide/theme#collection-item-highlighting).

With the default `position="popper"`, the panel is constrained to the viewport's available width and height. Long options wrap in the list. The trigger shows the selected value on one line with an ellipsis when needed. Open the list again to read the full label.

When the unified Select has no options, the list displays “No options available”. Use `emptyText` for a message such as “Loading…” during a request. If the list is empty or every option is disabled, the open list receives focus. Once options arrive, focus moves to the selected enabled option or the first enabled one.

## Demo

<ComponentPreview>
  <SelectDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="select" />

## Usage

```vue
<script setup lang="ts">
import { Select, SelectTrigger, SelectContent, SelectItem, SelectLabel } from 'brutx-ui-vue'
import { SelectGroup, SelectValue } from 'reka-ui'
</script>

<template>
    <Select>
        <SelectTrigger aria-label="Fruit" class="w-full max-w-xs">
            <SelectValue placeholder="Select a fruit" />
        </SelectTrigger>
        <SelectContent>
            <SelectGroup>
                <SelectLabel>Fruits</SelectLabel>
                <SelectItem value="apple">Apple</SelectItem>
                <SelectItem value="banana">Banana</SelectItem>
                <SelectItem value="orange">Orange</SelectItem>
                <SelectItem value="grape">Grape</SelectItem>
            </SelectGroup>
        </SelectContent>
    </Select>
</template>
```

### Custom Slot Composition and Attribute Binding

The default slot replaces the full selector and does not provide scoped slot arguments. When composing atomic controls, pass form name, required, and disabled to Select; bind the trigger id and disabled state directly in the slot content.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Select, SelectTrigger, SelectContent, SelectItem } from 'brutx-ui-vue'
import { SelectValue } from 'reka-ui'
const isDisabled = ref(false)
</script>

<template>
    <Select name="fruit" required :disabled="isDisabled">
        <SelectTrigger aria-label="Fruit" :disabled="isDisabled" class="w-full max-w-xs">
            <SelectValue placeholder="Select a fruit" />
        </SelectTrigger>
        <SelectContent>
            <SelectItem value="apple">Apple</SelectItem>
            <SelectItem value="banana">Banana</SelectItem>
        </SelectContent>
    </Select>
</template>
```

### Native Form Submission and Reset

Set `name` on Select inside a native `<form>` to include the selected value in `FormData`. Use `required` to validate the selection. Disabled selects are skipped during submission and validation. These behaviors apply to both `options` and custom slots.

Calling `form.reset()` or clicking a reset button preserves the parent's current `v-model` for controlled selects and restores the value at mount for uncontrolled selects. When its `name` matches a field path registered with the BrutxUI `Form`, native reset uses the form's recorded initial value. If the initial option has been removed, required validation fails and `FormData` omits the field.

An `undefined` selection produces an empty string in `FormData`. An explicitly bound `''` omits the field. Both fail required validation. Submission data and validity are available as soon as `form.reset()` returns, and the display updates with Vue. Canceling the reset preserves the current selection.

### Custom trigger

Use the `trigger` slot to customize the trigger while `options` populates the list. Set the name and description on the slotted `SelectTrigger`. With the default slot, provide both the trigger and the list.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Select, SelectTrigger } from 'brutx-ui-vue'
import { SelectValue } from 'reka-ui'

const food = ref<string>()
const foodOptions = [
    { label: 'Apple', value: 'apple' },
    { label: 'Milk', value: 'milk' },
]
</script>

<template>
    <Select v-model="food" :options="foodOptions">
        <template #trigger>
            <SelectTrigger aria-label="Food" class="w-full max-w-xs border-dashed">
                <SelectValue placeholder="Select a food" />
            </SelectTrigger>
        </template>
    </Select>
</template>
```

### Unified Usage

In addition to using individual atomic components, you can use the pre-packaged unified `Select` component, which supports passing an `options` array and automatically grouping items.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Select } from 'brutx-ui-vue'

const selectedValue = ref<string>()

const foodOptions = [
    { label: 'Apple', value: 'apple', category: 'fruits', categoryName: 'Fruits' },
    { label: 'Banana', value: 'banana', category: 'fruits', categoryName: 'Fruits' },
    { label: 'Carrot', value: 'carrot', category: 'vegetables', categoryName: 'Vegetables' },
    { label: 'Potato', value: 'potato', category: 'vegetables', categoryName: 'Vegetables' },
    { label: 'Milk', value: 'milk' } // ungrouped
]
</script>

<template>
    <!-- Basic Usage -->
    <Select
        v-model="selectedValue"
        :options="foodOptions"
        aria-label="Food"
        placeholder="Select your food"
        class="w-full max-w-xs"
    />

    <!-- Auto Grouping Usage -->
    <Select
        v-model="selectedValue"
        :options="foodOptions"
        group-field="category"
        group-label="categoryName"
        aria-label="Food by category"
        placeholder="Select food (Grouped)"
        class="w-full max-w-xs"
    />
</template>
```

### Using v-model

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
    Select,
    SelectTrigger,
    SelectContent,
    SelectItem,
} from 'brutx-ui-vue'
import { SelectValue } from 'reka-ui'

const selectedFruit = ref<string>()
</script>

<template>
    <Select v-model="selectedFruit">
        <SelectTrigger aria-label="Fruit" class="w-full max-w-xs">
            <SelectValue placeholder="Select a fruit" />
        </SelectTrigger>
        <SelectContent>
            <SelectItem value="apple">Apple</SelectItem>
            <SelectItem value="banana">Banana</SelectItem>
            <SelectItem value="orange">Orange</SelectItem>
        </SelectContent>
    </Select>
</template>
```

## Asynchronous options

When the first enabled options arrive in an open list, focus moves to the selected option or the first enabled option. If the focused option disappears or becomes disabled, you can keep navigating with the arrow keys. Refreshing the list preserves focus on controls outside it.

With `position="item-aligned"`, the panel anchors to the trigger if there are no enabled options when it opens. The next time you open it with enabled options, the panel aligns to an item.

## Scoped Themes

`SelectContent` retains the trigger scope's theme preset, dark mode, and `--brutal-*` tokens after being portalled to `body`, with both `popper` and `item-aligned` positioning. Changes to ancestor theme classes or inline tokens update open content. The content panel's own `class` and inline tokens can override inherited values. See [theme tokens](/en/guide/theme#scoped-themes-for-portals).

## Sub-components

| Component | Description |
|-----------|-------------|
| `Select` | Unified selector with an options data source and slot composition, built on Reka UI primitives |
| `SelectRoot` | Reka UI root primitive that provides context for atomic composition (import from reka-ui) |
| `SelectValue` | Reka UI primitive that displays the selected value or placeholder (import from reka-ui) |
| `SelectGroup` | Reka UI primitive that groups options (import from reka-ui) |
| `SelectTrigger` | Button that opens the dropdown |
| `SelectContent` | Dropdown content panel |
| `SelectItem` | Selectable option |
| `SelectLabel` | Group label |
| `SelectSeparator` | Visual separator |
| `SelectScrollUpButton` | Scroll up indicator |
| `SelectScrollDownButton` | Scroll down indicator |

`SelectSeparator` provides a visual divider. For groups that screen readers can identify, use `SelectGroup` with `SelectLabel` or set `group-field` on `Select`. Groups follow the order of their first appearance. Options keep their order within each group, with ungrouped options at the end.

## API Reference

<span id="select-unified-component"></span>
<span id="select-atomic-component"></span>
<span id="selecttrigger"></span>
<span id="selectcontent"></span>
<span id="selectitem"></span>
<span id="selectvalue"></span>
<span id="selectlabel"></span>
<span id="selectseparator"></span>
<span id="selectscrollupbutton"></span>
<span id="selectscrolldownbutton"></span>
<span id="selecttrigger-events"></span>

<ComponentApi name="select" />

### Reka UI Primitives

The unified Select props, events, and slots are listed above. When composing atomic controls, headless primitives such as SelectRoot and SelectValue come from reka-ui and should be imported from reka-ui; their remaining prop and slot contracts are defined by Reka UI.

## Accessibility

- Press `Space` or `Enter` to open the list. The up and down arrows move between enabled options. `Home` and `End` jump to the first and last enabled options. Press `Enter` or `Space` to confirm or `Escape` to close.
- With the list open, type an option name to focus a match. Spaces inside a search stay part of the name. Confirm with `Enter` immediately or pause for a second before pressing `Space`. IME composition and canceled key events leave the current option in place.
- With `clearable` enabled and a value selected, tap the clear button or reach it with `Tab` and press `Enter` or `Space`. Focus returns to the trigger. You can also press `Backspace` or `Delete` on the trigger. Required and disabled selects hide the action.
- Press `Alt + ↓` to open the list. Use unmodified keys to open or clear the field. The trigger ignores key events canceled by the host and does not clear the value during IME composition.
- A stationary mouse pointer keeps keyboard focus on the current option. Scrolling the focused option entirely out of view transfers focus to the list without changing the selected value. Scrolling with the wheel, `PageUp` or `PageDown` moves focus to the list. Press `↓` to focus the first visible enabled option or `↑` to focus the last one.
- If every option is disabled or only a message is shown, the arrows scroll by line, `PageUp` and `PageDown` scroll by page, and `Home` and `End` reach the start and end of the content.
- When the list or an option has focus, `SelectContent` handles the up and down arrows, `Home`, `End`, `PageUp` and `PageDown` within the list. Listen for these keys with `@keydown` on `SelectContent` or a capture listener on the document. Call `event.preventDefault()` to supply your own navigation.
- The trigger uses `aria-controls` to reference the list and `aria-expanded` to report its state. Each option exposes selection and availability through `aria-selected` and `aria-disabled`.
- **Focus Management**: Focus is trapped within the dropdown when open; focus returns to the trigger when closed
- **Name association**: Use `id` to associate the built-in trigger with a `Label` `for` attribute. Name priority is `ariaLabelledby`, `ariaLabel`, associated visible `Label`, then the current placeholder. The placeholder is exposed through the native `title` fallback, which also shows the browser hover tooltip. With a custom `trigger` slot, bind the ID and ARIA naming attributes on the slot content.
- The list uses the trigger’s accessible name. A name supplied directly on `SelectContent` takes priority.
- Use `aria-describedby` for one or more hints. In the error state the trigger references the error before the hints, even when `id` is omitted.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Select } from 'brutx-ui-vue'

const fieldId = useId()
const hintId = useId()
const country = ref<string>()
const countries = [
    { label: 'China', value: 'CN' },
    { label: 'Singapore', value: 'SG' },
]
</script>

<template>
    <Label :for="fieldId">Country or region</Label>
    <Select
        :id="fieldId"
        v-model="country"
        :options="countries"
        :aria-describedby="hintId"
        :variant="country ? 'default' : 'error'"
        error-message="Choose a country or region"
    />
    <p :id="hintId">Used to calculate shipping.</p>
</template>
```
