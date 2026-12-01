---
title: Popconfirm
description: A lightweight confirmation popover for confirming actions.
---

# Popconfirm

A lightweight confirmation popover that appears when clicking a trigger element. It's more lightweight than a Dialog for simple confirm/cancel actions.

## Preview

<ComponentPreview>
  <PopconfirmDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="popconfirm" />

## Usage

<<< @/.vitepress/examples/PopconfirmBasicEn.vue

### Custom Button Text

<<< @/.vitepress/examples/PopconfirmCustomEn.vue

### Destructive Action

<<< @/.vitepress/examples/PopconfirmDestructiveEn.vue

## API Reference

<ComponentApi name="popconfirm" />

## Accessibility

- Built on top of `Popover` which follows WAI-ARIA dialog pattern
- **Keyboard**: `Escape` to close, `Tab` to navigate between buttons
- **Focus Management**: Focus is trapped within the popover when open
- **ARIA Attributes**: Buttons have appropriate labels
