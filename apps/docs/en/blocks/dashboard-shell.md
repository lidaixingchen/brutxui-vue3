---
title: Dashboard Shell
description: Neo-Brutalist dashboard layout with a collapsible sidebar, top bar, and main content area.
translated: true
---

# Dashboard Shell

A Neo-Brutalist dashboard layout featuring a collapsible sidebar, top bar, and main content area. Provides a left sidebar, top navigation, and a responsive content area.

## Demo

<ComponentPreview>
  <DashboardShellDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="dashboard-shell" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, DashboardShell } from 'brutx-ui-vue'

const pages = ['Overview', 'Analytics', 'Settings']
const current = ref(pages[0])
const signedIn = ref(true)
</script>

<template>
    <DashboardShell v-if="signedIn" user-email="user@example.com" @sign-out="signedIn = false">
        <template #sidebar="{ close }">
            <Button
                v-for="page in pages"
                :key="page"
                type="button"
                :variant="current === page ? 'primary' : 'ghost'"
                :aria-current="current === page ? 'page' : undefined"
                @click="current = page; close()"
            >
                {{ page }}
            </Button>
        </template>
        <template #header>{{ current }}</template>
        <p role="status">Viewing {{ current }}</p>
    </DashboardShell>
    <Button v-else type="button" @click="signedIn = true">Sign in again</Button>
</template>
```

## Props

### DashboardShell

| Prop | Type | Default | Description |
| ---- | ---- | ------ | ---- |
| `userEmail` | `string` | — | User email |
| `iconSize` | `IconSize` | `md` | Navigation icon size |
| `class` | `string` | — | Custom CSS class |

## Events

| Event | Parameters | Description |
| ---- | ---- | ---- |
| `signOut` | — | Emitted when the sign out button is clicked |

## Slots

| Slot | Scope | Description |
| ---- | ---- | ---- |
| `sidebar` | `{ close: () => void }` | Navigation content. Call close() after selecting a destination to dismiss the mobile drawer. |
| `header` | — | Content in the top bar |
| `default` | — | Main content area |

## Accessibility

- **Keyboard**: Supports `Tab` to navigate between navigation items, `Escape` to close the mobile menu
- **ARIA**: Hamburger menu button uses `aria-expanded` to indicate menu state
- **Focus Management**: When the mobile menu is open, focus is locked within the sidebar
