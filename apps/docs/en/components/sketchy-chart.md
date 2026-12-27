---
title: SketchyChart
description: Hand-drawn SVG charts with complete data, signed values, consistent formatting, and an equivalent data table.
translated: true
---

# SketchyChart

Use lines for trends, bars for signed changes, and pie slices for shares. Each sketch-style chart includes an expandable data table.

## Demo

<ComponentPreview>
  <SketchyChartDemo />
</ComponentPreview>

Choose a chart type, then hover or tap the chart to inspect a value. You can also tab to “Browse data items” and use the arrow keys, or open the table to check every value.

## Installation

<InstallationTabs componentName="sketchy-chart" />

### Manual Copy Scope

Follow the [manual installation guide](../guide/installation-manual) to export the source. Replace `add button` with `add sketchy-chart`. The installation panel lists the packages for your project.

Copy the following from `src/` in the staging project. Keep the directory structure and compare existing files before merging.

- `components/ui/` with the `sketchy-chart`, `button`, `slider`, `tooltip`, and `table` directories.
- `components/brutx/shared/` with the shared utilities, composables, and types.
- `locales/` and `brutx-tokens.css`.

Import the token file in your global CSS and point `@/` to `src/`. When using local source, replace the package import in each example with this import.

```ts
import SketchyChart from '@/components/ui/sketchy-chart/SketchyChart.vue'
```

## Usage

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: 'Jan', value: 30 },
    { label: 'Feb', value: -15 },
    { label: 'Mar', value: 45 },
]
</script>

<template>
    <SketchyChart title="Monthly change" description="Transactions" :data="data" />
</template>
```

## Variants

| Variant | Description |
|------|------|
| `line` | Line chart with shadow fill area and node circles |
| `bar` | Bar chart with hatch pattern fill and hard shadows |
| `pie` | Pie chart using design token color palette and thick black borders |

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: 'North', value: 18 },
    { label: 'South', value: -12 },
    { label: 'East', value: 0 },
    { label: 'West', value: 9 },
]
</script>

<template>
    <SketchyChart title="Orders by region" type="bar" :data="data" />
</template>
```

## Sketchy Jitter

Increase `sketchiness` for a stronger wobble. Try values from 0 to 10. The component uses the supplied value directly.

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: 'Jan', value: 30 },
    { label: 'Feb', value: -15 },
    { label: 'Mar', value: 45 },
]
</script>

<template>
    <SketchyChart title="Monthly change" :data="data" :sketchiness="8" />
</template>
```

## Data Handling

- **Lines and bars**: Accept finite positive, negative, and zero values. The domain includes zero and the actual extrema; bars and line areas use a zero baseline.
- **Pie charts**: Accept finite nonnegative values and calculate proportions from the complete dataset. Zero values remain in the legend, slider, and table without creating slices. Tiny proportions that cannot form a drawable slice also retain their original readings. Pointer hits follow the slices actually drawn.
- **Invalid values**: Any `NaN`, infinity, or negative pie value invalidates the entire graphic. The table identifies invalid cells while preserving every label.
- **Empty and zero data**: Empty arrays show an empty state. All-zero lines and bars still render zero values. All-zero pies show a zero-total state with unavailable percentages.
- **Complete categories**: Datasets above 30 items retain all data and endpoints; only visible category ticks are thinned. Use the complete table for dense data.
- Line and bar charts plot items from left to right in input order. Even on right-to-left pages, the slider follows the horizontal axis. Right Arrow reads the next item and Left Arrow reads the previous one.
- Pie legends adapt to the width of the chart container. A narrow legend shows one category per row and wraps the amount and percentage when needed.
- **Formatting** uses `valueFormatter` for full readings. It receives only valid finite numbers and should be deterministic and side-effect-free. Narrow charts shorten category labels and can switch vertical ticks to localized numbers or scientific notation. Tooltips and the data table retain full readings. Percentages use separate locale formatting and may round to a total other than 100%.

## Data Semantics Migration

Negative values now retain their sign, and negative pie values invalidate the chart. Datasets above 30 items are rendered in full. If your application needs absolute values, aggregation, or sampling, explicitly transform the input and explain that transformation. Use `title` to distinguish charts and `description` for units, methodology, and important trends.

## Complete Categories and Static Readings

The following example retains all 31 daily items. Focus the slider and press End to read day 31, then Home to return to the first item. Expand the table to inspect all 31 rows. Fewer visible ticks do not reduce the dataset.

<ComponentPreview align="start">
  <SketchyChartCompleteDataDemo />
</ComponentPreview>

Toggle “Static chart” to set `interactive=false`, removing graphic tooltips and the item slider while keeping the table disclosure. Static mode suits overview displays where details are read through the table.

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const dailyChanges = [12, -8, 0, 16, -4, 9, 3]
const daysInMonth = 31
const data = Array.from({ length: daysInMonth }, (_, index) => ({
    label: `Day ${index + 1}`,
    value: dailyChanges[index % dailyChanges.length]!,
}))
</script>

<template>
    <SketchyChart title="Net change over 31 days" type="bar" :data="data" :interactive="false" />
</template>
```

## Data State Examples

Switch between a single item, an empty array, all-zero data, an invalid number, a negative pie value, and a tiny proportion. Compare the graphic state, reading entry, and table. A single item uses a read-only focus entry; empty and invalid datasets explain their state. All-zero pies have unavailable percentages.

<ComponentPreview align="start">
  <SketchyChartStatesDemo />
</ComponentPreview>

“Tiny proportion” uses `1e-15` and `Number.MAX_VALUE`, displayed in scientific notation. The tiny item occupies no drawable slice, but its original value remains readable through the legend, slider, and table. A displayed `0%` reflects percentage rounding, not a zero input value.

## Reading Interaction

Hover the nearest horizontal line position, a bar category area, or a pie slice to read an item. The pie legend also exposes zero values. Move into the tooltip to keep it open. Escape dismisses it and small movements within the same item keep it closed. Touch selects an item; tapping it again or tapping outside dismisses it. Swiping preserves page scrolling.

The visible data-item slider includes every category in input order. Arrow keys move between items, Home/End reach the endpoints, and Tab leaves normally. Single, empty, and invalid datasets use a read-only focus region. Pointer activity is independent of the slider position. Array replacement, insertion, deletion, reordering, label/value edits, or chart-type changes clear the tooltip and reset the explorer. Scrolling and resizing preserve the active item; locale and formatter changes refresh its text.

Set `:interactive="false"` for a static chart with the complete table disclosure still available. Read dense data through the slider or table; visual distinguishability depends on available space.

## Dynamic Data Updates

Choose Replace, Reverse, or Change type. The action runs in 3 seconds. Choose another action to reschedule, or reset to cancel and restore the initial data. Focus the slider and press End before the update. The reading returns to the first item and focus stays on the slider.

<ComponentPreview align="start">
  <SketchyChartUpdatesDemo />
</ComponentPreview>

In your application, update the reactive data directly.

## Consistent Formatting Example

Amounts use `Intl.NumberFormat` to display Chinese yuan. The tooltip, legend, and table show the full amount. Axis ticks use the same format when space permits. Pie shares are calculated from the original amounts and formatted separately.

<ComponentPreview align="start">
  <SketchyChartFormattingDemo />
</ComponentPreview>

Switch reports to compare amounts in bars with percentages in a pie chart.

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: 'Jan', value: -1200 },
    { label: 'Feb', value: 0 },
    { label: 'Mar', value: 3200.5 },
]
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'CNY' })
</script>

<template>
    <SketchyChart title="Monthly net income" type="bar" :data="data" :value-formatter="currency.format" />
</template>
```

## Tooltip Slot

```vue
<script setup lang="ts">
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'

const data = [
    { label: 'Desktop', value: 45 },
    { label: 'Mobile', value: 35 },
    { label: 'Tablet', value: 15 },
    { label: 'Other', value: 5 },
]
</script>

<template>
    <SketchyChart title="Device share" type="pie" :data="data">
        <template #tooltip="{ label, formattedValue, formattedPercentage }">
            {{ label }} · {{ formattedValue }}
            <span v-if="formattedPercentage">({{ formattedPercentage }})</span>
        </template>
    </SketchyChart>
</template>
```

The slot exposes `index`, `label`, raw `value`, `formattedValue`, and pie-specific `percentage` (0 to 1) and `formattedPercentage`. Both percentage fields are `undefined` for other chart types or unavailable proportions. Use display content only; links, buttons, and inputs belong in a separate interactive overlay. The slider and table provide equivalent readings.

## API Reference

<ComponentApi name="sketchy-chart" />

## Accessibility

- **Graphic semantics**: SVG uses `role="img"` and instance-unique IDs to associate its visible title, description, and data state.
- **Keyboard readings**: The slider has one focusable thumb. Its `aria-valuetext` includes category, formatted value, position, count, and pie percentage. The visual tooltip does not repeat announcements. Inside a dialog, the first Escape dismisses the tooltip and the next closes the dialog.
- **Equivalent readings**: A keyboard-operable data-table disclosure retains focus on its button. The complete semantic table includes a caption, column headers, and percentages for pie charts.
- **Context**: Supply meaningful titles and necessary trend descriptions to distinguish charts and convey their purpose.
