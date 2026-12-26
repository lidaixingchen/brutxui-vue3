---
title: Sheet
translated: true
description: Sliding drawer component that supports sliding in from top, bottom, left, and right directions.
---

# Sheet

A neo-brutalist side panel component that can slide in from any edge. Built on top of reka-ui's Dialog primitive.

## Demo

<ComponentPreview>
  <SheetDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="sheet" />

## Usage

Change the weekly digest setting and save it. Cancel, press Esc or close the sheet to discard edits.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import {
    Button, Label, SheetContent, SheetDescription,
    SheetFooter, SheetHeader, SheetTitle, Switch,
} from 'brutx-ui-vue'
import { DialogClose as SheetClose, DialogRoot as Sheet, DialogTrigger as SheetTrigger } from 'reka-ui'

const id = useId()
const enabled = ref(true)
const draft = ref(enabled.value)

function resetDraft(open: boolean) {
    if (open) draft.value = enabled.value
}
</script>

<template>
    <div class="space-y-4">
        <Sheet @update:open="resetDraft">
            <SheetTrigger as-child>
                <Button>Open sheet</Button>
            </SheetTrigger>
            <SheetContent side="right">
                <SheetHeader>
                    <SheetTitle>Alerts</SheetTitle>
                    <SheetDescription>Save to keep this setting the next time you open the sheet.</SheetDescription>
                </SheetHeader>
                <div class="flex flex-wrap items-center justify-between gap-3 py-5">
                    <Label :for="id" class="min-w-0 wrap-anywhere">Weekly digest</Label>
                    <Switch :id="id" v-model="draft" />
                </div>
                <SheetFooter>
                    <SheetClose as-child>
                        <Button variant="outline">Cancel</Button>
                    </SheetClose>
                    <SheetClose as-child>
                        <Button variant="primary" @click="enabled = draft">Save</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
        <p role="status" aria-atomic="true" class="text-sm font-bold">
            {{ enabled ? 'Weekly digest on' : 'Weekly digest off' }}
        </p>
    </div>
</template>
```

### Direction Variants

| Direction | Description |
|-----------|-------------|
| `top` | Slides in from the top |
| `bottom` | Slides in from the bottom |
| `left` | Slides in from the left (max `sm:max-w-sm`) |
| `right` | Slides in from the right (default, max `sm:max-w-sm`) |

```vue
<script setup lang="ts">
import { DialogRoot as Sheet, DialogTrigger as SheetTrigger, DialogClose as SheetClose } from 'reka-ui'
import { Button, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from 'brutx-ui-vue'

const positions = [
    { side: 'right', label: 'Right sheet' },
    { side: 'left', label: 'Left sheet' },
    { side: 'top', label: 'Top sheet' },
    { side: 'bottom', label: 'Bottom sheet' },
] as const
</script>

<template>
    <div class="flex flex-wrap gap-3">
        <Sheet v-for="{ side, label } in positions" :key="side">
            <SheetTrigger as-child>
                <Button variant="outline">{{ label }}</Button>
            </SheetTrigger>
            <SheetContent :side="side">
                <SheetHeader>
                    <SheetTitle>{{ label }}</SheetTitle>
                    <SheetDescription>Press Esc to close the sheet and return focus to the button that opened it.</SheetDescription>
                </SheetHeader>
                <SheetFooter>
                    <SheetClose as-child>
                        <Button variant="primary">Got it</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    </div>
</template>
```

## Sub-components

| Component | Description |
|-----------|-------------|
| `Sheet` | Root primitive (`DialogRoot` imported from reka-ui as Sheet) |
| `SheetTrigger` | Trigger primitive (`DialogTrigger` imported from reka-ui) |
| `SheetPortal` | Portal primitive (`DialogPortal` imported from reka-ui) |
| `SheetContent` | Panel content with direction variants, built-in close button |
| `SheetHeader` | Header container |
| `SheetFooter` | Footer container |
| `SheetTitle` | Styled panel title wrapping Reka UI DialogTitle |
| `SheetDescription` | Styled panel description wrapping Reka UI DialogDescription |
| `SheetClose` | Close primitive (`DialogClose` imported from reka-ui) |

## Reka UI Primitives

`Sheet`, `SheetTrigger`, `SheetPortal`, and `SheetClose` are local aliases for `DialogRoot`, `DialogTrigger`, `DialogPortal`, and `DialogClose`, imported from `reka-ui`. The five styled components listed in the generated API below are imported from BrutxUI.

`Sheet` accepts the boolean `open` value for controlled state with `v-model:open`, and emits `update:open` with the new boolean state. `defaultOpen` initializes uncontrolled state and defaults to false; `modal` defaults to true. Its default slot contains the trigger and panel, and receives the current `open` state and a `close()` function.

`SheetContent` forwards additional attributes and event listeners to `DialogContent`. Event names such as `openAutoFocus` can be listened to using `@open-auto-focus` in templates. The built-in close button uses localized `sheet.close` text and sits at the top-left for `side="left"`, or at the top-right for other sides.

## API Reference

<span id="sheet-1"></span>
<span id="sheetcontent"></span>
<span id="sheetheader-sheetfooter-sheettitle-sheetdescription"></span>
<span id="sheet-2"></span>
<span id="sheetcontent-1"></span>
<span id="sheetcontent-2"></span>
<span id="sheetheader-sheetfooter-sheettitle-sheetdescription-1"></span>

<ComponentApi name="sheet" />

## Accessibility

- **Keyboard**: Supports `Escape` to close the panel
- **ARIA Attributes**: Automatically manages `aria-labelledby` (linked to `SheetTitle`) and `aria-describedby` (linked to `SheetDescription`)
- **Focus management** — Focus stays inside the sheet. If the first control is entirely out of view, the panel takes focus to keep the introduction visible. `Tab` and `Shift + Tab` bring controls into view. Closing returns focus to the trigger.
