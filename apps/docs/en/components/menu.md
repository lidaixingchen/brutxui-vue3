---
title: Menu
description: A navigation menu component supporting horizontal and vertical modes, nested structures with fold animations, and vue-router pushing.
---

# Menu

Used for site headers or sidebars, supporting `mode: 'horizontal' | 'vertical'`, multi-level nested `SubMenu` fold animations, and dynamic routing pushing with `vue-router`.

In vertical mode, long menu item labels wrap naturally within the item width, while the full text remains the item's accessible name.

## Preview

<ComponentPreview>
  <MenuDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="menu" />

## Usage

### Vertical Mode

```vue
<script setup>
import { ref } from 'vue'
import { Menu, MenuItem, SubMenu } from 'brutx-ui-vue'

const active = ref('1')
</script>

<template>
    <Menu default-active="1" mode="vertical" @select="idx => active = idx">
        <MenuItem index="1">Home</MenuItem>
        <SubMenu index="sub-admin" title="Admin Panel">
            <MenuItem index="admin-users">Users</MenuItem>
            <MenuItem index="admin-settings">Settings</MenuItem>
        </SubMenu>
        <MenuItem index="3" disabled>Disabled Item</MenuItem>
    </Menu>
</template>
```

### Horizontal Mode

Set `mode="horizontal"` to align items horizontally. Under horizontal mode, nested `SubMenu` lists will display as absolutely-positioned hover dropdowns instead of collapsing inline.

Opening and closing on hover use a short delay. Moving back into the submenu cancels a pending close. Escape, item selection, an outside click, disabling, or unmounting clears pending hover actions.

```vue
<script setup>
import { ref } from 'vue'
import { Menu, MenuItem, SubMenu } from 'brutx-ui-vue'

const active = ref('home')
</script>

<template>
    <Menu default-active="home" mode="horizontal" @select="idx => active = idx">
        <MenuItem index="home">Home</MenuItem>
        <SubMenu index="products" title="Products">
            <MenuItem index="product-1">Cloud Servers</MenuItem>
            <MenuItem index="product-2">Databases</MenuItem>
        </SubMenu>
        <MenuItem index="about">About</MenuItem>
    </Menu>
</template>
```

### Routing Mode

Set `router` to `true` to auto-push routes on click. If `route` prop is not explicitly specified on a `MenuItem`, its `index` attribute will be used as the target path. The menu updates its highlight after successful navigation and keeps the current highlight while navigation is pending or fails. The `select` event fires when the user activates an item.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Menu, MenuItem } from 'brutx-ui-vue'

const active = ref('/home')
</script>

<template>
    <Menu router default-active="/home" mode="vertical" @select="value => active = value">
        <MenuItem index="/home">Home</MenuItem>
        <MenuItem index="/users" :route="{ name: 'UsersList' }">Users</MenuItem>
        <MenuItem index="/settings">Settings</MenuItem>
    </Menu>
    <p role="status">Selected {{ active }}</p>
</template>
```

## Subcomponents

| Component | Description |
|-----------|-------------|
| `Menu` | Root menu component providing context state |
| `MenuItem` | Menu item component |
| `SubMenu` | Submenu component for nested and collapsible contents |

## API Reference

<span id="menu-1"></span>
<span id="menuitem"></span>
<span id="submenu"></span>
<span id="menu-2"></span>
<span id="submenu-1"></span>

<ComponentApi name="menu" />

## Accessibility

- **Keyboard interaction** uses the arrow keys to move focus between available items and `Enter` or `Space` to activate an item or toggle a submenu. In a horizontal menubar, Left and Right move through top-level items and close the branch being left. Down enters the first submenu item and Up enters the last. In a vertical menubar and each submenu, Up and Down wrap within the current level. Right opens the next level and Left closes it and returns focus to its trigger. In horizontal menus, Escape also closes the submenu containing focus and returns focus to its trigger.
- **Hovering** over a horizontal submenu trigger can open the submenu while keyboard focus stays in place. Pressing `Escape` from outside the menu can dismiss a hover-opened submenu and keep focus where it is. If the submenu collapses when the pointer leaves and still contains focus, focus returns to its trigger.
- **ARIA Attributes**: The root component automatically sets `role="menubar"`, and each menu item sets `role="menuitem"`. The submenu trigger automatically manages `aria-haspopup="true"` and `aria-expanded` attributes.
- **Reduced Motion**: Fold animation in vertical mode respects `prefers-reduced-motion` settings and automatically downgrades (if applicable).
