---
title: Avatar
description: Avatar component supporting images, fallback text, and brutalist borders in various shapes and sizes.
translated: true
---

# Avatar

Neo-brutalist avatar component for displaying user profile images with fallback support. Includes `Avatar`, `AvatarImage`, and `AvatarFallback` sub-components, supporting multiple variants, sizes, shapes, and status indicators.

## Demo

<ComponentPreview>
  <AvatarDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="avatar" />

## Usage

```vue
<script setup>
import { Avatar, AvatarImage, AvatarFallback } from 'brutx-ui-vue'
</script>

<template>
    <Avatar size="default" shape="square">
        <AvatarImage src="/avatar.jpg" alt="User avatar" />
        <AvatarFallback>JD</AvatarFallback>
    </Avatar>
</template>
```

### Fallback Behavior

When the image fails to load, `AvatarFallback` is automatically displayed:

```vue
<script setup>
import { Avatar, AvatarImage, AvatarFallback } from 'brutx-ui-vue'
</script>

<template>
    <Avatar>
        <AvatarImage src="/broken-url.jpg" alt="User" />
        <AvatarFallback>JD</AvatarFallback>
    </Avatar>
</template>
```

### Status Indicator

The status marker at the bottom end of the avatar uses a theme color and a distinct glyph. A check marks online, a dash marks offline, and a cross marks busy. Set `status="none"` (default) to hide the marker.

| Status | Color | Description |
| --- | --- | --- |
| `online` | `bg-brutal-success` | Online (green) |
| `offline` | `bg-brutal-muted` | Offline (gray) |
| `busy` | `bg-brutal-destructive` | Busy (red) |
| `none` | — | Not rendered (default) |

```vue
<script setup>
import { Avatar, AvatarFallback } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Avatar size="lg" status="online">
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
        <Avatar size="lg" status="offline">
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
        <Avatar size="lg" status="busy">
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
    </div>
</template>
```

## Variants

Controls the background color of the avatar root container and `AvatarFallback`, passed down to sub-components via provide/inject.

| Variant | Root Container Background | Fallback Background |
| --- | --- | --- |
| `default` | `bg-brutal-muted/20` | `bg-brutal-muted` |
| `primary` | `bg-brutal-primary/20` | `bg-brutal-primary` |
| `secondary` | `bg-brutal-secondary/20` | `bg-brutal-secondary` |
| `accent` | `bg-brutal-accent/20` | `bg-brutal-accent` |

```vue
<script setup>
import { Avatar, AvatarFallback } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Avatar size="lg" variant="default">
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
        <Avatar size="lg" variant="primary">
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
        <Avatar size="lg" variant="secondary">
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
        <Avatar size="lg" variant="accent">
            <AvatarFallback>JD</AvatarFallback>
        </Avatar>
    </div>
</template>
```

## Sizes

| Size | Dimensions |
| --- | --- |
| `sm` | `h-8 w-8` (32px) |
| `default` | `h-10 w-10` (40px) |
| `lg` | `h-14 w-14` (56px) |
| `xl` | `h-20 w-20` (80px) |

### Shapes

| Shape | Description |
| --- | --- |
| `square` | No border radius (default) |
| `rounded` | Uses the `--brutal-radius` token |

```vue
<script setup>
import { Avatar, AvatarFallback } from 'brutx-ui-vue'
</script>

<template>
    <Avatar size="lg" shape="rounded" class="[--brutal-radius:--spacing(2)]">
        <AvatarFallback>JD</AvatarFallback>
    </Avatar>
</template>
```

## Sub-components

| Component | Description |
| --- | --- |
| `Avatar` | Root container providing size, shape, variant, and status context |
| `AvatarImage` | Avatar image that automatically hides on load failure |
| `AvatarFallback` | Fallback content that automatically shows when the image is not visible |

## API Reference

<span id="avatar-1"></span>
<span id="avatarimage"></span>
<span id="avatarfallback"></span>
<span id="avatar-slots"></span>
<span id="avatarfallback-slots"></span>

<ComponentApi name="avatar" />

## Accessibility

- **ARIA Attributes**: The status dot uses `role="status"` (a live region) with an inner `sr-only` text carrying the status label; label changes on status or language switches are announced by screen readers
- **Internationalization**: Status labels provide localized text via i18n:
  - `online` -> "Online"
  - `offline` -> "Offline"
  - `busy` -> "Busy"
