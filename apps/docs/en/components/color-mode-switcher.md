---
title: ColorModeSwitcher
description: A color mode switcher component supporting icon, button, and select display modes, with switching between light, dark, and system modes.
translated: true
---

# ColorModeSwitcher

A Neo-Brutalism style color mode switcher component, built on the `useTheme()` composable, offering three display modes.

## Demo

<ComponentPreview>
    <ColorModeSwitcherDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="color-mode-switcher" />

## Usage

### Icon Mode (default)

Click the icon to cycle through light / dark / system modes. This example imports the npm component. For a CLI source installation, import the component from your project.

```vue
<script setup>
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher />
</template>
```

### Button Mode

A combined button displaying an icon and text label. Click to cycle through modes.

```vue
<script setup lang="ts">
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher display="button" />
</template>
```

### Select Mode

A dropdown selector based on the `Select` component, allowing direct selection of the target mode.

```vue
<script setup lang="ts">
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher display="select" />
</template>
```

### Hiding the System Option

Control whether the "system" option is displayed via the `showSystem` prop. When set to `false`, cycling only occurs between light and dark modes.

```vue
<script setup lang="ts">
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <ColorModeSwitcher :show-system="false" />
</template>
```

When system mode is active and `showSystem` is false, the control displays the resolved light or dark mode. The next click switches to the opposite mode.

## Variants

| Variant | Description |
|---------|-------------|
| `icon` | Icon mode, displays only the icon corresponding to the current mode |
| `button` | Button mode, displays a combined button with icon and text label |
| `select` | Select mode, a dropdown selector based on the Select component |

## Composables

`ColorModeSwitcher` uses `useTheme()` to read and change the color mode.

- **npm package**. Use `app.use(BrutxUIPlugin, { theme: { defaultColorMode: 'dark' } })` or call the package’s `provideTheme()` in an ancestor component’s setup.
- **CLI source installation**. Call `provideTheme()` from the installed `useTheme.ts` in an ancestor component’s setup. The installed source and the npm package each provide their own theme instance. Components read settings from the same installation source.

```vue
<!-- App.vue with the default CLI aliases -->
<script setup lang="ts">
import { ColorModeSwitcher } from '@/components/ui/color-mode-switcher'
import { provideTheme } from '@/components/brutx/shared/hooks/useTheme'

provideTheme({ defaultColorMode: 'dark' })
</script>

<template>
    <ColorModeSwitcher />
</template>
```

`brutx-vue init` places shared modules under `@/components/brutx/shared` by default. For a custom location, import `hooks/useTheme.ts` from the `sharedBase` directory in `components.json`.

Without a provided theme, components share a fallback within their app, and browser calls outside a Vue component context share a browser-scoped fallback. For test isolation or hot reload, the npm package’s `destroyBrutxUI()` clears that package’s fallback state, shared audio runtime, and imperative overlays. For a CLI-installed theme fallback, use `destroyFallback()` from the installed `useTheme.ts`. Themes created by the plugin or `provideTheme()` are destroyed when the app or provider unmounts.

The color mode is persisted to `localStorage` (key: `brutx-color-mode`). When `system` is selected, it follows the system preference and listens for changes to the `prefers-color-scheme` media query.

## API Reference

<ComponentApi name="color-mode-switcher" />

## Accessibility

- **Keyboard interaction**: Supports `Enter` / `Space` to trigger switching
- **ARIA attributes**: The icon button includes a text description of the current mode
