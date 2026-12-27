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
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
]
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        title="团队成员"
        description="查看成员姓名和角色。"
    />
</template>
```

### 标题与描述

通过 `title` 和 `description` 展示表格说明。长中文内容按自然断行位置换行，连续长英文也会按需断行，完整文案保持在表格宽度内。宽表格的横向滚动仍在表体区域内进行。

### 启用排序

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role', sortable: false },
]
</script>

<template>
    <DataTable :data="members" :columns="columns" row-key="id" sortable />
</template>
```

通过 `sortable` 属性启用排序，在列定义中设置 `sortable: false` 可禁用特定列的排序。点击表头可在升序 / 降序 / 默认 之间切换。

排序基于筛选后的当前列数据。如果列中有有效数字或 `Date`，可解析为数字或日期的字符串会与它们一起按数值或时间戳排序，其他值按自然文本顺序排在后面。纯文本列使用自然顺序，例如 `Item2` 排在 `Item10` 前。

排序取值为 `null`、`undefined` 或 `NaN` 的行在升序、降序时均排在末尾。使用 `accessorFn` 时会保留函数返回的 `undefined`。使用 `accessorKey` 时，缺失字段或值为 `undefined` 的字段按空字符串排序。比较键相等的行保持输入顺序。

隐藏当前排序列或关闭其排序时，表格按筛选后的原始顺序分页。重新启用并显示该列后，会恢复先前的排序方向。

### 启用筛选

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
]
</script>

<template>
    <DataTable
        :data="members"
        :columns="columns"
        row-key="id"
        filterable
        filter-placeholder="搜索姓名或角色"
    />
</template>
```

启用 `filterable` 后，表格上方会显示全局搜索输入框，对所有可见列进行模糊匹配。

### 启用选择

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
]

function exportMembers(format: 'csv' | 'json', selected: typeof members = []) {
    if (format !== 'csv') return
    const rows = [['姓名', '角色'], ...selected.map(row => [row.name, row.role])]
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

启用 `selectable` 后，表头复选框控制当前页。关闭分页后，它控制当前筛选结果或全部数据。切换页码和筛选条件会保留已选记录。底部显示选中总数和清空按钮。监听 `@export` 后，导出按钮会把格式和全部已选记录传给处理函数。示例将固定的成员数据下载为 UTF-8 CSV。

### 启用分页

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
    { id: 3, name: '何雨', role: '管理员' },
    { id: 4, name: '周越', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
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

分页器包含首页、上一页、下一页、末页按钮，以及每页条数选择器。翻页箭头和折叠行的展开箭头跟随表格的排版方向。键盘翻页到达边界后，焦点会移到可用的反向翻页按钮。

用 `default-page-size` 设置表格内部分页的初始条数。父组件可用 `v-model:page-size="pageSize"`，或绑定 `:page-size` 并监听 `@update:page-size`。选择器、数据切片与总页数均使用父组件确认的条数。父组件拒绝新条数时，表格保留当前页。确认的条数变化后回到第一页。调用 `pagination.setPageSize` 传入当前条数也会回到第一页。

如果旧用法仅通过固定的 `:page-size` 初始化内部条数，请改为 `:default-page-size`。

### 列筛选

开启 `filterable`，再为需要筛选的列指定 `filterType`。筛选生效时，表头图标高亮，按钮的辅助说明也会提示当前状态。支持文本搜索、单选（Select）、多选（Multi-Select）以及日期范围（Date Range）筛选。

隐藏或移除列会清除该列的筛选条件，其他可见列的条件继续保留。

`date-range` 筛选会将单元格中的 `YYYY-MM-DD` 字符串按本地日期解析，并把结束日期包含到当天 `23:59:59.999`。完整 datetime 字符串仍按浏览器原生 `Date` / ISO datetime 语义解析；如果数据需要跨时区一致，建议存储为 `Date`、时间戳，或带时区偏移的完整 ISO 字符串。

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员', status: '活跃', joined: '2026-01-15' },
    { id: 2, name: '林宁', role: '编辑', status: '离开', joined: '2026-02-15' },
    { id: 3, name: '何雨', role: '管理员', status: '活跃', joined: '2026-03-15' },
    { id: 4, name: '周越', role: '编辑', status: '离开', joined: '2026-04-15' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name', filterType: 'text' },
    {
        id: 'role', header: '角色', accessorKey: 'role',
        filterType: 'select',
        filterOptions: ['管理员', '编辑'].map(value => ({ label: value, value })),
    },
    {
        id: 'status', header: '状态', accessorKey: 'status',
        filterType: 'multi-select',
        filterOptions: ['活跃', '离开'].map(value => ({ label: value, value })),
    },
    { id: 'joined', header: '入职日期', accessorKey: 'joined', filterType: 'date-range' },
]
</script>

<template>
    <DataTable :data="members" :columns="columns" row-key="id" filterable />
</template>
```

### 自定义单元格

```vue
<script setup lang="ts">
import { h } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    {
        id: 'role', header: '角色', accessorKey: 'role',
        cell: ({ row }) => h(Badge, {
            variant: row.role === '管理员' ? 'primary' : 'secondary',
        }, () => row.role),
    },
]
</script>

<template>
    <DataTable :data="members" :columns="columns" row-key="id" />
</template>
```

通过 `cell` 函数可自定义单元格渲染，支持返回 VNode 或字符串。也可使用具名插槽 `#cell-{columnId}` 进行渲染。

### 使用插槽

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Badge } from 'brutx-ui-vue/badge'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员', status: '活跃', joined: '2026-01-15' },
    { id: 2, name: '林宁', role: '编辑', status: '离开', joined: '2026-02-15' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'status', header: '状态', accessorKey: 'status' },
]
const empty = ref(false)
</script>

<template>
    <DataTable :data="empty ? [] : members" :columns="columns" row-key="id">
        <template #toolbar>
            <Button @click="empty = !empty">
                {{ empty ? '恢复成员' : '清空列表' }}
            </Button>
        </template>
        <template #cell-status="{ row }">
            <Badge :variant="row.status === '活跃' ? 'success' : 'accent'">
                {{ row.status }}
            </Badge>
        </template>
        <template #empty>
            <p>列表已清空。使用“恢复成员”重新显示。</p>
        </template>
    </DataTable>
</template>
```

### 加载状态

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
]
const busy = ref(false)
</script>

<template>
    <Button :disabled="busy" @click="busy = true">加载成员</Button>
    <DataTable :data="members" :columns="columns" row-key="id" :loading="busy">
        <template #loading>
            <Button @click="busy = false">取消加载</Button>
        </template>
    </DataTable>
</template>
```

`loading` 开启时，表格关闭筛选弹层与分页菜单，暂停表格内的交互。默认显示加载指示器。需要允许取消操作时，在 `#loading` 中放置取消按钮。

## 尺寸

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
]
</script>

<template>
    <div class="grid min-w-0 gap-6">
        <DataTable :data="members" :columns="columns" row-key="id" size="sm" dense title="紧凑" />
        <DataTable :data="members" :columns="columns" row-key="id" size="lg" title="大号" />
    </div>
</template>
```

`size` 控制字体大小与单元格纵向 padding（`sm` → `py-2`、`default` → `py-3`、`lg` → `py-4`）；`dense` 进一步压缩行高至 `py-1.5`，与 `size` 正交，可单独或组合使用。

### 条纹控制

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
]
const striped = ref(true)
</script>

<template>
    <Button @click="striped = !striped">{{ striped ? '隐藏条纹' : '显示条纹' }}</Button>
    <DataTable :data="members" :columns="columns" row-key="id" :striped="striped" />
</template>
```

`striped` 默认 `true`，偶数行应用 `bg-brutal-muted/50` 形成奇偶交替。若需要纯净外观或配合自定义行背景，可设为 `false`。

### 粘性表头

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const memberCount = 100
const members = Array.from({ length: memberCount }, (_, index) => ({
    id: index + 1,
    name: `成员 ${index + 1}`,
}))
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'id', header: '编号', accessorKey: 'id' },
    { id: 'name', header: '姓名', accessorKey: 'name' },
]
</script>

<template>
    <div class="max-h-64 overflow-auto">
        <DataTable :data="members" :columns="columns" row-key="id" sticky-header />
    </div>
</template>
```

启用 `stickyHeader` 后，表头会在页面或外层垂直滚动容器滚动时停留在可视区域顶部。表头与表格主体保持横向滚动同步；虚拟滚动仍由其行滚动区域负责纵向滚动。

### 虚拟滚动

为每一列指定像素宽度，并用稳定的 `row-key` 关联数据与行高。表格按可见范围和预渲染缓冲区挂载行。换行、放大字号或展开详情时，行高随内容增长。虚拟滚动会忽略 `span-method`。

```vue
<script setup lang="ts">
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const idWidth = 120
const nameWidth = 240
const memberCount = 100
const members = Array.from({ length: memberCount }, (_, index) => ({
    id: index + 1,
    name: `成员 ${index + 1}`,
}))
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'id', header: '编号', accessorKey: 'id', width: idWidth, fixed: 'left' },
    { id: 'name', header: '姓名', accessorKey: 'name', width: nameWidth },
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
| `align` | `'left' \| 'center' \| 'right'` | 默认随阅读方向对齐到行首。指定 `left` 或 `right` 时固定到对应一侧。 |
| `fixed` | `'left' \| 'right'` | 按实测宽度固定到左侧或右侧。空间不足时先解除数据列固定，再按需解除行首操作列固定。 |
| `type` | `'default' \| 'expand'` | 默认显示数据。`expand` 在单元格内显示展开按钮。 |
| `filterType` | `'text' \| 'select' \| 'multi-select' \| 'date-range'` | 筛选类型，开启后表头会显示对应筛选 Popover |
| `filterOptions` | `Array<{ label: string; value: string \| number }>` | 筛选可选项，供 `select` 和 `multi-select` 筛选使用 |

### DataTableColumnHeaderContext

`header` 回调函数接收的上下文对象，用于在函数式表头中获取列的运行时状态。

| 字段 | 类型 | 说明 |
|------|------|------|
| `id` | `string` | 当前列的 ID |
| `sortable` | `boolean` | 当前列是否可排序 |
| `direction` | `'asc' \| 'desc' \| null` | 当前列的排序方向（`null` 表示未排序） |
| `accessorKey` | `string` | 当前列的 accessorKey（如果有） |
| `align` | `'left' \| 'center' \| 'right'` | 当前列的对齐方式 |

### DataTableVirtualScroll

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `enabled` | `boolean` | — | 是否启用虚拟滚动 |
| `rowHeight` | `number \| 'auto'` | `'auto'` | 实测内容高度。传入数字时按像素设置预估高度和最小行高。省略或传入 `'auto'` 时以 48 像素开始估算。 |

### DataTableFilterState

| 字段 | 类型 | 说明 |
|------|------|------|
| `global` | `string` | 全局筛选关键字 |
| `columns` | `Record<string, DataTableFilterValue>` | 按列 ID 索引的列级筛选值 |

筛选状态变化时发出 `filter`。回写内容等值的状态时保持当前状态，包括复制的选项数组和日期范围。日期范围的边界支持日期字符串或 `Date`。修改原来的数组或日期后，再次提交筛选状态才会生效。

## 程序化控制

用 `useTemplateRef` 获取表格实例，访问排序、筛选、选择、分页和行展开五组状态与方法。下面的外部工具栏和表格共用同一份状态。

```vue
<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue/data-table'

const members = [
    { id: 1, name: '李妍', role: '管理员' },
    { id: 2, name: '林宁', role: '编辑' },
    { id: 3, name: '何雨', role: '管理员' },
    { id: 4, name: '周越', role: '编辑' },
]
const columns: DataTableColumn<(typeof members)[number]>[] = [
    { id: 'name', header: '姓名', accessorKey: 'name' },
    { id: 'role', header: '角色', accessorKey: 'role' },
]
const sizes = [2, 4]
const table = useTemplateRef('table')
const atEnd = computed((): boolean => {
    const page = table.value?.pagination
    return !page || page.pageIndex.value >= page.pageCount.value
})

function toggleFilter() {
    const filter = table.value?.filter
    filter?.setGlobalFilter(filter.filterState.value.global ? '' : '管理员')
}
</script>

<template>
    <div class="mb-4 flex flex-wrap gap-2">
        <Button @click="table?.sort.toggleSort('name')">切换姓名排序</Button>
        <Button @click="toggleFilter">{{ table?.filter.filterState.value.global ? '清除筛选' : '只看管理员' }}</Button>
        <Button @click="table?.selection.toggleAllRows()">{{ table?.selection.isAllSelected.value ? '取消本页全选' : '全选本页' }}</Button>
        <Button :disabled="atEnd" @click="table?.pagination.nextPage()">下一页</Button>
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

## 可访问性

表格通过 `role="grid"` 标识数据区，筛选框与分页导航各自独立。常规、吸顶和虚拟滚动布局共用以下操作。

- 表头和表体各自滚动时，`Tab` 可进入有溢出的纯文本表体。行内有可操作控件时，`Tab` 直接进入控件。聚焦或打开列筛选时，表格优先露出完整列名和按钮，列宽超过可用空间时保留按钮可见。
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

A: 先用分页控制每页行数。长列表连续浏览时，可启用[虚拟滚动](#虚拟滚动)。设置 `dense` 可压缩单元格的纵向留白。
