# 仪表盘与数据区块

## DataTable

在仪表盘中用 [DataTable](../components/data.md#datatable) 展示带搜索、排序和分页的数据。用列的 `header` 与 `accessorKey` 指定标题和取值字段。

```vue
<DataTable
  title="用户列表"
  :columns="[{ id: 'name', header: '姓名', accessorKey: 'name' }, { id: 'email', header: '邮箱', accessorKey: 'email' }]"
  :data="[{ id: 1, name: '张三', email: 'zhang@example.com' }]"
  row-key="id"
  filterable
  sortable
  paginated
  row-clickable
  @row-click="handleRowClick"
  @page-size-change="handlePageSizeRequest"
/>
```

内部管理的初始每页行数为 10，可通过 `default-page-size` 设置。父组件可用 `v-model:page-size` 控制，或结合 `:page-size` 与 `@update:page-size` 确认请求。`page-size-change` 报告用户在分页控件中选择的请求值。

## StepperSection

```vue
<StepperSection
  title="如何开始"
  :steps="[{ title: '注册', description: '创建账号' }, { title: '选择方案' }]"
  v-model="currentStep"
  @step-click="handleStepClick"
/>
```

- `title`: `string`
- `steps`: `StepperStepItem[]` — `{ title: string; description?: string }[]`
- `modelValue`: `number` — v-model，当前激活步骤索引，默认 `0`
- Events: `stepClick(index)`
- Slots: `header`, `default` (步骤内容区域), `footer`
