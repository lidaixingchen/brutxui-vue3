---
title: Tags Input
description: A tags input component for adding tags or categories by typing or pasting, with keyboard shortcuts and backspace deletion support.
translated: true
---

# Tags Input

A neo-brutalist style tag entry component built on reka-ui primitives. Commonly used in form scenarios such as article tags, email recipients, and keyword filtering. Supports keyboard shortcuts, delimiter-based auto-add, and multiple color variants.

## Demo

<ComponentPreview>
  <TagsInputDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="tags-input" />

## Usage

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from 'brutx-ui-vue'

const id = useId()
const tags = ref(['vue', 'css'])
</script>

<template>
    <div class="min-w-0 space-y-2">
        <Label :for="id">Article tags</Label>
        <TagsInput :model-value="tags" @update:model-value="tags = $event.map(String)" aria-label="Article tags">
            <TagsInputItem v-for="tag in tags" :key="tag" :value="tag">
                <TagsInputItemText>{{ tag }}</TagsInputItemText>
                <TagsInputItemDelete />
            </TagsInputItem>
            <TagsInputInput :id="id" placeholder="Type and press Enter" />
        </TagsInput>
    </div>
</template>
```

## Variants

You can customize the color scheme of individual tags using the `variant` prop on `TagsInputItem`:

| Variant | Description |
|---------|-------------|
| `primary` | Default coral background with black bold border |
| `secondary` | Mint green background |
| `accent` | Brutal yellow background |
| `success` | Classic green background |
| `danger` | Classic red background |
| `default` | Plain white background |

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from 'brutx-ui-vue'

const id = useId()
const tags = ref(['vue', 'css'])
</script>

<template>
    <div class="min-w-0 space-y-2">
        <Label :for="id">Technologies</Label>
        <TagsInput :model-value="tags" @update:model-value="tags = $event.map(String)" aria-label="Technologies">
            <TagsInputItem v-for="tag in tags" :key="tag" :value="tag" variant="secondary">
                <TagsInputItemText>{{ tag }}</TagsInputItemText>
                <TagsInputItemDelete />
            </TagsInputItem>
            <TagsInputInput :id="id" placeholder="Type and press Enter" />
        </TagsInput>
    </div>
</template>
```

## Sub-components

| Component | Description |
|-----------|-------------|
| `TagsInput` | Root component that manages the tag list state |
| `TagsInputInput` | Text input field |
| `TagsInputItem` | Individual tag item container |
| `TagsInputItemText` | Tag text content |
| `TagsInputItemDelete` | Tag delete button |

## API Reference

<span id="tagsinput"></span>
<span id="tagsinputinput"></span>
<span id="tagsinputitem"></span>
<span id="tagsinputitemdelete"></span>
<span id="tagsinputitemtext"></span>
<span id="tagsinput-1"></span>
<span id="tagsinputitemdelete-1"></span>

<ComponentApi name="tags-input" />

## Accessibility

- Set `ariaLabel` on `TagsInput` to name the group, for example “Article tags”. The default comes from `t('tagsInput.label')`. The editor uses the group name as a native `title` fallback, which can also appear as a browser tooltip. Use a visible `Label`, `aria-label` or `aria-labelledby` to name the editor separately.
- Each `TagsInputItemDelete` button combines “Delete tag” with its tag text. Its `ariaLabel` prop accepts a complete action name, such as “Remove Alex from recipients”.
- With an empty editor, press `Backspace` once to select the last enabled tag. Press `Backspace` or `Delete` to remove it. Arrow keys follow display order and skip disabled tags. Clicking a delete button returns focus to the editor unless the `removeTag` handler moves focus elsewhere.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from 'brutx-ui-vue'

const id = useId()
const tags = ref(['vue', 'css'])
</script>

<template>
    <div class="min-w-0 space-y-2">
        <Label :for="id">Article tags</Label>
        <TagsInput :model-value="tags" @update:model-value="tags = $event.map(String)" aria-label="Article tags">
            <TagsInputItem v-for="tag in tags" :key="tag" :value="tag">
                <TagsInputItemText>{{ tag }}</TagsInputItemText>
                <TagsInputItemDelete :ariaLabel="'Remove tag ' + tag" />
            </TagsInputItem>
            <TagsInputInput :id="id" placeholder="Type and press Enter" />
        </TagsInput>
    </div>
</template>
```

## FAQ

**Q: How do I use objects as tag values instead of strings?**

A: When tag values are objects, you must provide a `convertValue` function to convert the input string to the target object type. It is also recommended to provide a `displayValue` function to customize the tag display text. If `convertValue` is not provided, the component will use strings as tag values.

**Q: Why doesn't adding a tag work after setting the `max` attribute?**

A: When the number of tags reaches the `max` limit, new tags will not be added and the `invalid` event will be triggered. You can listen to this event to display a message to the user. If `max` is set to `0`, there is no limit on the number of tags.

**Q: How do I automatically split multiple tags on paste?**

A: Set `addOnPaste` to `true`, and text containing delimiters will be automatically split into multiple tags when pasted. The default delimiter is a comma (`,`), which can be customized via the `delimiter` prop (supports strings and regular expressions). For example, set `delimiter=";"` to split by semicolons.
