---
title: Footer Section
description: Bottom information bar section with Logo, description, link groups, and copyright notice.
translated: true
---

# Footer Section

A neo-brutalist bottom information bar featuring Logo text, description, link groups, and copyright notice.

## Demo

<ComponentPreview>
  <FooterSectionDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="footer-section" />

## Usage

Use href for a link to another page. Omit it for a button that runs an action on this page.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { FooterSection, type FooterLinkGroup } from 'brutx-ui-vue'

const linkGroups: FooterLinkGroup[] = [
    {
        title: 'Product',
        links: [{ label: 'Features' }, { label: 'Pricing' }],
    },
    {
        title: 'Support',
        links: [{ label: 'Help center' }, { label: 'Contact us' }],
    },
]
const selected = ref('')

function selectLink({ groupIndex, linkIndex }: { groupIndex: number, linkIndex: number }) {
    selected.value = linkGroups[groupIndex].links[linkIndex].label
}
</script>

<template>
    <FooterSection :link-groups="linkGroups" @link-click="selectLink" />
    <p role="status">{{ selected }}</p>
</template>
```

## Data Types

```ts
interface FooterLinkGroup {
    title: string
    links: [FooterLink, ...FooterLink[]]
}

interface FooterLink {
    label: string
    href?: string
}
```

## Props

| Prop | Type | Default | Description |
|------|------|--------|------|
| `logoText` | `string` | `BrutxUI` | Logo text |
| `description` | `string` | locale: `footerSection.defaultDescription` | Description text |
| `linkGroups` | `FooterLinkGroup[]` | `[]` | Link group data |
| `copyright` | `string` | locale: `footerSection.defaultCopyright` | Copyright notice text |
| `class` | `string` | — | Custom class name |

## Events

| Event         | Payload                                        | Description               |
| ------------ | ------------------------------------------- | ------------------ |
| `link-click` | `{ groupIndex: number; linkIndex: number; event: MouseEvent }` | Triggered when a link is clicked; call `event.preventDefault()` in the callback to intercept native navigation |

## Slots

| Slot      | Scope | Description                 |
| --------- | ------ | -------------------- |
| `header`  | —      | Replace the Logo and description area |
| `default` | —      | Replace the link groups area       |
| `footer`  | —      | Replace the copyright notice area     |

## Accessibility

- Rooted in a semantic `<footer>` element, exposing it as a page-footer landmark to assistive technologies
- Each link group is introduced by an `<h3>` heading so screen-reader users can navigate by group
- Groups render their links inside `<ul>` / `<li>` lists, correctly expressing the sibling relationship between items
- External links render as native `<a>` elements while internal actions render as `<Button>`, each preserving its expected keyboard and focus behavior
