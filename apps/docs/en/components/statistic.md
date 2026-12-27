---
title: Statistic
description: Neo-Brutalist statistic and numerical display component with high-precision big number safety, prefixes, suffixes, and localization.
---

# Statistic

Use `Statistic` for amounts, counts and rates. The number fits the available width down to body text size, then wraps at grouping boundaries where possible.

## Preview

<ComponentPreview>
  <StatisticDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="statistic" />

## Usage

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Statistic title="Posters" :value="1468" trend="up" />
        <Statistic title="Net sales" value="61328.80" prefix="¥" :precision="2" variant="card" />
        <Statistic title="Return rate" value="1.45" suffix="%" trend="down" />
    </div>
</template>
```

### Big Numbers and Precision Safety

For values beyond the JavaScript safe integer range, use a string or `bigint` at the source. Converting to `number` first can lose digits. Set `precision` from 0 to 20 to round the fraction, or omit it to preserve the supplied decimal places.

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Statistic title="Lifetime prints" :value="123456789012345678901234567890n" />
        <Statistic title="Ledger balance" value="9007199254740993.45" prefix="¥" :precision="2" />
    </div>
</template>
```

### Custom Group and Decimal Separators

`locale` sets the numbering system, sign and grouping pattern. Override either separator or pass an empty `group-separator` to hide the grouping marks.

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="grid min-w-0 grid-cols-1 gap-4">
        <Statistic title="German format" value="1234567.89" locale="de-DE" />
        <Statistic
            title="Custom separators"
            value="1234567.89"
            group-separator=" "
            decimal-separator=","
            :precision="2"
        />
    </div>
</template>
```

## Variants

| Variant | Description |
| --- | --- |
| `default` | Inline reading for an existing panel |
| `card` | A heavy outline and hard shadow |
| `bordered` | An outline to separate adjacent readings |
| `subtle` | A tinted surface for a key figure |

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Statistic title="Orders" :value="1200" />
        <Statistic title="Paid" :value="1180" variant="card" />
        <Statistic title="Pending" :value="20" variant="bordered" />
        <Statistic title="Delivered" :value="1042" variant="subtle" />
    </div>
</template>
```

## Sizes

`size` controls the preferred title and number sizes. Allow the container to grow vertically for long readings in narrow columns.

```vue
<script setup lang="ts">
import { Statistic } from 'brutx-ui-vue'
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-start gap-4">
        <Statistic title="Small" :value="88" size="sm" variant="card" />
        <Statistic title="Default" :value="88" variant="card" />
        <Statistic title="Large" :value="88" size="lg" variant="card" />
    </div>
</template>
```

## Exported Types

The component exports variant helper functions and TypeScript types for composition:

```ts
import type {
    StatisticProps,
    StatisticValue,
    StatisticVariantProps,
    StatisticContentVariantProps,
} from 'brutx-ui-vue'
import {
    statisticVariants,
    statisticTitleVariants,
    statisticContentVariants,
    statisticValueVariants,
    statisticTrendVariants,
} from 'brutx-ui-vue'
```

## API Reference

<ComponentApi name="statistic" />

## Accessibility

- Give each reading a title and any necessary unit. Trend arrows include a text equivalent for screen readers. State the comparison period nearby.
- When replacing the `trend` slot, use the slot’s `label` to provide a text equivalent for the icon.
