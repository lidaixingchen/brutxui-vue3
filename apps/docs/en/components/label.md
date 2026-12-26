---
title: Label
description: Text label associated with form controls, supporting disabled state and click-to-focus behavior.
translated: true
---

# Label

Neo-brutalist label component for form fields, with variant support.

## Demo

<ComponentPreview>
  <LabelDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="label" />

## Usage

```vue
<script setup>
import { useId } from 'vue'
import { Label, Input } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex flex-col gap-2">
        <Label :for="id">Email</Label>
        <Input :id="id" type="email" placeholder="you@example.com" />
    </div>
</template>
```

### Required Indicator

Set `required` on `Label` to show an asterisk after the text. Set `required` on the associated control as well so the browser can identify and validate the field.

```vue
<script setup>
import { useId } from 'vue'
import { Label, Input } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex flex-col gap-2">
        <Label :for="id" required>Username</Label>
        <Input :id="id" required placeholder="Enter your username" />
    </div>
</template>
```

## Variants

| Variant | Description |
|------|------|
| `default` | Standard foreground text |
| `error` | Destructive (red) text |
| `success` | Success (green) text |
| `muted` | Muted foreground text |

## Sizes

| Size | Font Size | Line Height |
|------|----------|------|
| `sm` | `text-xs` | `leading-snug` |
| `default` | `text-sm` | `leading-snug` |
| `lg` | `text-base` | `leading-snug` |

```vue
<script setup>
import { Label } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Label size="sm">Small Label</Label>
        <Label size="default">Default Label</Label>
        <Label size="lg">Large Label</Label>
    </div>
</template>
```

## API Reference

<ComponentApi name="label" />

## Accessibility

The Label component renders as an HTML `<label>` element. When using the `for` attribute, it associates with the matching form control, improving accessibility and click-to-focus behavior.

- Set `required` on the associated control. For custom controls that support it, use `aria-required="true"` to convey the required state.
- The required indicator `*` is marked as `aria-hidden="true"` to avoid duplicate announcements by screen readers
- Pass `disabled` to explicitly show the disabled label state and set `aria-disabled="true"`; `peer-disabled` styling remains available
