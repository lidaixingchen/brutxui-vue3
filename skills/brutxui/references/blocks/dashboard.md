# 仪表盘与数据区块

## 搜索、排序和分页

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

## 分步引导

用 [Stepper](../components/layout.md#stepper) 表示进度。业务页面提供标题、每一步的内容和继续条件。下面的页面只允许用户完成当前步骤后继续，`current` 从零开始。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { Stepper } from 'brutx-ui-vue/stepper'

defineProps<{ canContinue: boolean }>()
const steps = [
  { id: 'account', title: '创建账号' },
  { id: 'plan', title: '选择方案' },
]
const current = ref(0)
</script>

<template>
  <h2>开通服务</h2>
  <Stepper v-model="current" :steps="steps" :clickable="false" />
  <slot :step="steps[current]?.id" />
  <Button v-if="current < steps.length - 1" type="button" :disabled="!canContinue" v-on="{ click: () => current++ }">
    下一步
  </Button>
</template>
```

需要跨步骤收集字段和校验时，参考 [FormWizard](../components/form.md#formwizard-多步骤表单)。
