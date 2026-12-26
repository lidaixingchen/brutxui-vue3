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
<script setup>
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import { DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription } from 'brutx-ui-vue'
import { Button } from 'brutx-ui-vue'
</script>

<template>
    <Dialog>
        <DialogTrigger as-child>
            <Button variant="primary">Open Dialog</Button>
        </DialogTrigger>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Edit Profile</DialogTitle>
                <DialogDescription>
                    Make changes to your profile here. Click save when you're done.
                </DialogDescription>
            </DialogHeader>
            <DialogFooter>
                <DialogClose as-child>
                    <Button variant="outline">Cancel</Button>
                </DialogClose>
                <Button variant="primary">Save</Button>
            </DialogFooter>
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
<script setup>
import { DialogRoot as Dialog, DialogTrigger } from 'reka-ui'
import { DialogContent, DialogHeader, DialogTitle, DialogDescription } from 'brutx-ui-vue'
import { Button } from 'brutx-ui-vue'
</script>

<template>
    <Dialog>
        <DialogTrigger as-child>
            <Button variant="primary">Open Small Dialog</Button>
        </DialogTrigger>
        <DialogContent size="sm">
            <DialogHeader>
                <DialogTitle>Confirm Deletion</DialogTitle>
                <DialogDescription>This action cannot be undone. Are you sure you want to continue?</DialogDescription>
            </DialogHeader>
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
<script setup>
import { DialogRoot as Dialog, DialogTrigger } from 'reka-ui'
import { DialogEnhanced, DialogHeader, DialogTitle } from 'brutx-ui-vue'
</script>

<template>
    <Dialog>
        <DialogTrigger>Open Draggable Dialog</DialogTrigger>
        <DialogEnhanced
            draggable
            resizable
            :min-width="300"
            :min-height="200"
            drag-handle=".dialog-header"
        >
            <DialogHeader class="dialog-header">
                <DialogTitle>Draggable Dialog</DialogTitle>
            </DialogHeader>
            <p>Drag the title bar to move, drag the edges to resize</p>
        </DialogEnhanced>
    </Dialog>
</template>
```

The built-in close button, `Escape`, and clicks on the overlay all run `beforeClose` first. The dialog stays open if the hook returns or resolves to `false`. When `v-model:open` on `DialogRoot` controls the dialog, the parent accepts the close request by updating that state.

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
- **Focus Management**: When the dialog opens, focus is trapped inside; when closed, focus is restored
- **ARIA Attributes**: Close button includes screen reader text
- **Interactive Elements**: Interactive elements (Input, Button, etc.) are automatically excluded during drag

When enhanced dialog content exceeds the available height, scroll inside the panel to reach the bottom actions. In resizable dialogs, the close button and corner handles stay anchored to the panel. Closing a nested dialog returns focus to its opener when that control is still available.

## Functional API

In addition to declarative components, Dialog also provides imperative calling and Composable methods for quickly creating custom modal containers in business logic. For structured confirmations, status icons, or input prompt dialogs, please refer to the standalone [MessageBox](./message-box.md) component.

### showDialog

Call `showDialog` to imperatively mount a generic Dialog container:

```ts
import { showDialog } from 'brutx-ui-vue'

const instance = showDialog({
    title: 'System Settings',
    content: 'Custom modal body content...',
    size: 'default',
    draggable: true,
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
<script setup>
import { useDialog } from 'brutx-ui-vue'

const { show, close, isOpen } = useDialog()

function showMyDialog() {
    show({
        title: 'Notice',
        content: 'This custom dialog was opened via a Composable',
    })
}
</script>

<template>
    <div class="flex items-center gap-3">
        <button @click="showMyDialog">Open Dialog</button>
        <span v-if="isOpen" class="text-sm font-bold text-brutal-accent">Dialog is open</span>
    </div>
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
