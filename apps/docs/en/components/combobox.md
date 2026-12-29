---
title: Combobox
description: A searchable dropdown select component supporting single and multi-select modes with large dataset filtering.
translated: true
---

# Combobox

A neo-brutalist style searchable select component. Toggle between single-select and multi-select modes via the `multiple` prop.

## Item interaction

Hover or use the arrow keys to highlight an option. Keyboard navigation adds an inset focus ring. Check marks show which values are selected. Classic uses lemon yellow with black text; other presets retain their own highlight pairs. See [theme customization](/en/guide/theme#collection-item-highlighting).

## Demo

<ComponentPreview>
  <ComboboxDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="combobox" />

## Usage

### Single-select Mode

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComponentProps } from 'brutx-ui-vue'

const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()

const options = [
    { value: 'vue', label: 'Vue' },
    { value: 'react', label: 'React' },
    { value: 'angular', label: 'Angular' },
    { value: 'svelte', label: 'Svelte' },
]
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        placeholder="Select a framework..."
        search-placeholder="Search frameworks..."
    />
</template>
```

### Multi-select Mode

Checkmarks and `aria-selected` reflect the `modelValue` supplied by the parent. The parent can decide whether to update the selection after receiving `update:modelValue`.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComponentProps } from 'brutx-ui-vue'

const selected = ref<ComponentProps<typeof Combobox>['modelValue']>([])

const options = [
    { value: 'vue', label: 'Vue' },
    { value: 'react', label: 'React' },
    { value: 'angular', label: 'Angular' },
    { value: 'svelte', label: 'Svelte' },
]
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        multiple
        placeholder="Select frameworks..."
        :max-display="3"
    />
</template>
```

### Loading State

Set `loading` to `true` to replace the search icon with a `Spinner`. Existing options remain selectable. When loading finishes, set `loading` to `false` to display the empty state if no options match.

Here the parent supplies `loadOptions`. Opening the list refreshes the options. If loading fails, the previous results stay available.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComboboxOption, type ComponentProps } from 'brutx-ui-vue'

const props = defineProps<{ loadOptions: () => Promise<ComboboxOption[]> }>()
const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()
const options = ref<ComboboxOption[]>([])
const loading = ref(false)
const failed = ref(false)

async function handleOpen(open: boolean) {
    if (!open || loading.value) return
    loading.value = true
    failed.value = false
    try {
        options.value = await props.loadOptions()
    } catch {
        failed.value = true
    } finally {
        loading.value = false
    }
}
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        :loading="loading"
        @update:open="handleOpen"
    />
    <p v-if="failed" role="alert">Could not load options. Reopen the list to retry.</p>
</template>
```

### Creating Options

When `creative` is set to `true`, if no search matches are found and the input is non-empty, a "Create '{query}'" option appears at the top of the list (text from locale `combobox.create`). Clicking it triggers the `create` event with the search text trimmed of leading/trailing whitespace as the argument (both the label and the emitted payload use the trimmed query, avoiding dirty values with stray spaces).

- `Combobox` (single-select): Closes the dropdown after creation.
- `Combobox` (`multiple`): Does **not** close the dropdown after creation, allowing continued selection or creation of multiple items.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Combobox, type ComponentProps } from 'brutx-ui-vue'

const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()
const options = ref([
    { value: 'vue', label: 'Vue' },
    { value: 'react', label: 'React' },
])

function handleCreate(value: string) {
    options.value.push({ value: value.toLowerCase(), label: value })
    selected.value = value.toLowerCase()
}
</script>

<template>
    <Combobox
        v-model="selected"
        :options="options"
        creative
        @create="handleCreate"
    />
</template>
```

## Data Types

```ts
interface ComboboxOption {
    value: string
    label: string
    disabled?: boolean
}
```

## API Reference

<span id="exposed-methods-defineexpose"></span>

<ComponentApi name="combobox" />

## Accessibility

- With the trigger focused, press `↓`, `↑`, or `Alt + ↓` to open the list and focus the search field. Use `↓` and `↑` to move the highlight, `Enter` to select the current item, and `Escape` to close the list.
- While typing, press `Shift + Home` or `Shift + End` to select text. With an empty search field, `Shift + ↑` and `Shift + ↓` also move the highlight. IME composition and modified Enter shortcuts leave the selection unchanged.
- With the search field focused, use `Page Up` or `Page Down` to browse long lists. Paging or scrolling the highlighted row out of view clears the highlight. Press `↓` to resume at the first visible enabled result or `↑` to resume at the last. Press `Enter` to confirm a highlighted result.
- **Name association**: Use `id` to associate the native trigger button with a visible `Label` `for` attribute. Name priority is `ariaLabelledby`, `ariaLabel`, associated visible `Label`, then the current placeholder. The placeholder is exposed through the native `title` fallback, which also shows the browser hover tooltip. The panel’s search field uses the name “Search options” from `combobox.searchLabel` and references the results list with `aria-controls`.
- The popup and results list share the trigger’s accessible name.

```vue
<Label for="framework-select">Framework</Label>
<Combobox id="framework-select" :options="options" />
```

## Programmatic control

Bind the panel with `v-model:open` to open it from another button. The parent also receives updates when the user selects an option or presses Escape.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Combobox, type ComponentProps } from 'brutx-ui-vue'

const open = ref(false)
const selected = ref<ComponentProps<typeof Combobox>['modelValue']>()
const options = [
    { value: 'vue', label: 'Vue' },
    { value: 'svelte', label: 'Svelte' },
]
</script>

<template>
    <Combobox v-model="selected" v-model:open="open" :options="options" aria-label="Framework" />
    <Button type="button" @click="open = true">Choose a framework</Button>
</template>
```

## FAQ

**Q: Why does clicking an already selected option in single-select mode have no effect?**

A: In `Combobox` single-select mode, clicking an already selected option deselects it (value becomes `undefined`). This is by design to support clearing the selection. If you don't need this behavior, you can listen to the `update:modelValue` event in the parent component and restore the previous value when it becomes `undefined`.

**Q: How do I implement asynchronous option loading?**

A: Set `loading` to `true` to show the loading state, update `options` after data is loaded, and set `loading` to `false`. You can combine this with the dropdown open event to trigger data loading, avoiding loading all data at once.

**Q: How are newly created options persisted in `creative` mode?**

A: The component itself does not persist created options. You need to manually add the new option to the `options` array in the `create` event handler and update `modelValue` accordingly. For persistent storage, you can call a backend API or write to local storage in the event handler.
