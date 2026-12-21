---
title: DataTable
description: Neo-Brutalist data table component supporting sorting, filtering, selection, pagination, and virtual scrolling.
translated: true
---

# DataTable

A Neo-Brutalist data table component providing comprehensive sorting, filtering, multi-selection, pagination, and virtual scrolling functionality. Supports generic data sources with flexible data presentation through `columns`-driven column configuration.

## Demo

<ComponentPreview>
    <DataTableDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="data-table" />

## Usage

### Basic Usage

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DataTable } from 'brutx-ui-vue'
import type { DataTableColumn } from 'brutx-ui-vue'

interface User {
    id: number
    name: string
    email: string
    role: string
    status: string
}

const columns: DataTableColumn<User>[] = [
    {
        id: 'name',
        header: 'Name',
        accessorKey: 'name',
        sortable: true,
    },
    {
        id: 'email',
        header: 'Email',
        accessorKey: 'email',
        sortable: true,
    },
    {
        id: 'role',
        header: 'Role',
        accessorKey: 'role',
    },
    {
        id: 'status',
        header: 'Status',
        accessorKey: 'status',
        align: 'center',
    },
]

const data = ref<User[]>([
    { id: 1, name: 'John', email: 'john@example.com', role: 'Admin', status: 'Active' },
    { id: 2, name: 'Jane', email: 'jane@example.com', role: 'Editor', status: 'Active' },
    { id: 3, name: 'Bob', email: 'bob@example.com', role: 'Guest', status: 'Inactive' },
])
</script>

<template>
    <DataTable
        :data="data"
        :columns="columns"
        :sortable="true"
        row-key="id"
    />
</template>
```

### Titles and Descriptions

Use `title` and `description` to label the table. Long Chinese text wraps at natural line breaks, and unbroken English text wraps when needed, keeping the full copy within the table width. Wide table content remains horizontally scrollable within the table body.

### Enabling Sorting

```vue
<template>
    <DataTable
        :data="data"
        :columns="columns"
        :sortable="true"
        row-key="id"
        @sort="handleSort"
    />
</template>
```

Enable sorting via the `sortable` prop. Set `sortable: false` in column definitions to disable sorting for specific columns. Clicking the header toggles between ascending / descending / default.

Sorting uses the column values that remain after filtering. If they include a valid number or `Date`, strings that can be parsed as numbers or dates sort alongside them by numeric value or timestamp. Other values follow in natural text order. Text-only columns use natural order, so `Item2` comes before `Item10`.

Rows whose sort values are `null`, `undefined`, or `NaN` appear last in both directions. An `accessorFn` preserves an `undefined` return value. With `accessorKey`, a missing field or a field containing `undefined` sorts as an empty string. Rows with equal sort keys retain their input order.

Hiding the sorted column or disabling its sorting restores the filtered input order for pagination. Showing and enabling the column again restores the previous sort direction.

### Enabling Filtering

```vue
<template>
    <DataTable
        :data="data"
        :columns="columns"
        :filterable="true"
        row-key="id"
        @filter="handleFilter"
    />
</template>
```

Enabling `filterable` displays a global search input above the table, performing fuzzy matching across all visible columns.

### Enabling Selection

```vue
<template>
    <DataTable
        :data="data"
        :columns="columns"
        :selectable="true"
        row-key="id"
        @select="handleSelect"
    />
</template>
```

Enabling `selectable` displays checkboxes on the left side of each row. The header checkbox supports select all / deselect all. When rows are selected, the bottom displays the count of selected rows with CSV export capability.

### Enabling Pagination

```vue
<template>
    <DataTable
        :data="data"
        :columns="columns"
        :paginated="true"
        :default-page-size="10"
        :page-size-options="[10, 20, 50]"
        row-key="id"
        @page-change="handlePageChange"
        @page-size-change="handlePageSizeChange"
    />
</template>
```

The paginator includes first, previous, next, and last page buttons and a page size selector. Paging arrows and collapsed row indicators follow the table’s reading direction. When you reach the first or last page with the keyboard, focus moves to the available button for paging in the opposite direction.

Use `default-page-size` to initialize pagination managed by the table. Use `v-model:page-size="pageSize"` or bind `:page-size` and handle `@update:page-size` to control it. The parent confirms the size used by the selector, row slice, and page count. Rejecting a different size keeps the current page. A confirmed size change returns to the first page. Calling `pagination.setPageSize` with the current size also returns to the first page.

When migrating a table that used a fixed `:page-size` only as its initial value, rename it to `:default-page-size`.

### Column Filters

Supports adding a Popover filter in the header of each column. Supports text search, single selection (Select), multi-selection (Multi-Select), and date range (Date Range) filtering.

Hiding or removing a column clears its filter. Filters on other visible columns stay active.

`date-range` filters parse `YYYY-MM-DD` cell strings as local calendar dates and include the end date through `23:59:59.999` for that local day. Full datetime strings still use native `Date` / ISO datetime semantics; if your data must compare consistently across time zones, store values as `Date`, timestamps, or full ISO strings with explicit offsets.

```vue
<script setup lang="ts">
const columns = [
    { id: 'name', header: 'Name', accessorKey: 'name', filterType: 'text' },
    {
        id: 'role',
        header: 'Role',
        accessorKey: 'role',
        filterType: 'select',
        filterOptions: [
            { label: 'Admin', value: 'Admin' },
            { label: 'Editor', value: 'Editor' }
        ]
    },
    {
        id: 'status',
        header: 'Status',
        accessorKey: 'status',
        filterType: 'multi-select',
        filterOptions: [
            { label: 'Active', value: 'Active' },
            { label: 'Inactive', value: 'Inactive' }
        ]
    },
    {
        id: 'date',
        header: 'Hire Date',
        accessorKey: 'date',
        filterType: 'date-range'
    }
]
</script>

<template>
    <DataTable
        :data="data"
        :columns="columns"
        :filterable="true"
        row-key="id"
    />
</template>
```

### Custom Cell Rendering

```vue
<script setup lang="ts">
import { h } from 'vue'
import { Badge } from 'brutx-ui-vue'
import type { DataTableColumn } from 'brutx-ui-vue'

const columns: DataTableColumn<User>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    {
        id: 'status',
        header: 'Status',
        accessorKey: 'status',
        cell: ({ value }) => {
            return h(Badge, { variant: value === 'Active' ? 'success' : 'danger' }, () => String(value))
        },
    },
]
</script>
```

The `cell` function enables custom cell rendering, supporting VNode or string return values. You can also use named slots `#cell-{columnId}` for rendering.

### Using Slots

```vue
<template>
    <DataTable
        :data="data"
        :columns="columns"
        row-key="id"
    >
        <template #cell-status="{ row, value }">
            <Badge :variant="value === 'Active' ? 'success' : 'danger'">
                {{ value }}
            </Badge>
        </template>

        <template #toolbar>
            <Button variant="primary" size="sm">
                Add User
            </Button>
        </template>

        <template #empty>
            <div class="text-center py-8">
                <p class="text-lg font-bold">No Data</p>
                <p class="text-sm text-brutal-fg/60">Click the button above to add your first record</p>
            </div>
        </template>
    </DataTable>
</template>
```

### Loading State

```vue
<template>
    <DataTable
        :data="data"
        :columns="columns"
        :loading="isLoading"
        row-key="id"
    />
</template>
```

When `loading` is `true`, a spinning loader overlay appears above the table. You can also customize loading content via the `loading` named slot.

## Sizes

```vue
<template>
    <!-- Small size + compact density, ideal for information-dense tables -->
    <DataTable
        :data="data"
        :columns="columns"
        :sortable="true"
        size="sm"
        :dense="true"
        row-key="id"
    />

    <!-- Large size, ideal for display-oriented tables -->
    <DataTable
        :data="data"
        :columns="columns"
        size="lg"
        row-key="id"
    />
</template>
```

`size` controls font size and vertical cell padding (`sm` -> `py-2`, `default` -> `py-3`, `lg` -> `py-4`); `dense` further compresses row height to `py-1.5`, orthogonal to `size`, and can be used independently or in combination.

### Stripe Control

```vue
<template>
    <!-- Stripes enabled by default (even rows bg-brutal-muted/50) -->
    <DataTable
        :data="data"
        :columns="columns"
        row-key="id"
    />

    <!-- Explicitly disable stripes -->
    <DataTable
        :data="data"
        :columns="columns"
        :striped="false"
        row-key="id"
    />
</template>
```

`striped` defaults to `true`, applying `bg-brutal-muted/50` to even rows for alternating row colors. Set to `false` for a clean appearance or when using custom row backgrounds.

### Sticky Header

```vue
<template>
    <DataTable
        :data="largeData"
        :columns="columns"
        :sticky-header="true"
        row-key="id"
    />
</template>
```

When `stickyHeader` is enabled, the header stays at the top of the visible area while the page or an outer vertical scroll container moves. The header follows the body during horizontal scrolling; virtual rows keep their own vertical scroll area.

## Data Types

### DataTableColumn

| Field | Type | Description |
|------|------|------|
| `id` | `string` | Column unique identifier, required |
| `header` | `string \| ((ctx: DataTableColumnHeaderContext) => string)` | Column header, required; function form receives `DataTableColumnHeaderContext` context |
| `accessorKey` | `keyof T & string` | Access row data field by key |
| `accessorFn` | `(row: T) => unknown` | Access row data value by function |
| `cell` | `(props: { row: T; value: unknown }) => VNode \| string` | Custom cell rendering |
| `sortable` | `boolean` | Whether sortable, defaults to `true` |
| `hidden` | `boolean` | Whether hidden |
| `width` | `number \| 'auto'` | Column width |
| `minWidth` | `number` | Minimum width |
| `maxWidth` | `number` | Maximum width |
| `align` | `'left' \| 'center' \| 'right'` | Alignment |
| `filterType` | `'text' \| 'select' \| 'multi-select' \| 'date-range'` | Filter type, displays corresponding filter popover in column header |
| `filterOptions` | `Array<{ label: string; value: any }>` | Filter options, used for `select` and `multi-select` filters |

### DataTableColumnHeaderContext

Context object received by the `header` callback function, used to access the column's runtime state in functional headers.

| Field | Type | Description |
|------|------|------|
| `id` | `string` | Current column ID |
| `sortable` | `boolean` | Whether the current column is sortable |
| `direction` | `'asc' \| 'desc' \| null` | Current column sort direction (`null` means unsorted) |
| `accessorKey` | `PropertyKey` | Current column's accessorKey (if any) |
| `align` | `'left' \| 'center' \| 'right'` | Current column's alignment |

### DataTableVirtualScroll

| Field | Type | Default | Description |
|------|------|--------|------|
| `enabled` | `boolean` | — | Whether to enable virtual scrolling |
| `rowHeight` | `number \| 'auto'` | `48` | Estimated row height (pixels), `'auto'` to observe and measure dynamic height via DOM (requires all columns to have explicit width configuration) |

### DataTableFilterState

| Field | Type | Description |
|------|------|------|
| `global` | `string` | Global filter keyword |
| `columns` | `Record<string, DataTableFilterValue>` | Column-level filter values indexed by column ID |

The `filter` event fires when the filter state changes. Writing back an equal state, including copied option arrays or date ranges, does not emit it again. Range boundaries accept date strings or `Date` values. Edits to the original array or date take effect when you submit the edited state again.

## Programmatic Control

DataTable exposes sorting, filtering, selection, and pagination methods and state via `defineExpose`. These can be called directly from the parent component through a component `ref`, enabling scenarios like "external toolbars", "external sort triggers", and "batch operation buttons".

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DataTable, Button } from 'brutx-ui-vue'
import type { DataTableColumn } from 'brutx-ui-vue'

interface User {
    id: number
    name: string
    email: string
    role: string
    status: string
}

const tableRef = ref<InstanceType<typeof DataTable> | null>(null)

const columns: DataTableColumn<User>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', sortable: true },
    { id: 'email', header: 'Email', accessorKey: 'email' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
    { id: 'status', header: 'Status', accessorKey: 'status' },
]

const data: User[] = [
    { id: 1, name: 'John', email: 'john@example.com', role: 'Admin', status: 'Active' },
    { id: 2, name: 'Jane', email: 'jane@example.com', role: 'Editor', status: 'Inactive' },
    { id: 3, name: 'Bob', email: 'bob@example.com', role: 'Guest', status: 'Active' },
]

// Programmatically sort by name ascending
function sortByNameAsc() {
    tableRef.value?.sort.toggleSort('name')
}

// Programmatically set global filter keyword
function filterByAdmin() {
    tableRef.value?.filter.setGlobalFilter('Admin')
}

// Select all on current page
function selectAll() {
    tableRef.value?.selection.toggleAllRows()
}

// Go to next page
function goNextPage() {
    tableRef.value?.pagination.nextPage()
}
</script>

<template>
    <div class="flex flex-wrap items-center gap-2 mb-4">
        <Button variant="primary" size="sm" @click="sortByNameAsc">Sort by Name</Button>
        <Button variant="default" size="sm" @click="filterByAdmin">Filter "Admin"</Button>
        <Button variant="default" size="sm" @click="selectAll">Select All on Page</Button>
        <Button variant="default" size="sm" @click="goNextPage">Next Page</Button>
    </div>

    <DataTable
        ref="tableRef"
        :data="data"
        :columns="columns"
        :sortable="true"
        :filterable="true"
        :selectable="true"
        :paginated="true"
        :default-page-size="2"
        row-key="id"
    />
</template>
```

### Exposed Members

A component ref provides sorting, filtering, selection, pagination, and row-expansion namespaces and their state. See the API reference below for every exposed member. Programmatic changes to sorting and selection do not emit `sort` or `select`. Filter state changes emit `filter`. Pagination methods do not emit `page-change` or `page-size-change`. The `pagination.setPageSize` method emits `update:pageSize`, and `expand.toggleRow` emits `expand-change`.

When calling `useDataTableSelection` directly, pass a field name or row accessor as `rowKey`. For reactive configuration, wrap the field name or accessor in a ref or computed ref. Migrate getter wrappers such as `rowKey: () => field.value` to `rowKey: computed(() => field.value)`.

## API Reference

<span id="exposed-api"></span>
<span id="sort"></span>
<span id="filter"></span>
<span id="selection"></span>
<span id="pagination"></span>

<ComponentApi name="data-table" />

## DataTableColumn Type

### DataTableColumn Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `id` | `string` | — (required) | Column unique identifier |
| `header` | `string \| ((ctx) => string)` | — (required) | Column header text or render function |
| `accessorKey` | `keyof T & string` | — | Data field key |
| `accessorFn` | `(row: T) => unknown` | — | Custom value accessor function |
| `cell` | `(props) => VNode \| string` | — | Custom cell render function |
| `sortable` | `boolean` | — | Whether the column is sortable |
| `hidden` | `boolean` | — | Whether to hide the column |
| `width` | `number \| 'auto'` | — | Column width |
| `minWidth` | `number` | — | Minimum column width |
| `maxWidth` | `number` | — | Maximum column width |
| `align` | `'left' \| 'center' \| 'right'` | Start | Headers and cells follow the reading direction by default. Use `left` or `right` to align to a physical edge, or `center` to center the content. |
| `fixed` | `'left' \| 'right'` | — | Pins the column to the specified physical edge. Expansion and selection controls stay at the start of the row. Offsets use rendered column widths. Set `width` for a stable width. |
| `type` | `'default' \| 'expand'` | `'default'` | Column type (`expand` for expand column) |

## Accessibility

The data area uses `role="grid"`. Filtering and pagination sit outside the grid. Standard, sticky-header and virtualized layouts share the same controls.

- Press `Tab` to reach a header or another control. With a header or a cell focused, use the arrow keys to move by row or column. `Home` and `End` move to the edges of a row. Hold `Ctrl` or `Command` with `Home` or `End` to reach the first or last cell in the grid.
- Press `Enter` or `Space` on a sortable header to change the sort direction. `aria-sort` indicates the direction. Inputs and buttons inside cells keep their own keyboard behavior.
- Use a stable `row-key` for editable rows. When an edit changes the sort order and the row remains in the current results, the table keeps focus and selection in that row's editor. When you press `Tab` to reach a cell control, the table scrolls horizontally to clear any fixed column covering the control.
- The select-all label identifies the current page, filtered results or entire dataset. Row checkboxes and expand buttons use `row-label` and fall back to the value identified by `row-key`. For a user table, try `:row-label="user => user.name"`. Rows expose their selection state with `aria-selected`.

## FAQ

**Q: Why isn't the selection state working after setting `selectable`?**

A: Ensure the `row-key` prop is correctly set. `row-key` identifies the uniqueness of each row, and the selection feature depends on it to track selected rows. If `row-key` is not provided, selection will not work properly. It is recommended to use a unique field from the data, such as `id`.

**Q: What is the execution order when sorting, filtering, and pagination are all enabled?**

A: The component processes data internally in the order: "filter -> sort -> paginate". That is, data is first filtered by filter criteria, then sorted, and finally paginated. If programmatic APIs (like `setGlobalFilter` and `toggleSort`) are used simultaneously, the same processing order applies.

**Q: How do I optimize table performance with large datasets?**

A: When the data exceeds several hundred rows, it is recommended to enable virtual scrolling. By configuring `:virtual-scroll="{ enabled: true }"`, the table will only render rows within the visible area, significantly reducing DOM node count. You can also set `:dense="true"` to compress row height, further improving information density within the visible area.
