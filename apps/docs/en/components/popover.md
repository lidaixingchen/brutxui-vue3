---
title: Popover
translated: true
description: Floating overlay popover that supports displaying complex bubble content around a specified element.
---

# Popover

A neo-brutalist popover component for displaying floating content anchored to a trigger element. Built on reka-ui's `PopoverRoot`, supporting modal/non-modal modes and custom anchor positioning.

## Demo

<ComponentPreview>
  <PopoverDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="popover" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Kbd } from 'brutx-ui-vue'
import { Popover, PopoverContent, PopoverTrigger } from 'brutx-ui-vue/popover'

const open = ref(false)
</script>

<template>
    <Popover v-model:open="open">
        <PopoverTrigger as-child>
            <Button>Keyboard help</Button>
        </PopoverTrigger>
        <PopoverContent class="grid gap-4">
            <p class="text-sm font-medium">
                <Kbd>Esc</Kbd> Close and return to the button.
            </p>
            <Button variant="outline" size="sm" @click="open = false">
                Got it
            </Button>
        </PopoverContent>
    </Popover>
</template>
```

## Scoped Themes

`PopoverContent` is portalled to `body` and inherits the trigger scope's theme preset, dark mode, and `--brutal-*` tokens. Changes to ancestor theme classes or inline tokens also update open content. If Teleport moves the same trigger node to another scope, the open popover follows its new ancestors. Nested Popovers and Popover-based ColorPickers follow the same rule.

The content panel's own `class` and inline tokens can override inherited values. See [theme tokens](/en/guide/theme#scoped-themes-for-portals).

## Sub-components

| Component | Description |
|-----------|-------------|
| `Popover` | Root component wrapping Reka UI’s `PopoverRoot` |
| `PopoverTrigger` | Button that opens the popover |
| `PopoverContent` | Popover content panel |
| `PopoverAnchor` | Positioning anchor from `reka-ui` |

### Trigger identity

`PopoverTrigger` generates an ID unless you set `id`. The panel uses the trigger as its accessible name by default. Set `aria-label` or `aria-labelledby` on `PopoverContent` to supply a different name. While open, the trigger’s `aria-controls` points to the panel.

## API Reference

<span id="popover-root-component"></span>
<span id="popovertrigger"></span>
<span id="popovercontent"></span>
<span id="popoveranchor"></span>
<span id="popover-root-component-1"></span>
<span id="popovercontent-1"></span>
<span id="popover-root-component-2"></span>
<span id="popovertrigger-popovercontent-popoveranchor"></span>

<ComponentApi name="popover" />

### Reka UI Primitive Features

`Popover` wraps Reka UI’s `PopoverRoot`. `PopoverTrigger` and `PopoverContent` wrap their corresponding primitives. Import `PopoverAnchor` from `reka-ui`. Expand HTML attributes, ARIA attributes, or Native events to see the forwarded members.

The `modal` prop on `Popover` controls interaction outside the panel. `PopoverContent` forwards listeners to the underlying primitive. In templates, use `@open-auto-focus` for `onOpenAutoFocus` and `@interact-outside` for `onInteractOutside`.

## Accessibility

- Press `Enter` or `Space` on the trigger to open the dialog. Press `Escape` to close it and return to the trigger.
- Focus moves to the first available control. If the panel has only text, all actions are disabled, or the first control is clipped, the panel takes focus so you can read from the top. Use `Page Down` and `Page Up` to scroll.
- Use `Tab` and `Shift+Tab` to reach controls. To set your own starting focus, use `@open-auto-focus.prevent` on `PopoverContent` and focus the desired element in your handler.
- Clicking outside closes the dialog. In modal mode, the underlying controls stay inactive while the dialog is open.

## Relationship with Popconfirm

[Popconfirm](/en/components/popconfirm) is essentially a Popover + confirm/cancel button combination. It internally uses `Popover`/`PopoverTrigger`/`PopoverContent` directly, adding a `TriangleAlert` warning icon and confirm/cancel button logic.

### When to use Popconfirm

- Simple "confirm/cancel" binary operations
- Out-of-the-box usage without assembling buttons and events manually
- Consistent dangerous action confirmation experience

### When to use Popover manually

- Custom button text, styling, or layout
- Complex content like forms or lists inside the popover
- Fine-grained control over open/close timing

Both controls below update the same draft. Confirm to archive it, then restore it with the other control. Cancel keeps the current state.

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'
import { Popover, PopoverContent, PopoverTrigger } from 'brutx-ui-vue/popover'

const open = ref(false)
const archived = ref(false)
const action = computed(() => archived.value ? 'Restore' : 'Archive')
const question = computed(() => archived.value ? 'Restore this draft?' : 'Archive this draft?')

function confirm() {
    archived.value = !archived.value
    open.value = false
}
</script>

<template>
    <p role="status">{{ archived ? 'Draft archived' : 'Draft in inbox' }}</p>
    <div class="mt-3 flex flex-wrap gap-3">
        <Popconfirm :title="question" :confirm-button-text="action" @confirm="confirm">
            <Button>{{ action }}</Button>
        </Popconfirm>

        <Popover v-model:open="open">
            <PopoverTrigger as-child>
                <Button variant="outline">Custom confirmation</Button>
            </PopoverTrigger>
            <PopoverContent :aria-label="question">
                <p class="font-black">{{ question }}</p>
                <form class="mt-3 flex flex-wrap justify-end gap-2" @submit.prevent="confirm">
                    <Button type="button" size="sm" variant="outline" @click="open = false">Cancel</Button>
                    <Button type="submit" size="sm">{{ action }}</Button>
                </form>
            </PopoverContent>
        </Popover>
    </div>
</template>
```
