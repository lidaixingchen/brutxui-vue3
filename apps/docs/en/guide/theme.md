---
title: Themes & Tokens
description: Understand BrutxUI's CSS variable tokens, presets, and pattern utilities
---

# Themes & Tokens

Apply a [preset](#theme-presets) to set the appearance of a page or section. To adjust a color, border, corner, or shadow, [override the token](#custom-tokens) in that same scope. For interactive switching, use [`useTheme`](#usetheme-composable). The [Theme Playground](/en/guide/theme-playground) lets you preview both color modes, check text contrast, and copy the CSS.

---

## CSS Variables (Design Tokens)

The library defines the base `--brutal-*` tokens for light and dark scopes. Check the current preset values in the Theme Playground.

| Token | Purpose |
| --- | --- |
| `--brutal-border-width` | Standard component border width |
| `--brutal-border-color` | Border color |
| `--brutal-shadow-offset-x` | Horizontal shadow offset |
| `--brutal-shadow-offset-y` | Vertical shadow offset |
| `--brutal-shadow-color` | Shadow color |
| `--brutal-radius` | Border radius for rounded elements |
| `--brutal-bg` | Surface canvas background color |
| `--brutal-fg` | Foreground (body text) color |
| `--brutal-primary` | Primary color (Coral red) |
| `--brutal-primary-foreground` | Primary foreground text (High-contrast black) |
| `--brutal-secondary` | Secondary color (Mint teal) |
| `--brutal-secondary-foreground` | Secondary foreground text (High-contrast black) |
| `--brutal-accent` | Accent color (Yellow) |
| `--brutal-accent-foreground` | Accent foreground text (High-contrast black) |
| `--brutal-item-highlight` | Current collection item |
| `--brutal-item-highlight-foreground` | Highlighted item foreground |
| `--brutal-destructive` | Destructive / error color |
| `--brutal-destructive-foreground` | Destructive foreground text (High-contrast black) |
| `--brutal-success` | Success color |
| `--brutal-success-foreground` | Success foreground text (High-contrast black) |
| `--brutal-muted` | Muted background |
| `--brutal-muted-foreground` | Muted text color |
| `--brutal-ring` | Focus ring color |
| `--brutal-info` | Informational color |
| `--brutal-info-foreground` | Info foreground text (High-contrast black) |
| `--brutal-status-success` | Success indicator color |
| `--brutal-status-success-foreground` | Success indicator text color |
| `--brutal-status-warning` | Warning indicator color |
| `--brutal-status-warning-foreground` | Warning indicator text color |
| `--brutal-status-info` | Information indicator color |
| `--brutal-status-info-foreground` | Information indicator text color |
| `--brutal-status-error` | Error indicator color |
| `--brutal-status-error-foreground` | Error indicator text color |
| `--brutal-overlay` | Modal backdrop overlay |
| `--brutal-overlay-subtle` | Subtle drag / sheet backdrop overlay |
| `--brutal-placeholder` | Input placeholder color |
| `--brutal-black` | Brand pure black |
| `--brutal-yellow` | Brand pure yellow |


---

## Collection item highlighting

Select, Command, Combobox, Cascader, TreeSelect, TreeView, Transfer, and DropdownMenu use a dedicated current-item color pair. Classic defaults to `#FFE600` with `#000000` in both modes. Pastel, Mono, and Warm use their own accent pairs. Selection marks and keyboard focus remain distinct, and highlighting preserves geometry and font weight.

To make collection highlights follow your custom accent:

```css
.theme-custom {
    --brutal-item-highlight: var(--brutal-accent);
    --brutal-item-highlight-foreground: var(--brutal-accent-foreground);
}
```

You can also configure the pair through the public theme API:

```ts
import { useTheme } from 'brutx-ui-vue'

const { setCustomVariable } = useTheme()
setCustomVariable('--brutal-item-highlight', 'var(--brutal-accent)')
setCustomVariable('--brutal-item-highlight-foreground', 'var(--brutal-accent-foreground)')
```

Themes that customize only `accent` should also configure this new pair. Complete internal `ThemeTokens` objects must provide `itemHighlight` and `itemHighlightForeground`. Keep text contrast at least 4.5:1 and verify both modes in the Theme Playground.

## Theme Presets

The stylesheet includes all four presets. Put a preset class on a container whose descendants should inherit the tokens. To apply Classic inside another preset, set `data-brutx-color-mode="light"` or `data-brutx-color-mode="dark"` on the nested container.

```html
<section class="theme-pastel">
  <!-- Render components in the Pastel theme. -->
</section>
```

### Classic (Default Baseline)

Classic uses saturated colors, hard borders and shadows. It is the page default.

### Pastel

Use `theme-pastel` for soft colors, rounded corners, and a lighter shadow.

### Mono

Use `theme-mono` for a grayscale palette with strong borders and shadows.

### Warm (Warm Brutalism)

Use `theme-warm` for cream and brown tones.

---

## Scoped Themes for Portals

`PopoverContent`, `SelectContent`, `TooltipContent`, `DropdownMenuContent`, `DropdownMenuSubContent`, `DialogContent`, `AlertDialogContent`, and `SheetContent` inherit the trigger scope's preset, resolved light or dark mode, and `--brutal-*` runtime tokens. Open content updates when its current ancestors' theme classes, mode, or inline tokens change. If Teleport moves the same trigger node to another scope, the open overlay follows its new ancestors. Nested portals inherit through their own triggers, and multiple theme scopes can coexist. Components built on Popover, including ColorPicker, inherit this behavior. Tooltip retains its inverse foreground and background token pairing.

Use the content panel's own `class` or inline `style` to override inherited tokens. To adjust overlay stacking throughout the app, override `--z-index-dialog` or `--z-index-popover` on `:root` after loading the library styles. Overlays mounted under `body` inherit these values and respond to media queries.

Declarative `MessageBox` inherits its surrounding theme scope. The imperative `showMessageBox` function and its convenience methods inherit from the focused element at the time of the call.

## Custom Tokens

Override tokens at the `:root` level for global changes:

```css
:root {
    --brutal-primary: #8B5CF6;
    --brutal-primary-foreground: #000000;
    --brutal-secondary: #06B6D4;
    --brutal-radius: 4px;
}
```

Or scope them to specific subtrees:

```css
.sidebar {
    --brutal-primary: #8B5CF6;
    --brutal-primary-foreground: #000000;
    --brutal-border-width: 2px;
}
```

`border-3`, `rounded-brutal`, and `shadow-brutal*` read border width, radius, and shadow tokens from the component's scope. Use a container override or the component's inline style for live geometry adjustments; the `border-3` and `rounded-brutal` Tailwind utilities resolve their tokens on the element that uses them.

You can also customize values in the [Theme Playground](/en/guide/theme-playground) and export ready-to-use CSS directly.

---

## Tailwind Utilities

BrutxUI registers utility classes referencing design token variables:

### Borders and Radius

| Utility | Maps to | Description |
| :--- | :--- | :--- |
| `border-3` | `border-width: var(--brutal-border-width)` | Resolves the standard neo-brutalist border width in the consuming element's scope |
| `border-brutal` | `border-color: var(--brutal-border-color)` | Primary border stroke color |
| `rounded-brutal` | `border-radius: var(--brutal-radius)` | Resolves the radius in the consuming element's scope |

### Shadows

| Utility | Description |
| :--- | :--- |
| `shadow-brutal` | Standard 1x hard drop shadow |
| `shadow-brutal-sm` | 0.5x subtle compact hard shadow |
| `shadow-brutal-lg` | 1.5x deepened hard shadow |
| `shadow-brutal-xl` | 2x extra-large hard shadow |
| `shadow-brutal-primary` | Primary color hard shadow |
| `shadow-brutal-secondary` | Secondary color hard shadow |
| `shadow-brutal-destructive` | Destructive status hard shadow |
| `shadow-brutal-stacked` | Multi-layered sandwich rainbow hard shadow |
| `shadow-brutal-inset` | Stamped recessed inset groove shadow |

### Colors and Subtle Derivations

| Utility | Target Variable / Mechanism |
| :--- | :--- |
| `bg-brutal-bg` / `text-brutal-fg` | Canvas background & body typography foreground |
| `bg-brutal-primary` / `text-brutal-primary-foreground` | Brand primary color & readable text |
| `bg-brutal-secondary` / `text-brutal-secondary-foreground` | Secondary color & readable text |
| `bg-brutal-accent` / `text-brutal-accent-foreground` | Accent highlight color & readable text |
| `bg-brutal-destructive` / `text-brutal-destructive-foreground` | Destructive error color & readable text |
| `bg-brutal-success` / `text-brutal-success-foreground` | Success color & readable text |
| `bg-brutal-info` / `text-brutal-info-foreground` | Informational color & readable text |
| `bg-brutal-muted` / `text-brutal-muted-foreground` | Secondary muted surface & text |
| `text-brutal-placeholder` | Placeholder gray text |
| `ring-brutal-ring` | Interactive focus ring color |
| `bg-brutal-*-subtle` | Subtle derived background (e.g. `bg-brutal-primary-subtle`, automatically blended with theme canvas) |

### Pattern Utilities

Add authentic industrial neo-brutalist textures to cards, banners, or page backgrounds:

| Utility | Description |
| :--- | :--- |
| `bg-pattern-dots` | Halftone dot matrix: newsprint & screenprint patterns |
| `bg-pattern-grid` | Blueprint grid: millimetric coordinate paper & CAD drafting |
| `bg-pattern-hazard` | Hazard stripes: industrial safety warning posts & heavy machinery |
| `bg-pattern-hatch` | Fine hatch stripes: cross-sectional engineering hatch & header fills |
| `bg-pattern-scanlines` | CRT scanlines: retro terminal phosphorescent scan glow |

---

## Dark Mode

BrutxUI supports dark mode via the `.dark` class. When applied to `<html>` or container elements, all CSS variables automatically switch to their dark mode counterparts.

```html
<html class="dark">
    <!-- Dark mode active -->
</html>
```

---

## useTheme Composable

BrutxUI provides the `useTheme` composable to manage themes and dark mode dynamically at runtime.

```ts
import { useTheme } from 'brutx-ui-vue'

const {
    theme,
    colorMode,
    resolvedColorMode,
    isSystemDark,
    setTheme,
    setCustomVariable,
    removeCustomVariable,
    toggleColorMode,
    applyColorMode,
    initTheme,
} = useTheme()
```

### Document and local themes

Omit `target` when one app owns the whole page. The theme applies to `<html>` and uses the `brutx-theme` and `brutx-color-mode` storage keys. Explicit selections take precedence over the initial snapshot, valid stored preferences, and configured defaults, in that order. When `defaultColorMode` is omitted, client initialization follows the system if there is no valid stored preference or initial snapshot.

Pass `target` to `provideTheme()` for a component subtree, or to `app.use(BrutxUIPlugin, { theme: { target } })` for an independent app embedded in the same document. Use the app's mount element or a container that wraps the relevant descendants. The target can be an element or a reactive template ref. The theme applies when the ref receives an element. Changing or clearing the ref, destroying the theme, or unmounting its provider releases the previous element and restores the latest theme classes, color mode, and overridden inline variables declared by the host. Each local instance uses its own in-memory preferences.

```vue
<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { ColorModeSwitcher, provideTheme } from 'brutx-ui-vue'

const target = useTemplateRef<HTMLElement>('theme-scope')
provideTheme({ target, defaultTheme: 'classic', defaultColorMode: 'light' })
</script>

<template>
    <section ref="theme-scope">
        <ColorModeSwitcher />
        <slot />
    </section>
</template>
```

For CLI source installations, import `provideTheme` from the installed composable and use the matching CLI stylesheet.

### API

| Property/Method | Type | Description |
|---|---|---|
| `theme` | `Readonly<Ref<ThemeName>>` | Active theme name (reactive) |
| `colorMode` | `Readonly<Ref<ColorMode>>` | Active color mode setting (reactive) |
| `resolvedColorMode` | `ComputedRef<'light' \| 'dark'>` | Actual resolved mode (resolves system preference) |
| `isSystemDark` | `Readonly<Ref<boolean>>` | Whether system prefers dark mode |
| `setTheme(name)` | `(name: ThemeName) => void` | Changes the preset on the theme target and saves it for document themes |
| `setCustomVariable(name, value)` | `(name: \`--${string}\`, value: string) => void` | Sets a custom CSS variable on the theme target |
| `removeCustomVariable(name)` | `(name: \`--${string}\`) => void` | Removes custom inline CSS variable |
| `toggleColorMode()` | `() => void` | Switches between resolved light and dark modes |
| `applyColorMode(mode)` | `(mode: ColorMode) => void` | Explicitly applies specified color mode |
| `initTheme()` | `() => void` | Applies the theme state and starts watching the system color mode. Restores preferences from `localStorage` for document themes when no initial snapshot or explicit selection supplies them |
| `getSnapshot()` | `() => ThemeSnapshot` | Reads the current theme, configured color mode, and resolved mode |
| `destroy()` | `() => void` | Releases the theme target and stops observing system appearance |

### Manual initialization for SSR

For SSR, create the app with `createSSRApp()` and install `BrutxUIPlugin` on both the server and the client. Pass `initialization: 'manual'` and the same `initialState` in the plugin's `theme` option. On the client, call `app.runWithContext(() => useTheme().initTheme())` after every hydration boundary using that theme instance has finished. For a local subtree, also pass its template ref as `target` and call `initTheme()` on the returned instance after hydration. To style the server-rendered first frame, render `class="theme-<name>"` and `data-brutx-color-mode` (`light` or `dark`) on the target from the same snapshot.

Before initialization, `setTheme()`, `applyColorMode()`, and `toggleColorMode()` update the theme instance only. The instance also holds pending custom CSS variable changes. Calling `initTheme()` applies the theme, color mode, and pending CSS variables to the theme target and starts watching the system color mode. Document themes also save explicit preferences.

### Example

For client-side rendering, you can restore preferences before mounting. Install the plugin, then use `app.runWithContext()` to initialize the theme instance it provides. Components get the same instance from `useTheme()`.

```ts
// main.ts
import { createApp } from 'vue'
import App from './App.vue'
import { BrutxUIPlugin, useTheme } from 'brutx-ui-vue'
import 'brutx-ui-vue/style.css'

const app = createApp(App)
app.use(BrutxUIPlugin)
app.runWithContext(() => useTheme().initTheme())
app.mount('#app')
```

Switch presets and color modes within components:

```vue
<script setup lang="ts">
import { SelectValue } from 'reka-ui'
import { useTheme, Select, SelectTrigger, SelectContent, SelectItem, Button } from 'brutx-ui-vue'

const { theme, colorMode, setTheme, toggleColorMode } = useTheme()

const themes = [
    { value: 'classic', label: 'Classic' },
    { value: 'pastel', label: 'Pastel' },
    { value: 'mono', label: 'Mono' },
    { value: 'warm', label: 'Warm' },
] as const

function handleThemeChange(value: string | undefined) {
    const selectedTheme = themes.find(({ value: name }) => name === value)
    if (selectedTheme) setTheme(selectedTheme.value)
}
</script>

<template>
    <div class="flex items-center gap-3">
        <Select :model-value="theme" @update:model-value="handleThemeChange">
            <SelectTrigger size="sm" class="w-auto min-w-[8rem]">
                <SelectValue />
            </SelectTrigger>
            <SelectContent>
                <SelectItem v-for="t in themes" :key="t.value" :value="t.value">
                    {{ t.label }}
                </SelectItem>
            </SelectContent>
        </Select>
        <Button variant="default" size="sm" v-on="{ click: toggleColorMode }">
            {{ colorMode === 'light' ? 'Light' : colorMode === 'dark' ? 'Dark' : 'System' }}
        </Button>
    </div>
</template>
```

### Dynamic Runtime Token Customization

`setCustomVariable` and `removeCustomVariable` dynamically write or clean CSS variables on the theme target’s inline style, such as `<html>` for a document-level theme, enabling live brand color pickers and border adjustments without recompiling CSS.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { useTheme, Button, Input } from 'brutx-ui-vue'

const { setCustomVariable, removeCustomVariable } = useTheme()

const primaryColor = ref('#8B5CF6')
const borderWidth = ref('3px')

function applyPrimary() {
    setCustomVariable('--brutal-primary', primaryColor.value)
}

function applyBorderWidth() {
    setCustomVariable('--brutal-border-width', borderWidth.value)
}

function reset() {
    removeCustomVariable('--brutal-primary')
    removeCustomVariable('--brutal-border-width')
}
</script>

<template>
    <div class="flex flex-col gap-3">
        <div class="flex items-center gap-2">
            <Input v-model="primaryColor" size="sm" class="w-40" placeholder="Primary (e.g. #8B5CF6)" />
            <Button variant="default" size="sm" v-on="{ click: applyPrimary }">Apply Primary</Button>
        </div>
        <div class="flex items-center gap-2">
            <Input v-model="borderWidth" size="sm" class="w-40" placeholder="Border Width (e.g. 5px)" />
            <Button variant="default" size="sm" v-on="{ click: applyBorderWidth }">Apply Border</Button>
        </div>
        <Button variant="outline" size="sm" v-on="{ click: reset }">Reset Defaults</Button>
    </div>
</template>
```

---

## ColorModeSwitcher Component

BrutxUI ships a built-in `ColorModeSwitcher` component with three display options:

```vue
<script setup>
import { ColorModeSwitcher } from 'brutx-ui-vue'
</script>

<template>
    <!-- Icon mode (default) -->
    <ColorModeSwitcher />

    <!-- Button toggle mode -->
    <ColorModeSwitcher display="button" />

    <!-- Select dropdown mode -->
    <ColorModeSwitcher display="select" />

    <!-- Hide "system" option -->
    <ColorModeSwitcher :show-system="false" />
</template>
```

### Props

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `display` | `'icon' \| 'button' \| 'select'` | `'icon'` | Display presentation mode |
| `showSystem` | `boolean` | `true` | Whether to display the "system" preference option |
