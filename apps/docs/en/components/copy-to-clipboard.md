---
title: CopyToClipboard
description: Copy text with a button that reports success or failure and supports custom labels and icons.
translated: true
---

# CopyToClipboard

Copy text and get immediate feedback on success or failure. By default, the button shows the result for two seconds. It disables itself when the browser lacks clipboard support.

## Demo

<ComponentPreview>
  <CopyToClipboardDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="copy-to-clipboard" />

## Usage

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <CopyToClipboard text="pnpm add brutx-ui-vue" />
</template>
```

### Custom Display Slot

The default slot exposes `copied` and `failed` so you can customize the button content for either outcome.

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <CopyToClipboard text="Custom Text">
        <template #default="{ copied, failed }">
            <span>{{ failed ? 'Copy failed' : copied ? 'Copied!' : 'Click to copy' }}</span>
        </template>
    </CopyToClipboard>
</template>
```

## Variants

| Variant | Description |
|------|------|
| `default` | Default background with standard foreground text |
| `primary` | Primary (coral) background with high-contrast foreground |
| `outline` | Transparent background, retaining only border and shadow |

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <CopyToClipboard text="default" variant="default" />
        <CopyToClipboard text="primary" variant="primary" />
        <CopyToClipboard text="outline" variant="outline" />
    </div>
</template>
```

## Sizes

| Size | Description |
|------|------|
| `sm` | Small, minimum height `min-h-9`, font `text-sm` |
| `default` | Medium, minimum height `min-h-11`, font `text-base` |
| `lg` | Large, minimum height `min-h-14`, font `text-lg` |

Labels wrap within the available width. The medium and large sizes reduce side padding in narrow containers. For a fixed height, set both `min-h-0` and the desired height and check the longest label in each language.

```vue
<script setup>
import { CopyToClipboard } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-3">
        <CopyToClipboard text="sm" size="sm" />
        <CopyToClipboard text="default" size="default" />
        <CopyToClipboard text="lg" size="lg" />
    </div>
</template>
```

## Composable

For a custom copy control, import `useClipboard()` from `brutx-ui-vue` or `brutx-ui-vue/useClipboard`. In a component, `isSupported` starts as `false` and reflects clipboard support after mounting. Outside a component it is checked immediately. The `UseClipboardReturn` type includes a readonly `state` of `idle`, `copied`, or `failed`. The readonly boolean `copied` indicates whether `state` is `copied`. Each `copy(text)` call returns a Promise reporting whether that write succeeded.

## API Reference

<ComponentApi name="copy-to-clipboard" />

::: tip Copy feedback
The default failure label comes from `copyToClipboard.copyFailed`. A new attempt clears the previous result. Changing `text` also clears the feedback, even if an earlier write finishes later. The latest result is shown for `duration` milliseconds.
:::

## Accessibility

- Press `Enter` or `Space` to copy. Set `disabled` to prevent copying while the content is unavailable.
- For icon-only slots, provide an `aria-label` that identifies what will be copied. Use `aria-describedby` for extra context.
- The button announces the result through a separate `role="status"` region, including when you use a custom slot.
