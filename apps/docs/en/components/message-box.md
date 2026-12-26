---
title: MessageBox
description: Structured feedback modal with support for confirmations, status icons, input prompt validation, and Promise-based results.
---

# MessageBox

A Neo-Brutalist structured feedback modal component built on top of reka-ui's Dialog primitives. Supports confirmation dialogs, status badges, Prompt input validation, and provides three usage modes: declarative component, imperative functional helpers (`showMessageBox` / `showConfirm` / `showAlert` / `showPrompt`), and Composable (`useMessageBox`).

## Preview

<ComponentPreview>
  <MessageBoxDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="message-box" />

## Usage

### Declarative Component Usage

Control visibility via `v-model:open`:

```vue
<script setup>
import { ref } from 'vue'
import { MessageBox, Button } from 'brutx-ui-vue'

const isOpen = ref(false)

function handleConfirm() {
    console.log('Action confirmed')
}
</script>

<template>
    <Button @click="isOpen = true">Open Confirmation</Button>
    <MessageBox
        v-model:open="isOpen"
        title="Important Notice"
        message="This action will permanently sync all configurations. Continue?"
        type="warning"
        @confirm="handleConfirm"
    />
</template>
```

### Imperative Helper Functions

Trigger dialogs directly without template markup:

```vue
<script setup>
import { showConfirm, showAlert, showPrompt } from 'brutx-ui-vue'

async function handleConfirm() {
    const isConfirmed = await showConfirm('Are you sure you want to delete the selected items?')
    if (isConfirmed) {
        console.log('Deletion confirmed')
    }
}

async function handleAlert() {
    await showAlert('Operation completed successfully!')
}

async function handlePrompt() {
    const result = await showPrompt('Please enter a new project name:', {
        inputValue: 'My Project',
        inputPattern: /^[A-Za-z0-9_-]+$/,
        inputErrorMessage: 'Only alphanumeric characters, underscores, and hyphens are supported',
    })

    if (result.action === 'confirm') {
        console.log('Input value:', result.value)
    }
}
</script>

<template>
    <div class="flex flex-wrap gap-3">
        <button @click="handleConfirm">Confirmation Dialog (showConfirm)</button>
        <button @click="handleAlert">Alert Dialog (showAlert)</button>
        <button @click="handlePrompt">Prompt Dialog (showPrompt)</button>
    </div>
</template>
```

### Composable API (useMessageBox)

Call `useMessageBox()` during setup so dialogs opened by click handlers inherit the component’s language, including the Close, Confirm and Cancel labels.

```vue
<script setup>
import { useMessageBox } from 'brutx-ui-vue'

const { confirm, prompt, alert } = useMessageBox()

async function deleteRecord() {
    const confirmed = await confirm('Are you sure you want to delete this record?', {
        title: 'Delete Warning',
        confirmButtonText: 'Yes, Delete',
        cancelButtonText: 'Cancel',
    })
    if (confirmed) {
        // Perform deletion
    }
}
</script>

<template>
    <button @click="deleteRecord">Delete Record</button>
</template>
```

## Type Variants

Four status variants mapped to bold Neo-Brutalist color palettes:

| Type (`type`) | Color Palette | Use Case |
|---------------|---------------|----------|
| `info` | `bg-brutal-info text-brutal-info-foreground` | General notices and regular confirmations |
| `success` | `bg-brutal-success text-brutal-success-foreground` | Successful operation confirmations |
| `warning` | `bg-brutal-accent text-brutal-accent-foreground` | Destructive or irreversible action warnings (`showConfirm` default) |
| `error` | `bg-brutal-destructive text-brutal-destructive-foreground` | Critical exceptions and blocker notifications |

## Prompt Input & Regex Validation

Enable `showInput` and pass `inputPattern` for user input scenarios. When the input does not match the regex, confirmation is blocked and `inputErrorMessage` is displayed:

```vue
<script setup>
import { showPrompt } from 'brutx-ui-vue'

async function renameFile() {
    const result = await showPrompt('Please enter the new filename:', {
        title: 'Rename File',
        inputPlaceholder: 'e.g. index.ts',
        inputPattern: /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/,
        inputErrorMessage: 'Please provide a filename with a valid extension',
    })

    if (result.action === 'confirm') {
        console.log('New filename:', result.value)
    }
}
</script>
```

## API Reference

<span id="messagebox-component"></span>

<ComponentApi name="message-box" />

## Accessibility

- Press `Escape` to dismiss the topmost active dialog. Focus returns to the trigger if it can still receive focus.
- A prompt focuses the input when it opens and again if validation fails. The input references the error using `aria-describedby`. Edit the value and press `Enter` to resubmit.
- The input uses the message as its accessible name, falling back to the dialog title. To set initial focus in a declarative dialog, call `event.preventDefault()` in `@open-auto-focus` and focus the desired control.

## Imperative & Composable API

### showMessageBox(options)

Both `showMessageBox(options)` and `useMessageBox().show(options)` return a `MessageBoxInstance`.

```ts
import { showMessageBox, type MessageBoxResult } from 'brutx-ui-vue'

const { promise } = showMessageBox({
    title: 'System Notice',
    message: 'Core service upgraded successfully.',
    type: 'success',
})

const result: MessageBoxResult = await promise
// result.action: 'confirm' | 'cancel' | 'destroy'
```

For apps using `BrutxUIPlugin`, read the dialog DOM after the outermost `app.runWithContext()` returns. See [application context and mounting](./message.md#application-context-for-imperative-overlays).

### Promise Results

`MessageBoxInstance.promise` resolves to a `MessageBoxResult` when the instance closes or is destroyed. It rejects if the initial mount fails while the promise is pending.

```ts
export type MessageBoxAction = 'confirm' | 'cancel' | 'destroy'

export interface MessageBoxResult {
    action: MessageBoxAction
    /** Input text value on confirm (Prompt mode) */
    value?: string
}
```

| `action` | Trigger |
| --- | --- |
| `confirm` | The confirm button. Input mode includes `value`. |
| `cancel` | The cancel button, Escape, the backdrop, the close button, `close()` without a result, or SSR. |
| `destroy` | `destroy()` without a result or global cleanup with `destroyBrutxUI()`. |

Use `close(result)` or `destroy(result)` to pass an explicit result. The Promise keeps the first accepted result, and destruction or global cleanup can still remove the instance during its leave transition.

`showConfirm` and `useMessageBox().confirm` resolve to `true` only for the `confirm` result. `showPrompt` and `useMessageBox().prompt` resolve to the same `MessageBoxResult`. `showAlert` and `useMessageBox().alert` resolve to `void` after the instance closes or is destroyed.

## FAQ

**Q: How does MessageBox stack with other modals?**

A: Declarative Dialog, AlertDialog, Sheet, and MessageBox share an active stack with imperative modals in the same document. By default, a new MessageBox opens above the active modal panels. An explicit `zIndex` sets both the panel and backdrop layer. A MessageBox below an existing modal stays painted and receives pointer input, focus, and Escape once it becomes the top modal. When it closes, focus returns to the invoking element if it remains focusable and belongs to the top modal, including a portalled overlay, or if there are no active modals. If the target is unavailable, the top modal keeps or receives focus.

**Q: Is it safe to call in SSR environments?**

A: During SSR, the handles from `showMessageBox` and `useMessageBox().show` immediately resolve to `{ action: 'cancel' }`. The confirm, prompt, and alert shortcuts resolve to `false`, `{ action: 'cancel' }`, and `void`, respectively.
