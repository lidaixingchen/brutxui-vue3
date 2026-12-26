---
title: Header Section
description: Top navigation bar section with Logo, nav links, CTA button, and mobile drawer menu.
translated: true
---

# Header Section

A neo-brutalist top navigation bar featuring Logo text, navigation links, a CTA button, and a responsive mobile Sheet drawer menu.

## Demo

<ComponentPreview>
  <HeaderSectionDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="header-section" />

## Usage

Use href for a link to another page. Omit it for a button that runs an action on this page.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { HeaderSection, type NavItem } from 'brutx-ui-vue'

const navItems: NavItem[] = [
    { label: 'Features' },
    { label: 'Pricing' },
    { label: 'Docs' },
]
const selected = ref(navItems[0].label)
</script>

<template>
    <HeaderSection
        :nav-items="navItems"
        cta-text="Sign up"
        @nav-click="selected = navItems[$event].label"
        @cta-click="selected = 'Sign up'"
    />
    <p role="status">Viewing {{ selected }}</p>
</template>
```

## Data Types

### NavItem

```ts
interface NavItem {
    label: string
    href?: string
}
```

## Props

| Prop | Type | Default | Description |
|------|------|--------|------|
| `logoText` | `string` | `BrutxUI` | Logo display text |
| `navItems` | `NavItem[]` | `[]` | Array of navigation link items |
| `ctaText` | `string` | locale: `headerSection.defaultCtaText` | CTA button text |
| `iconSize` | `IconSize` | `lg` | Navigation icon size |
| `class` | `string` | — | Custom CSS class name |

## Events

| Event         | Payload               | Description                                 |
| ------------ | ------------------ | ------------------------------------ |
| `cta-click`  | `[]`               | Triggered when the CTA button is clicked                  |
| `nav-click`  | `[index: number]`  | Triggered when a navigation link is clicked, payload is the link index   |

## Slots

| Slot      | Scope | Description               |
| --------- | ------ | ------------------ |
| `header`  | —      | Replace the Logo area     |
| `default` | —      | Replace the navigation links area   |
| `footer`  | —      | Replace the CTA button area  |

## Accessibility

- Rooted in a semantic `<header>` element that serves as the page's top landmark
- Desktop navigation is wrapped in `<nav>`; the mobile menu button includes an `sr-only` label for screen-reader pronunciation
- If the container switches to the desktop layout while the drawer is open, it closes and focus moves to the corresponding desktop item or an available action.
- The mobile menu is built on reka-ui's `DialogRoot` + `SheetContent`, providing automatic focus trapping, `Escape` dismissal, and `aria-modal` state
- The sheet renders `SheetTitle` / `SheetDescription`, giving the dialog an accessible name and description
