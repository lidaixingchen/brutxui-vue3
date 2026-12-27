---
title: Kbd
description: Mark keys and shortcut combinations with bold, outlined keycaps.
translated: true
---

# Kbd

Use `Kbd` to show which keys to press, such as Ctrl + S to save a file. It renders a native `<kbd>` element. Your app handles the shortcut.

## Demo

<ComponentPreview>
  <KbdDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="kbd" />

## Usage

```vue
<script setup lang="ts">
import { Kbd } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-center gap-2">
        <span>Save file</span>
        <Kbd>
            <span aria-hidden="true">⌘</span>
            <span class="sr-only">Command</span>
        </Kbd>
        <span>+</span>
        <Kbd variant="primary">S</Kbd>
    </div>
</template>
```

## Variants

| Variant | Description |
|------|------|
| `default` | Neutral background with standard foreground text |
| `primary` | Primary (coral) background with high-contrast foreground |
| `secondary` | Secondary (mint) background |
| `accent` | Accent (yellow) background |
| `backlit` | Black background with accent-colored text for a backlit keycap |

```vue
<script setup lang="ts">
import { Kbd } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-center gap-3">
        <Kbd size="sm">Esc</Kbd>
        <Kbd variant="primary">Enter</Kbd>
        <Kbd variant="secondary">Tab</Kbd>
        <Kbd variant="accent" size="lg">Space</Kbd>
        <Kbd variant="backlit">Fn</Kbd>
    </div>
</template>
```

## Sizes

| Size | Description |
|------|------|
| `sm` | Small size, suitable for inline compact scenarios |
| `md` | Default size |
| `lg` | Large size, suitable for standalone display |

## API Reference

<ComponentApi name="kbd" />

## Accessibility

- Describe the action in words. For symbols such as `⌘`, include the key name, such as `Command`, for screen readers.
- Use one keycap per key and let the shortcut group wrap. Long key names wrap inside the keycap.
- For a clickable or focusable action, use a `Button` with the action name and put the shortcut beside it.
