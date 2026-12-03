---
"brutx-ui-vue": minor
---

修复 Toast 的离场结算和同类提示合并，统一队列的资源释放方式。

#### 破坏性变更 · Toast 工厂与自定义展示

**影响范围**  手动调用 `createToast(isFallback, options)`、调用 `clearAllTimers()`，以及自行渲染 `ToastContainer` 列表的调用方。

**变更原因**  队列随所属 Vue 作用域释放。合并同类提示时沿用同一个展示节点并重启倒计时，由当前展示轮次负责结算离场。关闭动效停用时直接结算。

**迁移步骤**

升级前，在组件 setup 中创建队列时传入前置布尔参数：

```ts
import { createToast } from 'brutx-ui-vue'

const toast = createToast(false, { grouping: true })
toast.clearAllTimers()
```

升级后，在组件 setup 或 Vue effect scope 中只传选项：

```ts
import { createToast } from 'brutx-ui-vue'

const toast = createToast({ grouping: true })
```

移除空操作 `clearAllTimers()`。要主动清空队列时使用 `toast.clearToasts()`。过去传 `true` 来让队列跨组件存活的应用，在入口用 `app.use(BrutxUIPlugin, { toast: { grouping: true } })` 建立应用级队列，组件内用 `useToast()` 访问；应用卸载时队列随之释放。如果要在组件子树内共享队列，在祖先 setup 使用 `provideToast({ grouping: true })`。

升级前，自定义容器从 `useToast()` 读取队列并按队列 ID 删除：

```vue
<script setup>
import { Toast, ToastContainer, useToast } from 'brutx-ui-vue'

const { toasts, removeToast } = useToast()
</script>

<template>
  <ToastContainer>
    <Toast
      v-for="toast in toasts"
      :key="toast.id"
      :title="toast.title"
      :description="toast.description"
      :variant="toast.variant"
      :size="toast.size"
      :duration="toast.duration"
      :count="toast.count"
      @close="removeToast(toast.id)"
    />
  </ToastContainer>
</template>
```

升级后，从默认作用域插槽读取渲染列表：

```vue
<script setup>
import { Toast, ToastContainer } from 'brutx-ui-vue'
</script>

<template>
  <ToastContainer v-slot="{ toasts }">
    <Toast
      v-for="{ toast, key, revision, close } in toasts"
      :key="key"
      :title="toast.title"
      :description="toast.description"
      :variant="toast.variant"
      :size="toast.size"
      :duration="toast.duration"
      :count="toast.count"
      :presentation-revision="revision"
      @close="close"
    />
  </ToastContainer>
</template>
```

有包装节点时，把 `key` 放在每项的最外层节点。合并时保留 `key` 并重启展示，上一轮的 `close` 随轮次更新失效。离场时焦点让给其他提示，满足焦点恢复条件时合并后的提示会恢复原焦点。关闭分组的提示独立展示。

**自动迁移可行性**  可批量移除工厂的前置布尔参数和 `clearAllTimers()` 调用。队列的共享范围、外层键和自定义关闭回调需按调用处检查。
