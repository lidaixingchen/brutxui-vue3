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

Use `v-model:open` to control the dialog. Your choice appears below the trigger.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, MessageBox } from 'brutx-ui-vue'

const isOpen = ref(false)
const result = ref('')

function openDialog(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    isOpen.value = true
}
</script>

<template>
    <Button type="button" variant="primary" aria-haspopup="dialog" @click="openDialog" :aria-expanded="isOpen">
        Sync settings
    </Button>
    <MessageBox
        v-model:open="isOpen"
        title="Sync settings?"
        message="This will replace the settings on your other devices."
        type="warning"
        confirm-button-text="Sync"
        @confirm="result = 'Sync confirmed'"
        @cancel="result = 'Sync cancelled'"
    />
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ result }}</p>
</template>
```

### Imperative Helper Functions

The helpers request confirmation, display details and collect input. Rename the project, then open Details to check its new name.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, showConfirm, showAlert, showPrompt } from 'brutx-ui-vue'

const project = ref('my-project')
const result = ref('')

function focusTrigger(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
}

async function archive() {
    const confirmed = await showConfirm('Archive this project?')
    result.value = confirmed ? 'Archive confirmed' : 'Archive cancelled'
}

async function showDetails() {
    await showAlert(project.value, { title: 'Project name' })
    result.value = 'Details closed'
}

async function rename() {
    const response = await showPrompt('Enter a new project name', {
        inputValue: project.value,
        inputPattern: /^[A-Za-z0-9_-]+$/,
        inputErrorMessage: 'Use letters, numbers, underscores or hyphens',
    })
    if (response.action === 'confirm' && response.value) {
        project.value = response.value
        result.value = project.value
    } else {
        result.value = 'Project name kept'
    }
}
</script>

<template>
    <div class="flex flex-wrap gap-3">
        <Button type="button" variant="outline" aria-haspopup="dialog" @click="archive" @click.capture="focusTrigger">Archive</Button>
        <Button type="button" variant="outline" aria-haspopup="dialog" @click="showDetails" @click.capture="focusTrigger">Details</Button>
        <Button type="button" variant="outline" aria-haspopup="dialog" @click="rename" @click.capture="focusTrigger">Rename</Button>
    </div>
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ result }}</p>
</template>
```

### Composable API (useMessageBox)

Call `useMessageBox()` during setup so dialogs opened by click handlers inherit the component’s language, including the Close, Confirm and Cancel labels.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, useMessageBox } from 'brutx-ui-vue'

const { confirm } = useMessageBox()
const result = ref('')

async function clearDraft(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    const confirmed = await confirm('Clearing the draft will discard unsaved changes.', {
        title: 'Clear the draft?',
        confirmButtonText: 'Clear',
        cancelButtonText: 'Keep',
    })
    result.value = confirmed ? 'Clear selected' : 'Draft kept'
}
</script>

<template>
    <Button type="button" variant="danger" aria-haspopup="dialog" @click="clearDraft">Clear draft</Button>
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ result }}</p>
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

`showPrompt` enables input. Set `showInput` on the declarative component. Try `draft` to see the validation message, then enter `draft.md` and press `Enter`.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, showPrompt } from 'brutx-ui-vue'

const filename = ref('index.ts')

async function renameFile(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    const result = await showPrompt('Enter a filename with an extension', {
        title: 'Rename file',
        inputValue: filename.value,
        inputPattern: /^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/,
        inputErrorMessage: 'Use one name and one extension, such as index.ts',
    })
    if (result.action === 'confirm' && result.value) filename.value = result.value
}
</script>

<template>
    <Button type="button" variant="primary" aria-haspopup="dialog" @click="renameFile">Rename file</Button>
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ filename }}</p>
</template>
```

## API Reference

<span id="messagebox-component"></span>

<ComponentApi name="message-box" />

## Accessibility

- When the first action is outside the viewport, focus stays on the panel so you can read from the start. Press `Tab` to reach the actions.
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
