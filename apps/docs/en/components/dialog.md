---
title: Dialog
translated: true
description: Modal dialog with focus locking, ARIA role markup, and hard-edge overlay design.
---

# Dialog

A neo-brutalist modal dialog built on top of reka-ui's Dialog primitive. Supports overlay, close button, and composable sub-components.

## Demo

<ComponentPreview>
  <DialogDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="dialog" />

## Usage

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import {
    Button, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription, Input, Label,
} from 'brutx-ui-vue'
import { Form } from 'brutx-ui-vue/form'

const nameId = useId()
const name = ref('Alex')
const draft = ref(name.value)
const open = ref(false)

function edit(value: boolean) {
    if (value) draft.value = name.value
    open.value = value
}

function save() {
    const next = draft.value.trim()
    if (!next) return
    name.value = next
    open.value = false
}
</script>

<template>
    <p role="status" class="mb-3 font-bold wrap-anywhere">Display name {{ name }}</p>
    <Dialog :open="open" @update:open="edit">
        <DialogTrigger as-child>
            <Button type="button" variant="primary">Edit name</Button>
        </DialogTrigger>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Edit name</DialogTitle>
                <DialogDescription>Save to update the name on your profile.</DialogDescription>
            </DialogHeader>
            <Form class="space-y-5 pt-5" @submit="save">
                <div class="grid gap-3">
                    <Label :for="nameId">Display name</Label>
                    <Input :id="nameId" v-model="draft" required autocomplete="off" />
                </div>
                <DialogFooter>
                    <DialogClose as-child>
                        <Button type="button" variant="outline">Cancel</Button>
                    </DialogClose>
                    <Button type="submit" variant="primary" :disabled="!draft.trim()">Save</Button>
                </DialogFooter>
            </Form>
        </DialogContent>
    </Dialog>
</template>
```

## Sizes

Control the max-width of the dialog via the `size` prop on `DialogContent`. Defaults to `default` (`max-w-lg`).

| Size | Max Width | Use Case |
|------|-----------|----------|
| `sm` | `max-w-sm` | Confirmation dialogs, simple prompts |
| `default` | `max-w-lg` | Standard forms, general content |
| `lg` | `max-w-2xl` | Multi-column forms, detailed settings |
| `xl` | `max-w-4xl` | Complex content, data display |
| `full` | `max-w-[calc(100vw-2rem)]` | Large content, full-screen interactions |

```vue
<script setup lang="ts">
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import { Button, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from 'brutx-ui-vue'
</script>

<template>
    <Dialog>
        <DialogTrigger as-child>
            <Button type="button" variant="outline">View access details</Button>
        </DialogTrigger>
        <DialogContent size="sm">
            <DialogHeader>
                <DialogTitle>Who can view my profile?</DialogTitle>
                <DialogDescription>Only you can see your profile when it is private.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
                <DialogClose as-child>
                    <Button type="button" variant="primary">Got it</Button>
                </DialogClose>
            </DialogFooter>
        </DialogContent>
    </Dialog>
</template>
```

## Sub-components

| Component | Description |
|-----------|-------------|
| `Dialog` | Root component (import directly from reka-ui: `import { DialogRoot as Dialog } from 'reka-ui'`) |
| `DialogTrigger` | Button that opens the dialog (import directly from reka-ui: `import { DialogTrigger } from 'reka-ui'`) |
| `DialogContent` | Dialog content panel with overlay |
| `DialogHeader` | Header container |
| `DialogFooter` | Footer container with flex layout |
| `DialogTitle` | Dialog title |
| `DialogDescription` | Dialog description text |
| `DialogClose` | Close button (import directly from reka-ui: `import { DialogClose } from 'reka-ui'`) |
| `DialogOverlay` | Background overlay |
| `DialogPortal` | Portal container (import directly from reka-ui: `import { DialogPortal } from 'reka-ui'`) |
| `DialogEnhanced` | Enhanced dialog with draggable and resizable support |

### DialogEnhanced Usage

An enhanced dialog that supports dragging and resizing:

```vue
<script setup lang="ts">
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import { Button, DialogEnhanced, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from 'brutx-ui-vue'
</script>

<template>
    <Dialog>
        <DialogTrigger as-child>
            <Button type="button" variant="outline">Move and resize</Button>
        </DialogTrigger>
        <DialogEnhanced draggable resizable drag-handle=".dialog-header">
            <DialogHeader class="dialog-header">
                <DialogTitle>Adjust the preview</DialogTitle>
                <DialogDescription>
                    Drag the header to move the window or a corner to resize it.
                </DialogDescription>
            </DialogHeader>
            <p class="py-5 font-bold wrap-anywhere">Alex · Private</p>
            <DialogFooter>
                <DialogClose as-child>
                    <Button type="button" variant="primary">Done</Button>
                </DialogClose>
            </DialogFooter>
        </DialogEnhanced>
    </Dialog>
</template>
```

The panel and overlay inherit the trigger's theme and text direction. When there is no trigger, they use the settings where the component is declared. Set `dir`, `aria-*`, `data-*`, and custom styles on `DialogEnhanced`. Use `@open-auto-focus.prevent` to focus a specific field yourself.

The built-in close button, `Escape`, and clicks on the overlay request dismissal. Use `@escape-key-down.prevent` or `@pointer-down-outside.prevent` to intercept the corresponding action. Other requests run `beforeClose`. The dialog stays open if the hook returns or resolves to `false`. When `v-model:open` on `DialogRoot` controls the dialog, the parent accepts the close request by updating that state.

## API Reference

<span id="dialog-root-component"></span>
<span id="dialogtrigger"></span>
<span id="dialogcontent"></span>
<span id="dialogclose"></span>
<span id="dialogenhanced"></span>
<span id="dialogheader-dialogfooter-dialogtitle-dialogdescription-dialogoverlay"></span>
<span id="dialogroot"></span>
<span id="dialogenhanced-events"></span>
<span id="dialog-1"></span>
<span id="dialogcontent-dialogheader-dialogfooter-dialogtitle-dialogdescription-dialogoverlay-dialogenhanced-slots"></span>

<ComponentApi name="dialog" />

### Reka UI Primitives

DialogRoot, DialogTrigger, DialogClose, and DialogPortal are primitives imported directly from reka-ui in the examples. DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription, DialogOverlay, and DialogEnhanced are BrutxUI components. DialogEnhanced must be used within the context provided by DialogRoot.

## Accessibility

- **Keyboard**: Press `Escape` to close the dialog
- **Focus management** — Focus stays inside the dialog. If the initial control is entirely out of view, the panel takes focus so the introduction stays visible. `Tab` and `Shift + Tab` bring the next or previous control into view. Closing returns focus to the opener.
- **ARIA Attributes**: Close button includes screen reader text
- **Interactive Elements**: Interactive elements (Input, Button, etc.) are automatically excluded during drag

Set `drag-handle` to the header so users can select text and scroll the body by touch. Only the four marked corners resize the panel.

When enhanced dialog content exceeds the available height, scroll inside the panel to reach the bottom actions. In resizable dialogs, the close button and corner handles stay anchored to the panel. Closing a nested dialog returns focus to its opener when that control is still available.

## Functional API

In addition to declarative components, Dialog also provides imperative calling and Composable methods for quickly creating custom modal containers in business logic. For structured confirmations, status icons, or input prompt dialogs, please refer to the standalone [MessageBox](./message-box.md) component.

### showDialog

Call `showDialog` to imperatively mount a generic Dialog container:

```ts
import { showDialog } from 'brutx-ui-vue'

const instance = showDialog({
    title: 'System Settings',
    description: 'Review your settings before making changes.',
    content: 'Your profile is private.',
    size: 'default',
    draggable: true,
    dragHandle: '[data-modal-header]',
    showCloseButton: true,
    onCancel: () => {
        console.log('Dialog closed')
    },
})

// Close manually
// instance.close()
```

**Common Parameters:**

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `title` | `string` | — | Dialog title |
| `description` | `string` | — | Dialog description |
| `content` | `string \| Component \| VNode \| (() => ...)` | — | Custom content slot |
| `footer` | `string \| Component \| VNode \| (() => ...)` | — | Custom footer slot |
| `size` | `'sm' \| 'default' \| 'lg' \| 'xl' \| 'full'` | `'default'` | Dialog size |
| `draggable` | `boolean` | `false` | Enable drag functionality |
| `resizable` | `boolean` | `false` | Enable resize functionality |
| `fullscreen` | `boolean` | `false` | Fullscreen display |
| `zIndex` | `number` | — | Custom overlay layer z-index |
| `beforeClose` | `() => boolean \| Promise<boolean>` | — | Return `false` to prevent a built-in dismissal |
| `onCancel` | `() => void` | — | Runs once for an approved built-in dismissal |

`showDialog()` returns a `DialogInstance<T>` with `close()`, `destroy()`, and a `promise` of type `Promise<DialogResult<T> | undefined>`. An approved built-in dismissal resolves with `{ action: 'cancel' }`. Calls on the server and pending dialogs ended by global cleanup resolve with `undefined`.

Declarative Dialog, `showDialog()`, and `showMessageBox()` share an active modal stack in the same document. By default, a new panel opens above the active modal panels. An explicit `zIndex` sets both the panel and backdrop layer. A `showDialog()` panel below an existing modal receives pointer input, focus, and Escape once it becomes the top modal.

For apps using `BrutxUIPlugin`, read the dialog DOM after the outermost `app.runWithContext()` returns. See [application context and mounting](./message.md#application-context-for-imperative-overlays).

### useDialog (Composable)

Use the `useDialog` composable within a component to gain reactive status and singleton instance management:

```vue
<script setup lang="ts">
import { Button, useDialog } from 'brutx-ui-vue'

const { show, isOpen } = useDialog()

function showDetails() {
    show({
        title: 'Current access',
        description: 'Your profile is private.',
        content: 'Only you can see your name and bio.',
    })
}
</script>

<template>
    <Button type="button" variant="primary" :aria-expanded="isOpen" aria-haspopup="dialog" @click="showDetails">
        View access
    </Button>
</template>
```

> [!TIP]
> The `isOpen` property returned by `useDialog` is a `Readonly<Ref<boolean>>` view, strictly managed by the composable internally.

### useDialogGeometry (Spatial Geometry Controller)

When you need dragging, resizing, and boundary clamping for custom dialogs or overlays, use the low-level `useDialogGeometry` pure spatial geometry controller:

```ts
import { useDialogGeometry } from 'brutx-ui-vue'

const {
    contentRef,
    position,
    size,
    contentStyle,
    isDragging,
    isResizing,
    onDragStart,
    onResizeStart,
} = useDialogGeometry({
    draggable: true,
    resizable: true,
    bounds: 'viewport',
    minWidth: 320,
    minHeight: 240,
})
```

For panels that stay mounted while closed, pass reactive options such as `useDialogGeometry(() => ({ active: open.value, draggable: true }))`. `active` defaults to `true`. Switching it to `false` ends the current drag or resize and preserves the position and size.

- **Pure Spatial Geometry Responsibility**: Exclusively manages position, size, dragging, resizing, aspect ratio, and boundary constraints, fully decoupled from business close control flows.
- **Readonly State Views**: `position` and `size` are readonly Refs; programmatically update them via `setPosition` and `setSize`.

## FAQ

**Q: The page is still scrollable after opening the dialog. What should I do?**

A: By default, the `Dialog` component has `modal` set to `true`, which locks background scrolling when open. If the background is still scrollable, check whether the `overflow` CSS property has been manually overridden, or if other global styles are interfering with the dialog overlay behavior.

**Q: How to programmatically open and close the dialog?**

A: Use controlled mode: bind the `open` prop of `Dialog` to a `ref` variable, then modify that variable to control the dialog state. You can also listen to the `update:open` event to respond to the dialog closing (e.g., pressing Escape or clicking the overlay).

**Q: The drag area of DialogEnhanced is incorrect. How do I set the drag handle?**

A: Use the `drag-handle` prop to specify the drag handle. It can be a CSS selector string (e.g., `".dialog-header"`) or a DOM element reference. Make sure the selector correctly matches an element inside the dialog; only pressing and holding that area will trigger dragging. If not set, the entire dialog content area is draggable by default.
