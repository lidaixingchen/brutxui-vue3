---
title: DataTable 数据表格
description: 新粗野主义风格的数据表格组件，支持排序、筛选、选择、分页和虚拟滚动。
---

# DataTable 数据表格

新粗野主义风格的数据表格组件，提供完整的排序、筛选、多选、分页和虚拟滚动功能。支持泛型数据源，通过 `columns` 配置驱动的列定义实现灵活的数据展示。

## 预览

<ComponentPreview>
    <DataTableDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="data-table" />

## 用法

### 基础用法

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
        header: '姓名',
        accessorKey: 'name',
        sortable: true,
    },
    {
        id: 'email',
        header: '邮箱',
        accessorKey: 'email',
        sortable: true,
    },
    {
        id: 'role',
        header: '角色',
        accessorKey: 'role',
    },
    {
        id: 'status',
        header: '状态',
        accessorKey: 'status',
        align: 'center',
    },
]

const data = ref<User[]>([
    { id: 1, name: '张三', email: 'zhangsan@example.com', role: '管理员', status: '活跃' },
    { id: 2, name: '李四', email: 'lisi@example.com', role: '编辑', status: '活跃' },
    { id: 3, name: '王五', email: 'wangwu@example.com', role: '访客', status: '未激活' },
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

### 标题与描述

通过 `title` 和 `description` 展示表格说明。长中文内容按自然断行位置换行，连续长英文也会按需断行，完整文案保持在表格宽度内。宽表格的横向滚动仍在表体区域内进行。

### 启用排序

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

通过 `sortable` 属性启用排序，在列定义中设置 `sortable: false` 可禁用特定列的排序。点击表头可在升序 / 降序 / 默认 之间切换。

排序基于筛选后的当前列数据。如果列中有有效数字或 `Date`，可解析为数字或日期的字符串会与它们一起按数值或时间戳排序，其他值按自然文本顺序排在后面。纯文本列使用自然顺序，例如 `Item2` 排在 `Item10` 前。

排序取值为 `null`、`undefined` 或 `NaN` 的行在升序、降序时均排在末尾。使用 `accessorFn` 时会保留函数返回的 `undefined`。使用 `accessorKey` 时，缺失字段或值为 `undefined` 的字段按空字符串排序。比较键相等的行保持输入顺序。

隐藏当前排序列或关闭其排序时，表格按筛选后的原始顺序分页。重新启用并显示该列后，会恢复先前的排序方向。

### 启用筛选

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

启用 `filterable` 后，表格上方会显示全局搜索输入框，对所有可见列进行模糊匹配。

### 启用选择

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

启用 `selectable` 后，每行左侧会显示复选框，表头复选框支持全选 / 取消全选。选中行后底部会显示已选行数，并可导出 CSV。

### 启用分页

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

分页器包含首页、上一页、下一页、末页按钮，以及每页条数选择器。翻页箭头和折叠行的展开箭头跟随表格的排版方向。键盘翻页到达边界后，焦点会移到可用的反向翻页按钮。

用 `default-page-size` 设置表格内部分页的初始条数。父组件可用 `v-model:page-size="pageSize"`，或绑定 `:page-size` 并监听 `@update:page-size`。选择器、数据切片与总页数均使用父组件确认的条数。父组件拒绝新条数时，表格保留当前页。确认的条数变化后回到第一页。调用 `pagination.setPageSize` 传入当前条数也会回到第一页。

如果旧用法仅通过固定的 `:page-size` 初始化内部条数，请改为 `:default-page-size`。

### 列筛选

支持在每一列头部添加 Popover 筛选器。支持文本搜索、单选（Select）、多选（Multi-Select）以及日期范围（Date Range）筛选。

隐藏或移除列会清除该列的筛选条件，其他可见列的条件继续保留。

`date-range` 筛选会将单元格中的 `YYYY-MM-DD` 字符串按本地日期解析，并把结束日期包含到当天 `23:59:59.999`。完整 datetime 字符串仍按浏览器原生 `Date` / ISO datetime 语义解析；如果数据需要跨时区一致，建议存储为 `Date`、时间戳，或带时区偏移的完整 ISO 字符串。

```vue
<script setup lang="ts">
const columns = [
    { id: 'name', header: '姓名', accessorKey: 'name', filterType: 'text' },
    {
        id: 'role',
        header: '角色',
        accessorKey: 'role',
        filterType: 'select',
        filterOptions: [
            { label: '管理员', value: '管理员' },
            { label: '编辑', value: '编辑' }
        ]
    },
    {
        id: 'status',
        header: '状态',
        accessorKey: 'status',
        filterType: 'multi-select',
        filterOptions: [
            { label: '活跃', value: '活跃' },
            { label: '未激活', value: '未激活' }
        ]
    },
    {
        id: 'date',
        header: '入职日期',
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

### 自定义单元格

```vue
<script setup lang="ts">
import { h } from 'vue'
import { Badge } from 'brutx-ui-vue'
import type { DataTableColumn } from 'brutx-ui-vue'

const columns: DataTableColumn<User>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    {
        id: 'status',
        header: '状态',
        accessorKey: 'status',
        cell: ({ value }) => {
            return h(Badge, { variant: value === '活跃' ? 'success' : 'danger' }, () => String(value))
        },
    },
]
</script>
```

通过 `cell` 函数可自定义单元格渲染，支持返回 VNode 或字符串。也可使用具名插槽 `#cell-{columnId}` 进行渲染。

### 使用插槽

```vue
<template>
    <DataTable
        :data="data"
        :columns="columns"
        row-key="id"
    >
        <template #cell-status="{ row, value }">
            <Badge :variant="value === '活跃' ? 'success' : 'danger'">
                {{ value }}
            </Badge>
        </template>

        <template #toolbar>
            <Button variant="primary" size="sm">
                添加用户
            </Button>
        </template>

        <template #empty>
            <div class="text-center py-8">
                <p class="text-lg font-bold">暂无数据</p>
                <p class="text-sm text-brutal-fg/60">点击上方按钮添加第一条记录</p>
            </div>
        </template>
    </DataTable>
</template>
```

### 加载状态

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

设置 `loading` 为 `true` 时，表格上方会显示旋转加载动画遮罩。也可通过 `loading` 具名插槽自定义加载态内容。

## 尺寸

```vue
<template>
    <!-- 小尺寸 + 紧凑密度，适合信息密集型表格 -->
    <DataTable
        :data="data"
        :columns="columns"
        :sortable="true"
        size="sm"
        :dense="true"
        row-key="id"
    />

    <!-- 大尺寸，适合展示型表格 -->
    <DataTable
        :data="data"
        :columns="columns"
        size="lg"
        row-key="id"
    />
</template>
```

`size` 控制字体大小与单元格纵向 padding（`sm` → `py-2`、`default` → `py-3`、`lg` → `py-4`）；`dense` 进一步压缩行高至 `py-1.5`，与 `size` 正交，可单独或组合使用。

### 条纹控制

```vue
<template>
    <!-- 默认开启条纹（偶数行 bg-brutal-muted/50） -->
    <DataTable
        :data="data"
        :columns="columns"
        row-key="id"
    />

    <!-- 显式关闭条纹 -->
    <DataTable
        :data="data"
        :columns="columns"
        :striped="false"
        row-key="id"
    />
</template>
```

`striped` 默认 `true`，偶数行应用 `bg-brutal-muted/50` 形成奇偶交替。若需要纯净外观或配合自定义行背景，可设为 `false`。

### 粘性表头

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

启用 `stickyHeader` 后，表头会在页面或外层垂直滚动容器滚动时停留在可视区域顶部。表头与表格主体保持横向滚动同步；虚拟滚动仍由其行滚动区域负责纵向滚动。

## 数据类型

### DataTableColumn

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 列唯一标识，必填 |
| `header` | `string \| ((ctx: DataTableColumnHeaderContext) => string)` | 列标题，必填；函数形式接收 `DataTableColumnHeaderContext` 上下文 |
| `accessorKey` | `keyof T & string` | 通过 key 访问行数据字段 |
| `accessorFn` | `(row: T) => unknown` | 通过函数访问行数据值 |
| `cell` | `(props: { row: T; value: unknown }) => VNode \| string` | 自定义单元格渲染 |
| `sortable` | `boolean` | 是否可排序，默认 `true` |
| `hidden` | `boolean` | 是否隐藏 |
| `width` | `number \| 'auto'` | 列宽度 |
| `minWidth` | `number` | 最小宽度 |
| `maxWidth` | `number` | 最大宽度 |
| `align` | `'left' \| 'center' \| 'right'` | 对齐方式 |
| `filterType` | `'text' \| 'select' \| 'multi-select' \| 'date-range'` | 筛选类型，开启后表头会显示对应筛选 Popover |
| `filterOptions` | `Array<{ label: string; value: any }>` | 筛选可选项，供 `select` 和 `multi-select` 筛选使用 |

### DataTableColumnHeaderContext

`header` 回调函数接收的上下文对象，用于在函数式表头中获取列的运行时状态。

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 当前列的 ID |
| `sortable` | `boolean` | 当前列是否可排序 |
| `direction` | `'asc' \| 'desc' \| null` | 当前列的排序方向（`null` 表示未排序） |
| `accessorKey` | `PropertyKey` | 当前列的 accessorKey（如果有） |
| `align` | `'left' \| 'center' \| 'right'` | 当前列的对齐方式 |

### DataTableVirtualScroll

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `enabled` | `boolean` | — | 是否启用虚拟滚动 |
| `rowHeight` | `number \| 'auto'` | `48` | 每行预估高度（像素），`'auto'` 为根据 DOM 自动测量动态高度（要求所有列必须显式配置宽度） |

### DataTableFilterState

| 字段 | 类型 | 说明 |
|------|------|------|
| `global` | `string` | 全局筛选关键字 |
| `columns` | `Record<string, DataTableFilterValue>` | 按列 ID 索引的列级筛选值 |

筛选状态变化时发出 `filter`。回写内容等值的状态时保持当前状态，包括复制的选项数组和日期范围。日期范围的边界支持日期字符串或 `Date`。修改原来的数组或日期后，再次提交筛选状态才会生效。

## 程序化控制

DataTable 通过 `defineExpose` 暴露了排序、筛选、选择、分页四组方法与状态，可通过组件 `ref` 在父组件中直接调用，实现"工具栏外置"、"外部按钮触发排序"、"批量操作按钮"等场景。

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
    { id: 'name', header: '姓名', accessorKey: 'name', sortable: true },
    { id: 'email', header: '邮箱', accessorKey: 'email' },
    { id: 'role', header: '角色', accessorKey: 'role' },
    { id: 'status', header: '状态', accessorKey: 'status' },
]

const data: User[] = [
    { id: 1, name: '张三', email: 'zhangsan@example.com', role: '管理员', status: '活跃' },
    { id: 2, name: '李四', email: 'lisi@example.com', role: '编辑', status: '未激活' },
    { id: 3, name: '王五', email: 'wangwu@example.com', role: '访客', status: '活跃' },
]

// 程序化触发按 name 升序
function sortByNameAsc() {
    tableRef.value?.sort.toggleSort('name')
}

// 程序化设置全局筛选关键字
function filterByAdmin() {
    tableRef.value?.filter.setGlobalFilter('管理员')
}

// 全选当前页
function selectAll() {
    tableRef.value?.selection.toggleAllRows()
}

// 跳转到下一页
function goNextPage() {
    tableRef.value?.pagination.nextPage()
}
</script>

<template>
    <div class="flex flex-wrap items-center gap-2 mb-4">
        <Button variant="primary" size="sm" @click="sortByNameAsc">按姓名排序</Button>
        <Button variant="default" size="sm" @click="filterByAdmin">筛选"管理员"</Button>
        <Button variant="default" size="sm" @click="selectAll">全选当前页</Button>
        <Button variant="default" size="sm" @click="goNextPage">下一页</Button>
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

### 暴露成员

通过组件 ref 可使用排序、筛选、选择、分页和行展开命名空间及其状态，完整成员清单见下方 API 参考。程序化修改排序或选择时，不发出 `sort` 或 `select`。筛选状态变化会发出 `filter`。分页方法不发出 `page-change` 或 `page-size-change`，其中 `pagination.setPageSize` 会发出 `update:pageSize`。`expand.toggleRow` 会发出 `expand-change`。

直接调用 `useDataTableSelection` 时，`rowKey` 接收字段名或逐行取键函数。响应式配置使用 ref 或 computed ref。原先使用的配置 getter，例如 `rowKey: () => field.value`，可迁移为 `rowKey: computed(() => field.value)`。

## API 参考

<span id="暴露的-api"></span>
<span id="sort"></span>
<span id="filter"></span>
<span id="selection"></span>
<span id="pagination"></span>
<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="data-table" />

## DataTableColumn 类型

### DataTableColumn 属性

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `id` | `string` | —（必填） | 列唯一标识 |
| `header` | `string \| ((ctx) => string)` | —（必填） | 列头文本或渲染函数 |
| `accessorKey` | `keyof T & string` | — | 数据字段键 |
| `accessorFn` | `(row: T) => unknown` | — | 自定义取值函数 |
| `cell` | `(props) => VNode \| string` | — | 自定义单元格渲染函数 |
| `sortable` | `boolean` | — | 该列是否可排序 |
| `hidden` | `boolean` | — | 是否隐藏该列 |
| `width` | `number \| 'auto'` | — | 列宽 |
| `minWidth` | `number` | — | 最小列宽 |
| `maxWidth` | `number` | — | 最大列宽 |
| `align` | `'left' \| 'center' \| 'right'` | 行首 | 表头和单元格默认按阅读方向对齐到行首。指定 `left` 或 `right` 时固定在对应一侧，`center` 表示居中。 |
| `fixed` | `'left' \| 'right'` | — | 将列固定在指定的左边或右边，展开和选择列始终贴靠行首。偏移量按实际列宽计算，需要稳定宽度时可设置 `width`。 |
| `type` | `'default' \| 'expand'` | `'default'` | 列类型（`expand` 为展开列） |

## 可访问性

表格通过 `role="grid"` 标识数据区，筛选框与分页导航各自独立。常规、吸顶和虚拟滚动布局共用以下操作。

- 用 `Tab` 到达表头或其他控件。表头或单元格获得焦点后，方向键按行列移动，`Home` 和 `End` 到达本行首尾。按住 `Ctrl` 或 `Command` 再按 `Home` 或 `End` 可到达整个网格的首尾。
- 在可排序的表头按 `Enter` 或空格键切换排序，`aria-sort` 标明当前方向。单元格中的输入框和按钮保留自己的键盘操作。
- 为可编辑数据配置稳定的 `row-key`。编辑值触发排序时，只要该行仍在当前结果中，表格会把焦点和选区保留在该行的编辑控件上。使用 `Tab` 进入单元格控件时，表格会横向滚动，让控件避开固定列。
- 全选控件会说明操作作用于当前页、筛选结果还是全部数据。行复选框和展开按钮优先使用 `row-label` 返回的名称，留空时使用 `row-key` 对应的值。例如，用户表可传入 `:row-label="user => user.name"`。选中状态通过 `aria-selected` 标记。

## 常见问题

**Q: 为什么设置了 `selectable` 但选中状态没有生效？**

A: 请确保正确设置了 `row-key` 属性。`row-key` 用于标识每一行的唯一性，选择功能依赖它来追踪选中行。如果没有提供 `row-key`，选择功能将无法正常工作。建议使用数据中具有唯一性的字段，如 `id`。

**Q: 同时启用排序、筛选和分页时，它们之间的执行顺序是什么？**

A: 组件内部按"筛选 → 排序 → 分页"的顺序处理数据。即先根据筛选条件过滤数据，再对过滤后的结果进行排序，最后进行分页。如果同时使用了程序化 API（如 `setGlobalFilter` 和 `toggleSort`），也会遵循相同的处理顺序。

**Q: 数据量很大时如何优化表格性能？**

A: 当数据量超过数百行时，建议启用虚拟滚动功能。通过配置 `:virtual-scroll="{ enabled: true }"` 属性，表格将只渲染可视区域内的行，大幅减少 DOM 节点数量。同时可以设置 `:dense="true"` 来压缩行高，进一步提升可视区域内的信息密度。
