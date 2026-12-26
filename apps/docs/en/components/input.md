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
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" aria-label="Name" placeholder="Enter your name" />
</template>
```

### With Label

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Input, Label } from 'brutx-ui-vue'

const id = useId()
const email = ref('')
</script>

<template>
    <div class="space-y-2">
        <Label :for="id" required>Email</Label>
        <Input :id="id" name="email" v-model="email" type="email" required placeholder="you@example.com" />
    </div>
</template>
```

`id`, `name`, and `required` are forwarded to the native `<input>`: `id` associates a visible label, `name` becomes the form submission field name, and `required` enables native browser validation. Other native and ARIA attributes also reach the input control.

### Disabled State

```vue
<script setup lang="ts">
import { Input } from 'brutx-ui-vue'
</script>

<template>
    <Input disabled aria-label="Name" placeholder="Editing unavailable" />
</template>
```

### Readonly State

Set a readonly input via the `readonly` prop. In readonly state, the input is not editable but remains focusable for text selection. The cursor style is `cursor-default`, and opacity is not reduced (unlike `disabled`).

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('Read only. Select and copy this text.')
</script>

<template>
    <Input v-model="value" readonly aria-label="Name" />
</template>
```

### Error Messages

The error clears as soon as the email address is valid. The error message uses `role="alert"`. When you provide `aria-describedby`, the field references the error first, followed by your existing descriptions.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('alex@')
const invalid = ref(true)

function checkEmail(event: Event) {
    if (event.currentTarget instanceof HTMLInputElement) {
        invalid.value = !event.currentTarget.validity.valid
    }
}
</script>

<template>
    <Input
        v-model="value"
        type="email"
        required
        @input="checkEmail"
        aria-label="Email"
        :variant="invalid ? 'error' : 'default'"
        error-message="Enter a valid email address."
        placeholder="you@example.com"
    />
</template>
```

### Clearable

With `clearable`, a nonempty, editable input shows a clear button on hover or focus. Press `Tab` to reach the button, then `Enter` to clear the value and return focus to the field. Search fields use the same button. Clearing updates `v-model` and emits `clear`.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('Clear this text')
</script>

<template>
    <Input v-model="value" type="search" clearable aria-label="Search" />
</template>
```

### Password Toggle

Show a password visibility toggle button for password inputs.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" type="password" show-password autocomplete="new-password" aria-label="Password" placeholder="Enter password" />
</template>
```

### Word Limit

Show character count when `show-word-limit` and `maxlength` are both set.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const limit = 100
const value = ref('')
</script>

<template>
    <Input v-model="value" :maxlength="limit" show-word-limit aria-label="Summary" :placeholder="`Up to ${limit} characters`" />
</template>
```

### Icons And Addons

Use `prefixIcon`, `suffixIcon`, and the `prepend` and `append` slots for adornments. They follow the input's reading direction. On right-to-left pages, set `dir="ltr"` for a URL to keep the protocol, site name and domain suffix in order.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'
import { Search } from '@lucide/vue'

const url = ref('brutx-ui')
</script>

<template>
    <div class="space-y-4">
        <Input :prefix-icon="Search" aria-label="Search projects" placeholder="Keyword" />
        <Input v-model="url" dir="ltr" aria-label="Site name">
            <template #prepend>https://</template>
            <template #append>.com</template>
        </Input>
    </div>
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
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const value = ref('')
</script>

<template>
    <Input v-model="value" variant="inset" aria-label="Name" placeholder="Inset field" />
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
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { Button, Input } from 'brutx-ui-vue'

const field = useTemplateRef<InstanceType<typeof Input>>('field')
</script>

<template>
    <div class="space-y-3">
        <Input ref="field" aria-label="Name" placeholder="Use the button to focus" />
        <Button type="button" @click="field?.focus()">Focus input</Button>
    </div>
</template>
```


## Accessibility

Enhance input accessibility with ARIA attributes for assistive technologies (e.g. screen readers):

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'

const email = ref('')
</script>

<template>
    <Input v-model="email" type="email" aria-label="Email" required :aria-invalid="false" placeholder="you@example.com" />
</template>
```
