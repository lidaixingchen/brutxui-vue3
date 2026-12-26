---
title: Textarea
description: Multi-line text input area with auto-resize or fixed row height and hard border styling.
translated: true
---

# Textarea

Neobrutalist-styled multi-line text input with variants, sizes, and v-model.

## Demo

<ComponentPreview>
  <TextareaDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="textarea" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Textarea v-model="value" aria-label="Message" placeholder="Write a message" />
</template>
```

### With Label

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Textarea, Label } from 'brutx-ui-vue'

const id = useId()
const bio = ref('')
</script>

<template>
    <div class="space-y-2">
        <Label :for="id" required>Biography</Label>
        <Textarea :id="id" name="bio" v-model="bio" required placeholder="Tell us about yourself" />
    </div>
</template>
```

`id`, `name`, and `required` are forwarded to the native `<textarea>`, so visible labels, form submission names, and browser required validation apply to the field itself. Other native and ARIA attributes are forwarded to the textarea as well.

### Disabled State

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <Textarea disabled aria-label="Message" placeholder="Editing unavailable" />
</template>
```

### Readonly State

Set a readonly textarea via the `readonly` prop. In readonly state, the textarea is not editable but remains focusable for text selection. The cursor style is `cursor-default`, and opacity is not reduced (unlike `disabled`).

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const value = ref('Read only. Select and copy this text.')
</script>

<template>
    <Textarea v-model="value" readonly aria-label="Message" />
</template>
```

### Error Messages

Use `variant="error"` and `errorMessage` to show an error below the textarea. The error message uses `role="alert"`. When you provide `aria-describedby`, the field references the error first, followed by your existing descriptions.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const value = ref('')
const invalid = computed(() => !value.value.trim())
</script>

<template>
    <Textarea
        v-model="value"
        aria-label="Message"
        :variant="invalid ? 'error' : 'default'"
        error-message="Enter a message."
        placeholder="Write a message"
    />
</template>
```

## Variants

| Variant | Description |
| --- | --- |
| `default` | Standard border |
| `error` | Destructive border with primary focus shadow |
| `success` | Success border with secondary focus shadow |

Set different border styles via the `variant` prop:

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Textarea variant="default" aria-label="Default" placeholder="Default" />
        <Textarea variant="error" aria-label="Error" placeholder="Error" />
        <Textarea variant="success" aria-label="Success" placeholder="Success" />
    </div>
</template>
```

## Sizes

| Size | Padding | Font Size |
| --- | --- | --- |
| `sm` | `px-3 py-2` | `text-sm` |
| `default` | `px-4 py-3` | `text-base` |
| `lg` | `px-5 py-4` | `text-lg` |

Set different sizes via the `size` prop:

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <div class="space-y-4">
        <Textarea size="sm" aria-label="Small" placeholder="Small" />
        <Textarea size="default" aria-label="Medium" placeholder="Medium" />
        <Textarea size="lg" aria-label="Large" placeholder="Large" />
    </div>
</template>
```

## Programmatic Control

Access the component instance via `ref` to call the following methods:

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { Button, Textarea } from 'brutx-ui-vue'

const field = useTemplateRef<InstanceType<typeof Textarea>>('field')
</script>

<template>
    <div class="space-y-3">
        <Textarea ref="field" aria-label="Message" placeholder="Use the button to focus" />
        <Button type="button" @click="field?.focus()">Focus textarea</Button>
    </div>
</template>
```

## API Reference

<span id="exposed-methods-defineexpose"></span>

<ComponentApi name="textarea" />

## Accessibility

- **ARIA attributes**: Supports `aria-label`, `aria-labelledby`, `aria-describedby`, `aria-invalid`, `aria-required` attributes for assistive technologies (e.g. screen readers)

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'

const bio = ref('')
</script>

<template>
    <Textarea v-model="bio" aria-label="Biography" required :aria-invalid="false" placeholder="Tell us about yourself" />
</template>
```

## Customization

Textarea defaults to `resize-none`. To allow resizing, override with a custom class:

```vue
<script setup lang="ts">
import { Textarea } from 'brutx-ui-vue'
</script>

<template>
    <Textarea class="resize-y" aria-label="Message" placeholder="Drag to resize vertically" />
</template>
```
