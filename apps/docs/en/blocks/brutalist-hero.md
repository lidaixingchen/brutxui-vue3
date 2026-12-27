---
title: Brutalist Hero
description: Neo-Brutalist hero section for landing pages with title, subtitle, CTA buttons, and a decorative code preview card.
translated: true
---

# Brutalist Hero

A Neo-Brutalist hero section for landing pages, featuring a title, subtitle, CTA buttons, and a decorative code preview card.

## Demo

<ComponentPreview>
  <BrutalistHeroDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="brutalist-hero" />

## Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { BrutalistHero } from 'brutx-ui-vue'

const selection = ref<'new' | 'templates'>()
</script>

<template>
    <BrutalistHero
        title="Build your first workspace"
        subtitle="Choose a starting point for your project."
        primary-cta-text="Start fresh"
        secondary-cta-text="View templates"
        @primary-cta="selection = 'new'"
        @secondary-cta="selection = 'templates'"
    />
    <p role="status">
        <template v-if="selection === 'new'">Next, give your workspace a name.</template>
        <template v-if="selection === 'templates'">Choose a dashboard or a project board.</template>
    </p>
</template>
```

## Props

### BrutalistHero

| Prop | Type | Default | Description |
| ---- | ---- | ------ | ---- |
| `title` | `string` | locale: `brutalistHero.title` | Title text |
| `subtitle` | `string` | — | Subtitle text |
| `primaryCtaText` | `string` | locale: `brutalistHero.primaryCtaText` | Primary CTA button text |
| `secondaryCtaText` | `string` | locale: `brutalistHero.secondaryCtaText` | Secondary CTA button text |
| `iconSize` | `IconSize` | `lg` | Primary action icon size |
| `class` | `string` | — | Custom CSS class |

## Events

| Event | Parameters | Description |
| ---- | ---- | ---- |
| `primaryCta` | — | Emitted when the primary CTA button is clicked |
| `secondaryCta` | — | Emitted when the secondary CTA button is clicked |

## Slots

| Slot | Description |
| ---- | ---- |
| `terminal` | Replaces the content of the decorative code preview card. Shows the brutxui CLI install demo by default; pass custom terminal/code content when reusing in other projects |

## Accessibility

- **Keyboard**: Supports `Tab` to navigate between buttons, `Enter` to trigger actions
- **ARIA**: Buttons use semantic `<button>` tags
- **Focus Management**: Buttons are arranged in logical order
