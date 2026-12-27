---
title: Timeline
description: Timeline component for displaying a series of time events, milestones, or activity logs vertically or horizontally.
translated: true
---

# Timeline

A timeline shows events in sequence. Put the time and description in `TimelineContent`, mark each event with `TimelineDot`, and join adjacent events with `TimelineConnector`.

## Demo

<ComponentPreview>
  <TimelineDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="timeline" />

## Usage

```vue
<script setup lang="ts">
import {
    Timeline, TimelineItem, TimelineSeparator,
    TimelineDot, TimelineConnector, TimelineContent,
} from 'brutx-ui-vue'
</script>

<template>
    <Timeline aria-label="Poster printing">
        <TimelineItem>
            <TimelineSeparator>
                <TimelineDot shape="square">1</TimelineDot>
                <TimelineConnector />
            </TimelineSeparator>
            <TimelineContent>
                <time datetime="09:50">09:50</time>
                <p>Proof approved</p>
            </TimelineContent>
        </TimelineItem>
        <TimelineItem aria-current="step">
            <TimelineSeparator>
                <TimelineDot variant="success" led>2</TimelineDot>
            </TimelineSeparator>
            <TimelineContent>
                <time datetime="10:00">10:00</time>
                <p>Printing in progress</p>
            </TimelineContent>
        </TimelineItem>
    </Timeline>
</template>
```

### Horizontal Timeline

Set `orientation` to `horizontal`. When the events overflow, swipe sideways or Tab to the list and use the left and right arrow keys.

```vue
<script setup lang="ts">
import {
    Timeline, TimelineItem, TimelineSeparator,
    TimelineDot, TimelineConnector, TimelineContent,
} from 'brutx-ui-vue'

const events = [
    { at: '09:00', title: 'Artwork received', variant: 'default' },
    { at: '09:15', title: 'Inks mixed', variant: 'secondary' },
    { at: '09:30', title: 'First proof misaligned', variant: 'danger' },
    { at: '09:40', title: 'Screens realigned', variant: 'primary' },
    { at: '09:50', title: 'Proof approved', variant: 'success' },
] as const
</script>

<template>
    <Timeline orientation="horizontal" aria-label="Print schedule">
        <TimelineItem v-for="(event, index) in events" :key="event.at">
            <TimelineSeparator>
                <TimelineDot :variant="event.variant" shape="diamond">{{ index + 1 }}</TimelineDot>
                <TimelineConnector v-if="event !== events.at(-1)" />
            </TimelineSeparator>
            <TimelineContent class="text-center">
                <time :datetime="event.at">{{ event.at }}</time>
                <p>{{ event.title }}</p>
            </TimelineContent>
        </TimelineItem>
    </Timeline>
</template>
```

### Alternate Layout

On a vertical timeline, `alternate` places entries on opposite sides of the line in wide panels and stacks them in narrow panels. The container sets the layout. Reading order stays the same.

```vue
<script setup lang="ts">
import {
    Timeline, TimelineItem, TimelineSeparator,
    TimelineDot, TimelineConnector, TimelineContent,
} from 'brutx-ui-vue'

const events = [
    { at: '09:00', title: 'Artwork received', variant: 'default' },
    { at: '09:15', title: 'Inks mixed', variant: 'secondary' },
    { at: '09:30', title: 'First proof misaligned', variant: 'danger' },
    { at: '09:40', title: 'Screens realigned', variant: 'primary' },
    { at: '09:50', title: 'Proof approved', variant: 'success' },
] as const
</script>

<template>
    <Timeline alternate aria-label="Print schedule">
        <TimelineItem v-for="(event, index) in events" :key="event.at">
            <TimelineSeparator>
                <TimelineDot :variant="event.variant" shape="circle">{{ index + 1 }}</TimelineDot>
                <TimelineConnector v-if="event !== events.at(-1)" />
            </TimelineSeparator>
            <TimelineContent>
                <time :datetime="event.at">{{ event.at }}</time>
                <p>{{ event.title }}</p>
            </TimelineContent>
        </TimelineItem>
    </Timeline>
</template>
```

::: tip Note

Direct items count from zero. Setting `:index="5"` on an item gives the next item index 6. A horizontal timeline always uses one row.

:::

## Variants

Use `shape` for the outline and `variant` for the color. Add `led` to highlight the current marker. It stays still when reduced motion is enabled.

### Shape (`shape`)

| Shape | Description |
|------|------|
| `circle` | Classic circular badge |
| `square` | Bold, angular card shape |
| `diamond` | Diamond rotated 45 degrees (text slot content is automatically counter-rotated internally to prevent tilted typography) |

### Color (`variant`)

| Variant | Description |
|------|------|
| `default` | Background color |
| `primary` | Primary color |
| `secondary` | Secondary color |
| `accent` | Accent color |
| `success` | Success color |
| `danger` | Danger color |

## Sub-components

| Component | Description |
|------|------|
| `Timeline` | Root container, manages layout direction and alternate arrangement |
| `TimelineItem` | Single time node |
| `TimelineSeparator` | Node separator area, contains Dot and Connector |
| `TimelineDot` | Node badge, supports shape and color variants |
| `TimelineConnector` | Connector line between nodes |
| `TimelineContent` | Node content area |

## API Reference

<span id="timeline-1"></span>
<span id="timelineitem"></span>
<span id="timelineseparator"></span>
<span id="timelinedot"></span>
<span id="timelineconnector"></span>
<span id="timelinecontent"></span>
<span id="timeline-2"></span>
<span id="timelineitem-1"></span>
<span id="timelineseparator-1"></span>
<span id="timelinedot-1"></span>
<span id="timelineconnector-1"></span>
<span id="timelinecontent-1"></span>

<ComponentApi name="timeline" />

## Accessibility

- The root has the `list` role and each item has the `listitem` role. Name the timeline with `aria-label` or reference a visible heading with `aria-labelledby`.
- Markers and lines are decorative. Spell out each status, write times with `<time datetime="…">`, and set `aria-current="step"` on the current `TimelineItem`.
- Place links and buttons in `TimelineContent`. Give each event a stable `key` so focus can stay on its control when the list is reordered.
