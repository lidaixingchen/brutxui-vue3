---
"brutx-ui-vue": minor
---

DataTable 由父组件确认受控的每页条数。筛选状态支持等值回写，只在内容变化时发出 `filter`。

#### 破坏性变更 · DataTable 每页条数与行键

**影响范围**  传入 DataTable 的 `pageSize`、用可写 ref 或 computed 调用 `useDataTablePagination()`，以及用 getter 为 `useDataTableSelection()` 提供响应式行键配置的调用方。

**变更原因**  用父组件或可写来源确认的条数统一行切片、总页数和页尺寸选择器。选择组合式函数按明确的类型区分配置来源和逐行取键函数。

**迁移步骤**

升级前，组件可以把 `page-size` 当作初始条数，并在之后自行切换：

```vue
<DataTable :data="rows" :columns="columns" row-key="id" paginated :page-size="20" />
```

升级后，使用 `default-page-size` 设置非受控分页的初始条数：

```vue
<DataTable :data="rows" :columns="columns" row-key="id" paginated :default-page-size="20" />
```

需要由父组件控制时使用 `v-model:page-size`。自定义接受逻辑时，可改为绑定 `:page-size` 并在 `@update:pageSize` 中确认请求。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { DataTable, type DataTableColumn } from 'brutx-ui-vue'

const rows = [{ id: 'u1', name: '张三' }]
const columns: DataTableColumn<(typeof rows)[number]>[] = [
  { id: 'name', header: '姓名', accessorKey: 'name' },
]
const pageSize = ref(20)
</script>

<template>
  <DataTable :data="rows" :columns="columns" row-key="id" paginated v-model:page-size="pageSize" />
</template>
```

`page-size-change` 仍承载用户在选择器中请求的值。程序化调用 `pagination.setPageSize()` 通过 `update:pageSize` 请求更新；`useDataTablePagination()` 收到可写 ref 或 computed 时，以 setter 写完后读到的值为准。若父组件不接受请求，受控条数保持原值。

升级前，直接使用选择组合式函数时可传入无参 getter：

```ts
import { ref } from 'vue'
import { useDataTableSelection } from 'brutx-ui-vue'

type Row = { id: string; code: string }
const rows = ref<Row[]>([{ id: 'u1', code: 'A01' }])
const keyField = ref<keyof Row>('id')

const selection = useDataTableSelection({
  selectable: true,
  rowKey: () => keyField.value,
  displayData: rows,
  data: rows,
})
```

升级后，若配置由响应式状态推导，使用 computed。已有单独的字段 ref 时也可用它直接传入：

```ts
import { computed, ref } from 'vue'
import { useDataTableSelection } from 'brutx-ui-vue'

type Row = { id: string; code: string }
const rows = ref<Row[]>([{ id: 'u1', code: 'A01' }])
const keyField = ref<keyof Row>('id')

const selection = useDataTableSelection({
  selectable: true,
  rowKey: computed(() => keyField.value),
  displayData: rows,
  data: rows,
})
```

直接传入的函数按行取键，例如 `rowKey: (row) => row.id`。DataTable 组件仍支持字段名和逐行取键函数。

**自动迁移可行性**  可搜索 `page-size` 和 `rowKey`。需判断页尺寸由谁管理，以及函数是配置 getter 还是取键函数。明确只用初始条数的调用可批量改名。
