---
title: Switch
description: Toggle switch component for quick true/false boolean state switching.
translated: true
---

# Switch

A Neo-Brutalism sliding switch built on reka-ui's Switch primitive, featuring a bold border, a fixed hard shadow, and a solid thumb, with v-model support.

The thumb follows the reading direction of its container. Inside `dir="rtl"`, the thumb sits on the right when off and moves to the left when on.

## Demo

<ComponentPreview>
  <SwitchDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="switch" />

## Usage

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Switch } from 'brutx-ui-vue'

const id = useId()
const enabled = ref(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Switch :id="id" v-model="enabled" />
        <Label :for="id">Airplane mode</Label>
    </div>
</template>
```

Use `defaultValue` to set the initial uncontrolled state at mount:

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Label, Switch } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Switch :id="id" default-value />
        <Label :for="id">Receive notifications</Label>
    </div>
</template>
```

When upgrading, rename `defaultChecked` to `defaultValue` and remove `shape`. For a custom switch, use `switchRootVariants({ variant, size })` for the track and call `switchThumbVariants()` for the thumb. The thumb inherits its dimensions from the track. Both functions are exported from `brutx-ui-vue/switch`.

### Status Labels

Enable `showLabels` to display the current state inside the thumb. The built-in labels are `I` for on and `O` for off. Customize the text or symbols with `checkedLabel` and `uncheckedLabel`; omitted values use the locale's `switch.checkedLabel` and `switch.uncheckedLabel` text.

The thumb reserves space for the wider of the two labels. Use short text such as `ON` and `OFF` or a single symbol. Long labels are truncated, so put instructions in an external `Label`. The marks are decorative. The switch exposes its state through `aria-checked` and its name through the associated label or `ariaLabel`.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Switch } from 'brutx-ui-vue'

const powerId = useId()
const syncId = useId()
const power = ref(true)
const sync = ref(false)
</script>

<template>
    <div class="flex items-center gap-3">
        <Switch :id="powerId" v-model="power" show-labels />
        <Label :for="powerId">Device power</Label>
    </div>
    <div class="flex items-center gap-3">
        <Switch :id="syncId" v-model="sync" show-labels checked-label="ON" unchecked-label="OFF" />
        <Label :for="syncId">Auto sync</Label>
    </div>
</template>
```

### Switch Motion

The outer frame and hard shadow remain fixed during hover, press, and state changes. The thumb moves horizontally over 180ms with `ease-brutal-snap`, while the track changes color over 120ms. Keyboard focus indicators appear immediately.

When the system enables reduced motion (`prefers-reduced-motion: reduce`), the thumb position and track color change immediately.

### Disabled State

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Label, Switch } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Switch :id="id" disabled />
        <Label :for="id" disabled>Sync settings</Label>
    </div>
</template>
```

### Custom Accessibility Label

Associate a visible name using `id` and a `Label` with `for`, or wrap the switch in a `Label`. Clicking the associated label toggles the switch. Use `ariaLabelledby` to reference another naming element with the highest priority, or `ariaLabel` to provide an explicit name. The locale fallback is used only without an explicit name or associated label.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Switch } from 'brutx-ui-vue'

const id = useId()
const sync = ref(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Switch :id="id" v-model="sync" aria-label="Auto sync data" />
        <Label :for="id">Auto sync</Label>
    </div>
</template>
```

### Native Forms

Set `name` to submit the enabled, checked switch as `name/value` with its owning native `<form>`. The default `value` is `on`. Off or disabled fields are omitted. Combine `required` with `name` to require the switch to be on for native validation.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Label, Switch } from 'brutx-ui-vue'

const id = useId()
const result = ref('')

function readForm(event: Event) {
    const form = event.currentTarget as HTMLFormElement
    result.value = 'notifications = ' + new FormData(form).get('notifications')
}
</script>

<template>
    <form class="min-w-0 space-y-3 wrap-anywhere" @submit.prevent="readForm" @reset="result = ''">
        <div class="flex items-center gap-3">
            <Switch :id="id" name="notifications" value="enabled" default-value required @update:model-value="result = ''" />
            <Label :for="id" required>Receive notifications</Label>
        </div>
        <div class="flex flex-wrap gap-3">
            <Button type="submit" size="sm">Submit</Button>
            <Button type="reset" size="sm" variant="outline">Reset</Button>
        </div>
        <p role="status">{{ result }}</p>
    </form>
</template>
```

A native form reset restores an uncontrolled switch to its `defaultValue` at mount without playing the toggle sound. Controlled state remains determined by `v-model`; update the binding in the form's `reset` handler when needed. Cancelling the reset event preserves the current state.

## API Reference

<ComponentApi name="switch" />

## Accessibility

- **Keyboard**: Supports `Space` / `Enter` to toggle switch state
- **ARIA attributes**: Automatically manages `role="switch"`, `aria-checked`, and `aria-required`; supports a visible associated Label, `ariaLabelledby`, and an explicit `ariaLabel`
- **Focus management**: Focusable via Tab key, uses `--brutal-ring` token for visible focus ring
- **Reduced motion**: Respects `prefers-reduced-motion` by disabling thumb and track transitions
- **Label isolation**: `showLabels` status labels carry `aria-hidden="true"`; `aria-checked` conveys the switch state

