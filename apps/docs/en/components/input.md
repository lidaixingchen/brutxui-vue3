---
title: Input
description: Single-line text input with neobrutalist highlight border and custom placeholder.
translated: true
---

# Input

Neobrutalist-styled text input with variants, sizes, and v-model two-way binding.

## Demo

<ComponentPreview>
  <InputDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="input" />

## Usage

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" placeholder="Enter your name..." />
</template>
```

### With Label

```vue
<script setup>
import { ref } from 'vue'
import { Input, Label } from 'brutx-ui-vue'

const email = ref('')
</script>

<template>
    <div class="space-y-2">
        <Label for="email">Email</Label>
        <Input id="email" name="email" v-model="email" type="email" required placeholder="you@example.com" />
    </div>
</template>
```

`id`, `name`, and `required` are forwarded to the native `<input>`: `id` associates a visible label, `name` becomes the form submission field name, and `required` enables native browser validation. Other native and ARIA attributes also reach the input control.

### Disabled State

```vue
<script setup>
import { Input } from 'brutx-ui-vue'
</script>

<template>
    <Input disabled placeholder="Disabled input" />
</template>
```

### Readonly State

Set a readonly input via the `readonly` prop. In readonly state, the input is not editable but remains focusable for text selection. The cursor style is `cursor-default`, and opacity is not reduced (unlike `disabled`).

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('Readonly content, selectable and copyable but not editable')
</script>

<template>
    <Input v-model="value" readonly />
</template>
```

### Clearable

With `clearable`, a nonempty, editable input shows a clear button on hover or focus. Press `Tab` to reach the button, then `Enter` to clear the value and return focus to the field. Search fields use the same button. Clearing updates `v-model` and emits `clear`.

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('Clear me!')
</script>

<template>
    <Input v-model="value" type="search" clearable aria-label="Search" />
</template>
```

### Password Toggle

Show a password visibility toggle button for password inputs.

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const password = ref('')
</script>

<template>
    <Input v-model="password" type="password" show-password placeholder="Enter password" />
</template>
```

### Word Limit

Show character count when `show-word-limit` and `maxlength` are both set.

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" maxlength="100" show-word-limit placeholder="Max 100 characters" />
</template>
```

### Icons And Addons

Use `prefixIcon`, `suffixIcon`, and the `prepend` and `append` slots for adornments. They follow the input's reading direction. On right-to-left pages, set `dir="ltr"` for a URL to keep the protocol, site name and domain suffix in order.

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'
import { Search } from '@lucide/vue'

const url = ref('')
</script>

<template>
    <Input :prefix-icon="Search" placeholder="Search projects" />

    <Input v-model="url" dir="ltr" placeholder="Enter URL">
        <template #prepend>https://</template>
        <template #append>.com</template>
    </Input>
</template>
```

## Variants

| Variant | Description |
|---------|-------------|
| `default` | Standard border with hover lift and cover-shadow press; shadow enlarges on focus |
| `error` | Error border with primary shadow on focus |
| `success` | Success border with secondary shadow on focus |
| `inset` | Stamped groove: static recessed form (inset shadow) with deliberately no hover/press/focus-lift feedback — the physical metaphor is "sunk into the shell" |

```vue
<template>
    <Input v-model="value" variant="inset" placeholder="Stamped groove form" />
</template>
```

## Sizes

| Size | Height | Padding | Font Size |
|------|--------|---------|-----------|
| `sm` | `h-9` | `px-3 py-1` | `text-sm` |
| `default` | `h-11` | `px-4 py-2` | `text-base` |
| `lg` | `h-14` | `px-5 py-3` | `text-lg` |

## API Reference

<span id="exposed-methods-defineexpose"></span>

<ComponentApi name="input" />

## Data Types

HTMLInputType contains the native input types supported by HTMLInputElement.type: button, checkbox, color, date, datetime-local, email, file, hidden, image, month, number, password, radio, range, reset, search, submit, tel, text, time, url, and week.

## Programmatic Control

Use a component ref to call the native input operations below. See the API reference for all members.

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const inputRef = ref(null)
function handleFocus() {
    inputRef.value?.focus()
}
</script>

<template>
    <Input ref="inputRef" placeholder="Click button to focus" />
    <button @click="handleFocus">Focus Input</button>
</template>
```


## Accessibility

Enhance input accessibility with ARIA attributes for assistive technologies (e.g. screen readers):

```vue
<script setup>
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const email = ref('')
</script>

<template>
    <Input
        v-model="email"
        type="email"
        aria-label="Email address"
        aria-required="true"
        aria-invalid="false"
        placeholder="you@example.com"
    />
</template>
```
