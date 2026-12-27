---
title: Descriptions
description: Display read-only information in key-value pairs, commonly used in detail pages.
---

# Descriptions

Use `Descriptions` to show a set of labels and values, such as the paper, quantity and delivery method for a print order. Each `DescriptionsItem` represents one entry.

## Preview

<ComponentPreview>
  <DescriptionsDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="descriptions" />

## Usage

Set `column` to limit the number of entries in a row. Narrower containers fit fewer columns. When a pair runs out of space, its label moves above the value.

```vue
<script setup lang="ts">
import { Descriptions, DescriptionsItem } from 'brutx-ui-vue'
</script>

<template>
    <Descriptions title="Delivery details" :column="2">
        <DescriptionsItem label="Recipient" label-width="6em">Lin</DescriptionsItem>
        <DescriptionsItem label="Email">lin@example.com</DescriptionsItem>
        <DescriptionsItem label="Collection point" :span="2">North print studio, reception on level 2</DescriptionsItem>
    </Descriptions>
</template>
```

### With Border

With `border` enabled, use the `stamp` slot to show a status above the list. Set `span` to reserve multiple columns. An entry wider than the container takes a row of its own. Entries share spare space in proportion to their spans.

```vue
<script setup lang="ts">
import { Badge, Descriptions, DescriptionsItem } from 'brutx-ui-vue'
</script>

<template>
    <Descriptions title="Print order" border :column="2">
        <template #stamp>
            <Badge variant="success">Proof approved</Badge>
        </template>
        <DescriptionsItem label="Order ID">BX-2077</DescriptionsItem>
        <DescriptionsItem label="Quantity">50 prints</DescriptionsItem>
        <DescriptionsItem label="Finishing" :span="2">Group by design and pack flat.</DescriptionsItem>
    </Descriptions>
</template>
```

### Vertical Direction

Use `direction="vertical"` to keep labels above values. For horizontal pairs, `label-width` sets a preferred label width. Numbers use pixels and strings accept CSS units such as `em`. Labels take up at most half the width when shown side by side.

```vue
<script setup lang="ts">
import { Descriptions, DescriptionsItem } from 'brutx-ui-vue'
</script>

<template>
    <Descriptions title="Paper stock" direction="vertical" border>
        <DescriptionsItem label="Paper">Ivory card</DescriptionsItem>
        <DescriptionsItem label="Format">A3</DescriptionsItem>
        <DescriptionsItem label="Weight">200 g/m²</DescriptionsItem>
    </Descriptions>
</template>
```

### Different Sizes

```vue
<script setup lang="ts">
import { Descriptions, DescriptionsItem } from 'brutx-ui-vue'

const sizes = ['sm', 'default', 'lg'] as const
</script>

<template>
    <div class="space-y-4">
        <Descriptions v-for="size in sizes" :key="size" :size="size" border :column="1">
            <DescriptionsItem :label="size">Coastal tram · Limited edition</DescriptionsItem>
        </Descriptions>
    </div>
</template>
```

## Sub-components

| Component | Description |
| --- | --- |
| `Descriptions` | Root container component |
| `DescriptionsItem` | Single description item (label + content) |

## API Reference

<span id="descriptions-1"></span>
<span id="descriptionsitem"></span>
<span id="descriptions-2"></span>
<span id="descriptionsitem-1"></span>

<ComponentApi name="descriptions" />

## Accessibility

Each entry uses `dt` for the term and `dd` for its definition, in source order inside a `dl`. Links and buttons within the values follow the same order when navigating with `Tab`.

The default heading is an `h3`. Supply a heading in the `title` slot to match the page hierarchy.
