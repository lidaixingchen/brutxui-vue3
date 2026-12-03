---
"brutx-ui-vue": minor
---

DataTable 的 `pageSize` 现在是受控值，支持 `v-model:page-size`。父组件确认的条数决定行切片、总页数和选择器。原来只用 `pageSize` 设置初始值的用法请迁移到 `defaultPageSize`。`page-size-change` 仍承载用户选择的请求值，程序化调用 `pagination.setPageSize` 通过 `update:pageSize` 请求更新。

`useDataTablePagination` 使用可写 ref 或 computed 的实际回写值。`useDataTableSelection` 直接接收字段名或取键函数，响应式配置请将 getter 包装为 computed ref。筛选状态支持等值回写，只在内容变化时发出 `filter`。
