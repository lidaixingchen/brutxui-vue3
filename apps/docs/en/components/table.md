---
title: Table
description: Data table with high-contrast headers, zebra-striped rows, and hard-edge grid lines.
translated: true
---

# Table

Neo-brutalist data table with 8 composable sub-components for structured tabular data display. Built on native HTML table elements, supporting header variants, footer variants, and accessibility labels.

## Demo

<ComponentPreview>
  <TableDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="table" />

## Usage

```vue
<script setup lang="ts">
import { Table, TableHeader, TableBody, TableHead, TableRow, TableCell, TableCaption, TableFooter } from 'brutx-ui-vue/table'
</script>

<template>
    <Table>
        <TableCaption>Recent invoices</TableCaption>
        <TableHeader>
            <TableRow>
                <TableHead class="whitespace-nowrap">Invoice</TableHead>
                <TableHead>Status</TableHead>
                <TableHead class="text-end tabular-nums">Amount</TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            <TableRow>
                <TableHead scope="row" class="whitespace-nowrap">INV001</TableHead>
                <TableCell>Paid</TableCell>
                <TableCell class="text-end tabular-nums">$250.00</TableCell>
            </TableRow>
            <TableRow>
                <TableHead scope="row" class="whitespace-nowrap">INV002</TableHead>
                <TableCell>Pending</TableCell>
                <TableCell class="text-end tabular-nums">$150.00</TableCell>
            </TableRow>
        </TableBody>
        <TableFooter>
            <TableRow>
                <TableCell :colspan="2">Total</TableCell>
                <TableCell class="text-end tabular-nums">$400.00</TableCell>
            </TableRow>
        </TableFooter>
    </Table>
</template>
```

## Sub-components

| Component | Description |
|------|------|
| `Table` | Table with a bordered grid and horizontal scrolling |
| `TableHeader` | Header area (`<thead>`) |
| `TableBody` | Body area (`<tbody>`) |
| `TableFooter` | Footer area (`<tfoot>`) |
| `TableRow` | Table row (`<tr>`) with bottom border |
| `TableHead` | Header cell (`<th>`) with bold text |
| `TableCell` | Data cell (`<td>`) |
| `TableCaption` | Table caption (`<caption>`) |

## API Reference

<span id="common-props"></span>
<span id="table-1"></span>
<span id="tableheader-tablehead"></span>
<span id="tablefooter"></span>

<ComponentApi name="table" />

## Accessibility

When the columns exceed the available width, press `Tab` to focus the scroll area and use the left and right arrow keys to view the remaining columns. The scroll area leaves the tab order when the table fits.

Use `TableCaption` for a visible title or `aria-label` to name a table that has no visible caption. `TableHead` labels a column by default. Set `scope="row"` to label a row.

```vue
<script setup lang="ts">
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from 'brutx-ui-vue/table'
</script>

<template>
    <Table aria-label="Recent invoices list">
        <TableHeader>
            <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Amount</TableHead>
            </TableRow>
        </TableHeader>
        <TableBody>
            <TableRow>
                <TableCell>Invoice #001</TableCell>
                <TableCell>$250.00</TableCell>
            </TableRow>
        </TableBody>
    </Table>
</template>
```

- **Semantic Markup**: Uses native `<table>`, `<thead>`, `<tbody>`, `<tfoot>`, `<th>`, `<td>`, `<caption>` elements to ensure assistive technologies correctly parse the table structure.
