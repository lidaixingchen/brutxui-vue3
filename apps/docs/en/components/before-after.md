---
title: BeforeAfter Comparison Slider
description: A drag comparison slider component for displaying differences between two images within the same frame, with clear drag slider control.
translated: true
---

# BeforeAfter Comparison Slider

Neobrutalist-style image sliding comparison component. Used to visually compare the difference between the same image before (Before) and after (After) modification. Built on native `<input type="range">` combined with CSS `clip-path` masking, zero dependencies, touch-friendly.

## Demo

<ComponentPreview>
  <BeforeAfterDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="before-after" />

## Usage

```vue
<script setup>
import { BeforeAfter } from 'brutx-ui-vue'

const original = '/images/before.jpg'
const modified = '/images/after.jpg'
</script>

<template>
    <BeforeAfter
        :before="original"
        :after="modified"
        :default-value="50"
    />
</template>
```

### Vertical Orientation

Set `orientation="vertical"` and drag down to reveal more of the after image from the top. Horizontal comparisons reveal it from the left. Both work the same in left-to-right and right-to-left layouts.

```vue
<BeforeAfter
    :before="original"
    :after="modified"
    orientation="vertical"
    :default-value="50"
/>
```

In vertical mode, `↓` moves the divider down and `↑` moves it up. `Home` goes to the top (0%) and `End` to the bottom (100%). `PageUp` adds 10 percentage points and `PageDown` subtracts 10.

## Variants

| Variant | Description |
|------|------|
| `horizontal` | Drag the divider horizontally. The left end is 0 and the right end is 100, including on RTL pages |
| `vertical` | Drag down to reveal the after image from the top |

## API Reference

<ComponentApi name="before-after" />

## Accessibility

- **Keyboard control**: Supports keyboard arrow keys to control divider position; keyboard interaction is disabled in `disabled` state
- **Focus indicator**: The transparent range input has no visible focus by itself; keyboard focus state is surfaced on the container ring via the `has-[:focus-visible]` variant (`ring-brutal-ring`), so the current position is perceivable when tabbing
- **Motion reduction**: The component respects the `prefers-reduced-motion` system setting. When the user enables "reduce motion" (via `useReducedMotion` listening for `prefers-reduced-motion: reduce`):
  - **Slider transition removal**: The divider, drag handle, and `clip-path` clipping layer no longer apply transition styles. Position changes take effect immediately during dragging without easing animations
  - **Interaction preserved**: Dragging, keyboard arrow keys, `disabled` and other behaviors are completely unaffected; only visual transitions are removed
  - **Real-time response**: Preference changes take effect immediately without remounting the component
  - This mechanism is implemented through a reactive `motionTransition` computed property: in motion reduction mode it returns an empty string, causing related elements to skip transition styles

## FAQ

**Q: What is the technical approach of this component?**

A: This component is built on the native browser `<input type="range">` combined with CSS `clip-path` masking, with the following advantages:
1. **Touch-friendly**: Perfectly adapts to swipe gestures on mobile phones, tablets, and other mobile devices
2. **Zero dependencies**: No need to load any additional external gesture interaction JS libraries, package size is nearly zero
3. **Perfect layout**: The underlying `clip-path: inset(...)` clipping method does not break the image aspect ratio, ensuring alignment across platforms
4. **Adaptive ratio**: The container automatically calculates `aspect-ratio` based on the actual image dimensions, no need to manually specify the ratio. Before images load, default ratios are used as placeholders (horizontal 16:9, vertical 9:16)
