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
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        title="Team members"
        description="View names and roles."
    />
</template>
```

### Titles and Descriptions

Use `title` and `description` to label the table. Long Chinese text wraps at natural line breaks, and unbroken English text wraps when needed, keeping the full copy within the table width. Wide table content remains horizontally scrollable within the table body.

### Enabling Sorting

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role', sortable: false },
]
</script>

<template>
    <DataTable :data="members" :columns="columns" row-key="id" sortable />
</template>
```

Enable sorting via the `sortable` prop. Set `sortable: false` in column definitions to disable sorting for specific columns. Clicking the header toggles between ascending / descending / default.

Sorting uses the column values that remain after filtering. If they include a valid number or `Date`, strings that can be parsed as numbers or dates sort alongside them by numeric value or timestamp. Other values follow in natural text order. Text-only columns use natural order, so `Item2` comes before `Item10`.

Rows whose sort values are `null`, `undefined`, or `NaN` appear last in both directions. An `accessorFn` preserves an `undefined` return value. With `accessorKey`, a missing field or a field containing `undefined` sorts as an empty string. Rows with equal sort keys retain their input order.

Hiding the sorted column or disabling its sorting restores the filtered input order for pagination. Showing and enabling the column again restores the previous sort direction.

### Enabling Filtering

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        filterable
        filter-placeholder="Search names or roles"
    />
</template>
```

Enabling `filterable` displays a global search input above the table, performing fuzzy matching across all visible columns.

### Enabling Selection

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]

function exportMembers(format: 'csv' | 'json', selected: typeof members = []) {
    if (format !== 'csv') return
    const rows = [['Name', 'Role'], ...selected.map(row => [row.name, row.role])]
    const csv = rows.map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const link = document.createElement('a')
    link.download = 'members.csv'
    link.href = `data:text/csv;charset=utf-8,${encodeURIComponent('\uFEFF' + csv)}`
    link.click()
}
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        selectable
        :row-label="member => member.name"
        @export="exportMembers"
    />
</template>
```

With `selectable`, the header checkbox selects the current page. Without pagination it selects the filtered results or all rows. Selection persists across pages and filters. The action bar shows the total and a clear button. Add an `@export` handler to show the export button and receive the format and all selected rows. This example downloads the sample members as a UTF-8 CSV.

### Enabling Pagination

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
    { id: 3, name: 'Yu He', role: 'Admin' },
    { id: 4, name: 'Yue Zhou', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]
const sizes = [2, 4]
const pageSize = ref(sizes[0])
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        paginated
        v-model:page-size="pageSize"
        :page-size-options="sizes"
    />
</template>
```

The paginator includes first, previous, next, and last page buttons and a page size selector. Paging arrows and collapsed row indicators follow the table’s reading direction. When you reach the first or last page with the keyboard, focus moves to the available button for paging in the opposite direction.

Use `default-page-size` to initialize pagination managed by the table. Use `v-model:page-size="pageSize"` or bind `:page-size` and handle `@update:page-size` to control it. The parent confirms the size used by the selector, row slice, and page count. Rejecting a different size keeps the current page. A confirmed size change returns to the first page. Calling `pagination.setPageSize` with the current size also returns to the first page.

When migrating a table that used a fixed `:page-size` only as its initial value, rename it to `:default-page-size`.

### Column Filters

Enable `filterable` and set `filterType` on each column that needs a filter. Active filters show a highlighted icon and an accessible description. Supports text search, single selection (Select), multi-selection (Multi-Select), and date range (Date Range) filtering.

Hiding or removing a column clears its filter. Filters on other visible columns stay active.

`date-range` filters parse `YYYY-MM-DD` cell strings as local calendar dates and include the end date through `23:59:59.999` for that local day. Full datetime strings still use native `Date` / ISO datetime semantics; if your data must compare consistently across time zones, store values as `Date`, timestamps, or full ISO strings with explicit offsets.

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin', status: 'Active', joined: '2026-01-15' },
    { id: 2, name: 'Ning Lin', role: 'Editor', status: 'Away', joined: '2026-02-15' },
    { id: 3, name: 'Yu He', role: 'Admin', status: 'Active', joined: '2026-03-15' },
    { id: 4, name: 'Yue Zhou', role: 'Editor', status: 'Away', joined: '2026-04-15' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', filterType: 'text' },
    {
        id: 'role', header: 'Role', accessorKey: 'role',
        filterType: 'select',
        filterOptions: ['Admin', 'Editor'].map(value => ({ label: value, value })),
    },
    {
        id: 'status', header: 'Status', accessorKey: 'status',
        filterType: 'multi-select',
        filterOptions: ['Active', 'Away'].map(value => ({ label: value, value })),
    },
    { id: 'joined', header: 'Start date', accessorKey: 'joined', filterType: 'date-range' },
]
</script>

<template>
    <DataTable :data="members" :columns="columns" row-key="id" filterable />
</template>
```

### Custom Cell Rendering

```vue
<script setup lang="ts">
import { h } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    {
        id: 'role', header: 'Role', accessorKey: 'role',
        cell: ({ row }) => h(Badge, {
            variant: row.role === 'Admin' ? 'primary' : 'secondary',
        }, () => row.role),
    },
]
</script>

<template>
    <DataTable :data="members" :columns="columns" row-key="id" />
</template>
```

The `cell` function enables custom cell rendering, supporting VNode or string return values. You can also use named slots `#cell-{columnId}` for rendering.

### Using Slots

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin', status: 'Active', joined: '2026-01-15' },
    { id: 2, name: 'Ning Lin', role: 'Editor', status: 'Away', joined: '2026-02-15' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'status', header: 'Status', accessorKey: 'status' },
]
const empty = ref(false)
</script>

<template>
    <DataTable :data="empty ? [] : members" :columns="columns" row-key="id">
        <template #toolbar>
            <Button @click="empty = !empty">
                {{ empty ? 'Restore members' : 'Clear list' }}
            </Button>
        </template>
        <template #cell-status="{ row }">
            <Badge :variant="row.status === 'Active' ? 'success' : 'accent'">
                {{ row.status }}
            </Badge>
        </template>
        <template #empty>
            <p>Use Restore members to bring the list back.</p>
        </template>
    </DataTable>
</template>
```

### Loading State

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]
const busy = ref(false)
</script>

<template>
    <Button :disabled="busy" @click="busy = true">Load members</Button>
    <DataTable :data="members" :columns="columns" row-key="id" :loading="busy">
        <template #loading>
            <Button @click="busy = false">Cancel loading</Button>
        </template>
    </DataTable>
</template>
```

Setting `loading` closes filters and pagination menus, suspends table interactions and shows a spinner. Use `#loading` to offer a cancel button while the table is busy.

## Sizes

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]
</script>

<template>
    <div class="grid min-w-0 gap-6">
        <DataTable :data="members" :columns="columns" row-key="id" size="sm" dense title="Compact" />
        <DataTable :data="members" :columns="columns" row-key="id" size="lg" title="Large" />
    </div>
</template>
```

`size` controls font size and vertical cell padding (`sm` -> `py-2`, `default` -> `py-3`, `lg` -> `py-4`); `dense` further compresses row height to `py-1.5`, orthogonal to `size`, and can be used independently or in combination.

### Stripe Control

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]
const striped = ref(true)
</script>

<template>
    <Button @click="striped = !striped">{{ striped ? 'Hide stripes' : 'Show stripes' }}</Button>
    <DataTable :data="members" :columns="columns" row-key="id" :striped="striped" />
</template>
```

`striped` defaults to `true`, applying `bg-brutal-muted/50` to even rows for alternating row colors. Set to `false` for a clean appearance or when using custom row backgrounds.

### Sticky Header

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const memberCount = 100
const members = Array.from({ length: memberCount }, (_, index) => ({
    id: index + 1,
    name: `Member ${index + 1}`,
}))
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'id', header: 'ID', accessorKey: 'id' },
    { id: 'name', header: 'Name', accessorKey: 'name' },
]
</script>

<template>
    <div class="max-h-64 overflow-auto">
        <DataTable :data="members" :columns="columns" row-key="id" sticky-header />
    </div>
</template>
```

When `stickyHeader` is enabled, the header stays at the top of the visible area while the page or an outer vertical scroll container moves. The header follows the body during horizontal scrolling; virtual rows keep their own vertical scroll area.

### Virtual Scrolling

Give each column a pixel width and use a stable `row-key` to track measurements. The table mounts visible rows and a buffer. Rows grow to fit wrapped text, larger fonts and expanded details. Virtual scrolling ignores `span-method`.

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const idWidth = 120
const nameWidth = 240
const memberCount = 100
const members = Array.from({ length: memberCount }, (_, index) => ({
    id: index + 1,
    name: `Member ${index + 1}`,
}))
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'id', header: 'ID', accessorKey: 'id', width: idWidth, fixed: 'left' },
    { id: 'name', header: 'Name', accessorKey: 'name', width: nameWidth },
]
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        :virtual-scroll="{ enabled: true, rowHeight: 'auto' }"
    />
</template>
```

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
| `align` | `'left' \| 'center' \| 'right'` | Headers and cells default to the start of the line. Explicit `left` and `right` values use physical sides. |
| `fixed` | `'left' \| 'right'` | Pin the column using measured widths. When space runs low, data columns scroll first, followed by the leading controls if needed. |
| `type` | `'default' \| 'expand'` | Show data by default. Use `expand` to render an expansion button in the cell. |
| `filterType` | `'text' \| 'select' \| 'multi-select' \| 'date-range'` | Filter type, displays corresponding filter popover in column header |
| `filterOptions` | `Array<{ label: string; value: string \| number }>` | Filter options, used for `select` and `multi-select` filters |

### DataTableColumnHeaderContext

Context object received by the `header` callback function, used to access the column's runtime state in functional headers.

| Field | Type | Description |
|------|------|------|
| `id` | `string` | Current column ID |
| `sortable` | `boolean` | Whether the current column is sortable |
| `direction` | `'asc' \| 'desc' \| null` | Current column sort direction (`null` means unsorted) |
| `accessorKey` | `string` | Current column's accessorKey (if any) |
| `align` | `'left' \| 'center' \| 'right'` | Current column's alignment |

### DataTableVirtualScroll

| Field | Type | Default | Description |
|------|------|--------|------|
| `enabled` | `boolean` | — | Whether to enable virtual scrolling |
| `rowHeight` | `number \| 'auto'` | `'auto'` | Rows adapt to measured content. A number sets the estimate and minimum height in pixels. Omitting this option or passing `'auto'` starts with an estimate of 48 pixels. |

### DataTableFilterState

| Field | Type | Description |
|------|------|------|
| `global` | `string` | Global filter keyword |
| `columns` | `Record<string, DataTableFilterValue>` | Column-level filter values indexed by column ID |

The `filter` event fires when the filter state changes. Writing back an equal state, including copied option arrays or date ranges, does not emit it again. Range boundaries accept date strings or `Date` values. Edits to the original array or date take effect when you submit the edited state again.

## Programmatic Control

Use `useTemplateRef` to access sorting, filtering, selection, pagination and row expansion. The external toolbar below shares state with the table.

```vue
<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: 'Yan Li', role: 'Admin' },
    { id: 2, name: 'Ning Lin', role: 'Editor' },
    { id: 3, name: 'Yu He', role: 'Admin' },
    { id: 4, name: 'Yue Zhou', role: 'Editor' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name' },
    { id: 'role', header: 'Role', accessorKey: 'role' },
]
const sizes = [2, 4]
const table = useTemplateRef('table')
const atEnd = computed((): boolean => {
    const page = table.value?.pagination
    return !page || page.pageIndex.value >= page.pageCount.value
})

function toggleFilter() {
    const filter = table.value?.filter
    filter?.setGlobalFilter(filter.filterState.value.global ? '' : 'Admin')
}
</script>

<template>
    <div class="mb-4 flex flex-wrap gap-2">
        <Button @click="table?.sort.toggleSort('name')">Sort by name</Button>
        <Button @click="toggleFilter">{{ table?.filter.filterState.value.global ? 'Clear filter' : 'Admins only' }}</Button>
        <Button @click="table?.selection.toggleAllRows()">{{ table?.selection.isAllSelected.value ? 'Deselect page' : 'Select page' }}</Button>
        <Button :disabled="atEnd" @click="table?.pagination.nextPage()">Next page</Button>
    </div>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        ref="table"
        :row-label="(member: (typeof members)[number]) => member.name"
        sortable
        filterable
        selectable
        paginated
        :default-page-size="sizes[0]"
        :page-size-options="sizes"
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

## Accessibility

The data area uses `role="grid"`. Filtering and pagination sit outside the grid. Standard, sticky-header and virtualized layouts share the same controls.

- When the header and body scroll separately, `Tab` can reach a scrollable body containing only text. If rows contain interactive controls, `Tab` goes directly to them. Focusing or opening a filter reveals the column name and button together when they fit. Wider columns keep the button in view.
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

A: Use pagination to limit the rows per page. For continuous browsing, try [virtual scrolling](#virtual-scrolling). Use `dense` to reduce vertical padding.
