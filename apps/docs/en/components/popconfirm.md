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

To limit the height further, pass a CSS class that sets `max-height: min(8rem, var(--reka-popover-content-available-height))`. On a short landscape screen, this lets users scroll to the actions even when less than `8rem` is available.

### Destructive Action

<<< @/.vitepress/examples/PopconfirmDestructiveEn.vue

## API Reference

<ComponentApi name="popconfirm" />

## Accessibility

- The trigger uses `aria-controls` to point to one `alertdialog`. The title names the dialog and the `description` slot supplies its description. Tests can locate the dialog by role and title.
- Focus starts on Cancel by default. If the only action is destructive or a long message needs to be read first, focus starts on the panel. Press `Tab` to reach the first control or `Shift+Tab` to reach the last. Keep pressing to cycle through links and buttons.
- `Escape` closes the popover and returns focus to its trigger. Clicking outside also closes it. Both update `open`. Only the Cancel button emits `cancel`, and `:cancelable="false"` only hides that button.
