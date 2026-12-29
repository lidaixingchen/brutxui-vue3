---
title: Dropdown Menu
description: Dropdown menu component supporting nested submenus, checkbox menu items, and radio menu items.
translated: true
---

# Dropdown Menu

A neo-brutalist style dropdown menu built on reka-ui's DropdownMenu primitive, supporting menu items, checkboxes, radio groups, submenus, and keyboard shortcuts.

## Item interaction

Regular items execute actions; checkbox and radio items retain their indicators. Use `data-tone="danger"` for destructive actions. Disabled items follow the primitive navigation and activation rules. Classic uses lemon yellow with black text; other presets retain their own highlight pairs. See [theme customization](/en/guide/theme#collection-item-highlighting).

## Demo

<ComponentPreview>
  <DropdownMenuDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="dropdown-menu" />

## Usage

### Basic Usage

```vue
<script setup>
import { DropdownMenuRoot as DropdownMenu, DropdownMenuTrigger } from 'reka-ui'
import {
    Button,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuLabel,
    DropdownMenuShortcut,
} from 'brutx-ui-vue'
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">Open Menu</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuLabel>My Account</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
                Profile
                <DropdownMenuShortcut>⇧⌘P</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem>
                Settings
                <DropdownMenuShortcut>⌘S</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem>Log out</DropdownMenuItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

### Checkbox Items

Use BrutxUI's `DropdownMenuCheckboxItem` with `v-model` to bind a `boolean` or `'indeterminate'` state.

```vue
<script setup>
import { ref } from 'vue'
import {
    DropdownMenuRoot as DropdownMenu,
    DropdownMenuTrigger,
} from 'reka-ui'
import { Button, DropdownMenuCheckboxItem, DropdownMenuContent } from 'brutx-ui-vue'

const showStatusBar = ref(true)
const showActivityBar = ref(false)
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">View</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuCheckboxItem v-model="showStatusBar">
                Status Bar
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem v-model="showActivityBar">
                Activity Bar
            </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

### Radio Items

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DropdownMenuRoot as DropdownMenu, DropdownMenuTrigger, DropdownMenuRadioGroup } from 'reka-ui'
import {
    type ComponentProps,
    Button,
    DropdownMenuContent,
    DropdownMenuRadioItem,
} from 'brutx-ui-vue'

const position = ref<ComponentProps<typeof DropdownMenuRadioGroup>['modelValue']>('bottom')
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">Position</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuRadioGroup v-model="position">
                <DropdownMenuRadioItem value="top">Top</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="bottom">Bottom</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="left">Left</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="right">Right</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

### Submenus

```vue
<script setup>
import { DropdownMenuRoot as DropdownMenu, DropdownMenuTrigger, DropdownMenuSub } from 'reka-ui'
import {
    Button,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSubTrigger,
    DropdownMenuSubContent,
} from 'brutx-ui-vue'
</script>

<template>
    <DropdownMenu>
        <DropdownMenuTrigger as-child>
            <Button variant="outline">Open Menu</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
            <DropdownMenuItem>New Tab</DropdownMenuItem>
            <DropdownMenuSub>
                <DropdownMenuSubTrigger>More Tools</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                    <DropdownMenuItem>Save Page</DropdownMenuItem>
                    <DropdownMenuItem>Developer Tools</DropdownMenuItem>
                </DropdownMenuSubContent>
            </DropdownMenuSub>
        </DropdownMenuContent>
    </DropdownMenu>
</template>
```

## Scoped Themes

The main menu inherits the root trigger's theme preset, dark mode, and `--brutal-*` tokens. Submenus inherit through their own triggers, so local token overrides on a parent menu panel also reach its submenus. Ancestor theme class and inline token changes update open panels.

Submenus mounted separately with Reka UI's `DropdownMenuPortal` also inherit their trigger's theme.

Each content panel's own `class` and inline tokens can override inherited values. Theme inheritance preserves Portal positioning, arrow-key navigation, and focus restoration after Escape. See [theme tokens](/en/guide/theme#scoped-themes-for-portals).

## Sub-components

| Component | Description |
| --- | --- |
| `DropdownMenu` | Root component, imported as `DropdownMenuRoot` from `reka-ui` |
| `DropdownMenuTrigger` | Button to open the menu, imported from `reka-ui` |
| `DropdownMenuContent` | Dropdown content panel |
| `DropdownMenuItem` | Standard menu item |
| `DropdownMenuCheckboxItem` | Checkbox menu item |
| `DropdownMenuRadioItem` | Radio menu item |
| `DropdownMenuRadioGroup` | Radio item group, imported from `reka-ui` |
| `DropdownMenuLabel` | Section label |
| `DropdownMenuSeparator` | Visual separator |
| `DropdownMenuShortcut` | Keyboard shortcut hint |
| `DropdownMenuSub` | Submenu container, imported from `reka-ui` |
| `DropdownMenuSubTrigger` | Submenu trigger |
| `DropdownMenuSubContent` | Submenu content |
| `DropdownMenuGroup` | Menu item group, imported from `reka-ui` |

## API Reference

<span id="dropdownmenucontent"></span>
<span id="dropdownmenuitem"></span>
<span id="dropdownmenucheckboxitem"></span>
<span id="dropdownmenuradioitem"></span>
<span id="dropdownmenulabel"></span>
<span id="dropdownmenuseparator"></span>
<span id="dropdownmenushortcut"></span>
<span id="dropdownmenusubtrigger"></span>
<span id="dropdownmenusubcontent"></span>
<span id="dropdownmenucheckboxitem-1"></span>

<ComponentApi name="dropdown-menu" />

## Accessibility

- **Keyboard**: Supports `Space` / `Enter` to open the menu, `Escape` to close the menu, arrow keys to navigate menu items
- **ARIA Attributes**: Automatically manages `aria-expanded`, `aria-haspopup`, `role="menu"` and other accessibility attributes
- **Focus Management**: Focus is trapped within the menu when open; focus returns to the trigger when closed
- **Submenu Navigation**: Supports expanding and navigating submenus via arrow keys
