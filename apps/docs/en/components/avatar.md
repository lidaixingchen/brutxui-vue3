---
title: Avatar
description: Avatar component supporting images, fallback text, and brutalist borders in various shapes and sizes.
translated: true
---

# Avatar

A bold outline separates the avatar from the page. Show initials or an icon while the image is unavailable, and optionally add a presence marker or lanyard.

## Demo

<ComponentPreview>
  <AvatarDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="avatar" />

## Usage

```vue
<script setup lang="ts">
import { Avatar, AvatarImage, AvatarFallback } from 'brutx-ui-vue/avatar'

const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="white"/><circle cx="12" cy="8" r="5"/><path d="M2 24a10 10 0 0 1 20 0"/></svg>'
const portrait = 'data:image/svg+xml,' + encodeURIComponent(mark)
</script>

<template>
    <Avatar size="lg" variant="accent">
        <AvatarImage :src="portrait" alt="Lin Qing" />
        <AvatarFallback>LQ</AvatarFallback>
    </Avatar>
</template>
```

### Fallback Behavior

`AvatarFallback` appears while the image loads, when its URL is empty, on error or after removal. Set `delay-ms` to delay the first appearance. Omit it or pass zero for immediate display. Prefer one or two initials. Longer text ends in an ellipsis.

```vue
<script setup lang="ts">
import { Avatar, AvatarImage, AvatarFallback } from 'brutx-ui-vue/avatar'

const portrait = ''
</script>

<template>
    <Avatar variant="secondary">
        <AvatarImage :src="portrait" alt="Lin Qing" />
        <AvatarFallback :delay-ms="0">LQ</AvatarFallback>
    </Avatar>
</template>
```

### Status Indicator

The status marker sits at the bottom inline end and moves to the lower left in RTL layouts.

| Status | Symbol | Meaning |
| --- | --- | --- |
| `online` | ✓ | Online |
| `offline` | − | Offline |
| `busy` | × | Busy |
| `none` | — | Hidden by default |

```vue
<script setup lang="ts">
import { Avatar, AvatarFallback } from 'brutx-ui-vue/avatar'

const people = [
    { name: 'LQ', status: 'online' },
    { name: 'JH', status: 'offline' },
    { name: 'LY', status: 'busy' },
] as const
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Avatar v-for="person in people" :key="person.name" :status="person.status" lanyard>
            <AvatarFallback>{{ person.name }}</AvatarFallback>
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
<script setup lang="ts">
import { Avatar, AvatarFallback } from 'brutx-ui-vue/avatar'

const variants = ['default', 'primary', 'secondary', 'accent'] as const
</script>

<template>
    <div class="flex flex-wrap items-center gap-4">
        <Avatar v-for="variant in variants" :key="variant" :variant="variant" size="lg">
            <AvatarFallback>LQ</AvatarFallback>
        </Avatar>
    </div>
</template>
```

## Sizes

Size controls the side length of the avatar face. The lanyard uses space above it, and the status marker needs space below and at the inline end. Let the full frame take part in the layout.

| Size | Side length |
| --- | --- |
| `sm` | 2 rem |
| `default` | 2.5 rem |
| `lg` | 3.5 rem |
| `xl` | 5 rem |

### Shapes

| Shape | Description |
| --- | --- |
| `square` | No border radius (default) |
| `rounded` | Uses the `--brutal-radius` token |

```vue
<script setup lang="ts">
import { Avatar, AvatarFallback } from 'brutx-ui-vue/avatar'
</script>

<template>
    <Avatar size="lg" shape="rounded" class="[--brutal-radius:--spacing(2)]">
        <AvatarFallback>LQ</AvatarFallback>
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

- Use `alt` to identify a person when only the image conveys their identity. If the name is next to the avatar, use `alt=""` and hide duplicate initials with `aria-hidden="true"`.
- Each presence marker combines a shape with color. Localized text inside `role="status"` updates when the status changes.
