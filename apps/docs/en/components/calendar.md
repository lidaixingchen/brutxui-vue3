---
title: Calendar
description: Calendar component supporting date selection and range selection, combining neo-brutalist borders with hard shadow design.
translated: true
---

# Calendar

A neo-brutalist style calendar component built on v-calendar DatePicker, supporting single date and date range selection. It features the signature brutal style with thick borders and hard shadows, along with visual feedback for selected state, range state, and today highlight.

## Demo

<ComponentPreview>
  <CalendarDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="calendar" />

**Additional dependency required:**

```bash
pnpm add v-calendar
```

## Usage

### Single Date Selection

```vue
<script setup lang="ts">
import { ref } from 'vue'
import type { ComponentProps } from 'brutx-ui-vue'
import { Calendar } from 'brutx-ui-vue/calendar'

const date = ref<ComponentProps<typeof Calendar>['modelValue']>(null)
</script>

<template>
    <Calendar v-model="date" />
</template>
```

### Date Range Selection

```vue
<script setup lang="ts">
import { ref } from 'vue'
import type { ComponentProps } from 'brutx-ui-vue'
import { Calendar } from 'brutx-ui-vue/calendar'

const dateRange = ref<ComponentProps<typeof Calendar>['modelValue']>(null)
</script>

<template>
    <Calendar v-model="dateRange" :is-range="true" />
</template>
```

### Disabled State

`disabled` turns off month navigation and date selection. Card mode keeps event titles readable and supports horizontal scrolling on narrow screens. Enabling the calendar restores the custom event renderer.

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'
</script>

<template>
    <Calendar disabled />
</template>
```

### Locale

Calendar reads the `code` from the locale pack provided through `provideLocale`. If the pack has no code, it uses `zh-CN`. Set `locale` to a v-calendar locale code to override the language for one calendar:

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'
</script>

<template>
    <Calendar locale="en-US" />
</template>
```

`locale` controls date formatting and month titles. Chinese and English include built-in names for month navigation. For other languages, supply matching `calendar.previousMonth` and `calendar.nextMonth` translations along with `datePicker.previousYear` and `datePicker.nextYear` through `provideLocale` to keep button names and headings in the same language.

## API Reference

<ComponentApi name="calendar" />

<span id="slots"></span>

## Event Markers

Use the `events` prop to mark events on the calendar. Two display modes are supported.

### Data Type

```ts
interface CalendarEvent {
    date: Date | string    // Event date
    title: string          // Event title
    [key: string]: unknown // Additional custom fields
}
```

When an event date is passed as a `YYYY-MM-DD` string, Calendar parses it as a local calendar date for that day instead of relying on native `Date` UTC/time-zone inference for date-only strings. Full datetime strings still use native `Date` / ISO datetime semantics; for cross-time-zone consistency, pass a `Date` object or a full ISO string with an explicit offset.

### Default Mode

Dot indicators with Tooltip, ideal for calendars with fewer events:

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'

const today = new Date()
const events = [
    { date: today, title: 'Team Meeting' },
    { date: today, title: 'Product Launch' },
    { date: today, title: 'Code Review' },
]
</script>

<template>
    <Calendar :events="events" />
</template>
```

### Card Mode

Adaptive-height cards with capsule badges, ideal for calendars with many events:

```vue
<script setup>
import { Calendar } from 'brutx-ui-vue/calendar'

const today = new Date()
const events = [
    { date: today, title: 'Team Meeting' },
    { date: today, title: 'Product Launch' },
    { date: today, title: 'Code Review' },
]
</script>

<template>
    <Calendar :events="events" mode="card" />
</template>
```

### Custom Event Rendering

In card mode, `eventRenderer` provides the content of each event. Keep the event title available when using a custom design.

```vue
<script setup lang="ts">
import type { ComponentProps } from 'brutx-ui-vue'
import { Calendar } from 'brutx-ui-vue/calendar'
import { h } from 'vue'

const today = new Date()
const events = [
    { date: today, title: 'Team Meeting' },
    { date: today, title: 'Product Launch' },
]

const renderEvent: NonNullable<ComponentProps<typeof Calendar>['eventRenderer']> = (event) => {
    return h('strong', { class: 'wrap-anywhere' }, event.title)
}
</script>

<template>
    <Calendar mode="card" :events="events" :event-renderer="renderEvent" />
</template>
```

## Accessibility

- Press `Tab` to reach the month controls and the active date. Use the arrow keys to move between dates. Press `Enter` or `Space` to select.
- Open the month title to choose a month. Select the year above the grid to switch years. The arrow keys move within the grid. Press `Escape` to return to the month title without changing the date.
- A date button exposes its full date and selected state. Today is underlined. For touch screens, use card mode when event titles need to stay visible.
