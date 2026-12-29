---
title: Toast 轻提示
description: 全局通知气泡组件，支持成功、失败、信息等多种类型的通知分发。
---

# Toast 轻提示

新粗野主义风格通知提示系统，提供 `useToast` 组合式函数、5 种变体和 `ToastContainer` 用于渲染。

## 预览

<ComponentPreview>
  <ToastDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="toast" />

## 用法

使用 Vue Router 时，将提示容器与路由视图并列放在应用根组件中，切换页面时容器会保持挂载。

```vue
<script setup>
import { RouterView } from 'vue-router'
import { ToastContainer } from 'brutx-ui-vue'
</script>

<template>
    <RouterView />
    <ToastContainer />
</template>
```

### 使用 useToast

```vue
<script setup>
import { useToast } from 'brutx-ui-vue'

const { success, error, warning, info, addToast } = useToast()

function handleSave() {
    success('Saved!', 'Your changes have been saved.')
}

function handleError() {
    error('Error', 'Something went wrong. Please try again.')
}
</script>

<template>
    <button @click="handleSave">Save</button>
    <button @click="handleError">Trigger Error</button>
</template>
```

### 自定义提示

```vue
<script setup>
import { useToast } from 'brutx-ui-vue'

const { addToast } = useToast()

function showCustomToast() {
    addToast({
        variant: 'warning',
        title: 'Warning',
        description: 'Your session will expire in 5 minutes.',
        duration: 10000,
    })
}
</script>
```

### 悬停暂停

`Toast` 默认启用 `pauseOnHover`（默认值 `true`）：鼠标移入提示时暂停倒计时与顶部进度条动画，移出后从剩余时间继续，便于用户阅读较长内容。设置 `:pause-on-hover="false"` 可禁用该行为。

> 注意：`pauseOnHover` 是 `<Toast>` 组件自身的 prop，不通过 `useToast` 的 `addToast` / `ToastItem` 传递。在自定义 `ToastContainer` 渲染 `<Toast>` 时直接绑定即可。

默认插槽提供可渲染的提示列表。每项包含 `toast` 数据、稳定的渲染 `key`、当前展示的 `revision` 与 `close` 回调。把 `key` 放在每项的最外层节点上，并将 `revision` 绑定到 `Toast` 的 `presentation-revision`。同类提示合并时保留 DOM，取消正在进行的离场并重启倒计时。如果焦点仍停留在离场时转移到的位置，合并后的提示会恢复原焦点。将 `close` 绑定到离场完成事件。新一轮展示开始后，上一轮回调失效。

```vue
<script setup>
import { useToast, ToastContainer, Toast } from 'brutx-ui-vue'

const { addToast } = useToast()
</script>

<template>
    <ToastContainer v-slot="{ toasts }" position="bottom-right">
        <Toast
            v-for="{ toast, key, revision, close } in toasts"
            :key="key"
            :title="toast.title"
            :description="toast.description"
            :duration="toast.duration"
            :count="toast.count"
            :presentation-revision="revision"
            :pause-on-hover="true"
            @close="close"
        />
    </ToastContainer>

    <button @click="addToast({ title: '悬停我', description: '将鼠标移到提示上可暂停倒计时。', duration: 10000 })">
        显示可暂停提示
    </button>
</template>
```

## 变体

| 变体 | 背景 | 图标 |
|------|------|------|
| `default` | `bg-brutal-bg` | `Zap` |
| `success` | `bg-brutal-success` | `CheckCircle` |
| `error` | `bg-brutal-destructive` | `AlertCircle` |
| `warning` | `bg-brutal-accent` | `AlertTriangle` |
| `info` | `bg-brutal-secondary` | `Info` |

所有变体统一使用 `text-brutal-fg` 文字颜色和 `shadow-brutal-lg` 阴影。

## 尺寸

| 尺寸 | 宽度 |
|------|------|
| `sm` | `w-72` (288px) |
| `default` | `w-80` (320px) |
| `lg` | `w-96` (384px) |

## 数据类型

### ToastItem

```ts
interface ToastItem {
    id: string
    variant?: 'default' | 'success' | 'error' | 'warning' | 'info'
    size?: 'sm' | 'default' | 'lg'
    title?: string
    description?: string
    duration?: number
}
```

### PromiseToastOptions

```ts
interface PromiseToastOptions<T> {
    loading: string                                        // loading 状态文本
    success: string | ((data: T) => string)                // 成功文本或格式化函数
    error: string | ((error: Error) => string)             // 错误文本或格式化函数
    duration?: number                                      // 成功/错误后显示时长
    loadingVariant?: 'default' | 'success' | 'error' | 'warning' | 'info'  // loading 状态变体
    successVariant?: 'default' | 'success' | 'error' | 'warning' | 'info'  // 成功状态变体
    errorVariant?: 'default' | 'success' | 'error' | 'warning' | 'info'    // 错误状态变体
}
```

## 组合式函数

### useToast

```ts
import { useToast } from 'brutx-ui-vue'

const {
    toasts,          // DeepReadonly<Ref<readonly ToastItem[]>> - 响应式提示列表
    addToast,        // (toast: Omit<ToastItem, 'id'>) => string
    removeToast,     // (id: string) => void
    clearToasts,     // () => void
    success,         // (title: string, description?: string) => string
    error,           // (title: string, description?: string) => string
    warning,         // (title: string, description?: string) => string
    info,            // (title: string, description?: string) => string
    promise,         // <T>(promise: Promise<T> | (() => Promise<T>), options: PromiseToastOptions<T>) => Promise<T>
} = useToast()
```

#### 返回值

| 属性 | 类型 | 说明 |
|------|------|------|
| `toasts` | `DeepReadonly<Ref<readonly ToastItem[]>>` | 响应式提示列表 |
| `addToast` | `(toast: Omit<ToastItem, 'id'>) => string` | 添加自定义提示，返回提示 ID |
| `removeToast` | `(id: string) => void` | 按队列 ID 直接移除指定提示 |
| `clearToasts` | `() => void` | 清除所有提示 |
| `success` | `(title: string, description?: string) => string` | 显示成功提示 |
| `error` | `(title: string, description?: string) => string` | 显示错误提示 |
| `warning` | `(title: string, description?: string) => string` | 显示警告提示 |
| `info` | `(title: string, description?: string) => string` | 显示信息提示 |
| `promise` | `<T>(promise: Promise<T> \| (() => Promise<T>), options: PromiseToastOptions<T>) => Promise<T>` | 自动追踪 Promise 状态 |

### provideToast

在应用根组件调用 `provideToast()` 提供 toast 实例，子组件中 `useToast()` 会自动注入该实例。

```vue
<!-- App.vue -->
<script setup>
import { provideToast } from 'brutx-ui-vue'

provideToast()
</script>
```

> 未提供实例时，`useToast()` 在客户端输出提示，并在当前应用内共享后备实例。浏览器中脱离 Vue 组件上下文调用时，共用浏览器后备实例。可以安装 `BrutxUIPlugin` 或调用 `provideToast()` 提供实例。测试隔离或热更新时，可调用 `destroyBrutxUI()` 清理后备实例和命令式浮层。

### createToast

使用 `createToast(options?)` 创建独立队列，适用于显式提供实例或脱离 Vue 组件使用的场景。传入 `{ grouping: true }` 为队列启用分组。若在 Vue 响应式作用域内创建，作用域停止时会清空队列。

### Promise Toast

自动追踪 Promise 状态，显示 loading → success/error 流程：

```vue
<script setup>
import { useToast } from 'brutx-ui-vue'

const { promise } = useToast()

async function handleSave() {
    await promise(saveData(), {
        loading: '保存中...',
        success: '保存成功！',
        error: '保存失败，请重试',
    })
}
</script>
```

## API 参考

<span id="toast"></span>
<span id="toastcontainer"></span>
<span id="事件"></span>
<span id="插槽"></span>

<ComponentApi name="toast" />

## 可访问性

- **键盘操作**：支持 `Escape` 关闭当前提示
- `ToastContainer` 是有名称的通知区域。它通过常驻的 `status` 播报普通提示，通过 `alert` 播报错误和警告。播报内容来自队列中的 `title`、合并次数和 `description`。
- 自定义插槽中使用 `Toast` 时，传入 `:presentation-revision="revision"`。容器优先播报队列文案。队列没有标题和描述时，自定义 `Toast` 自行播报可见内容。直接渲染普通元素时，请在队列中提供等效的标题或描述。
- **焦点管理**：若焦点位于离场提示内，依次尝试聚焦后续提示的关闭按钮、在前提示的关闭按钮、原页面焦点及主内容区域。离场提示退出 Tab 顺序和指针命中。
- **动效降级**：尊重 `prefers-reduced-motion` 系统设置，自动禁用或简化动画

## 样式定制

通过 `--brutal-toast-enter-duration` 与 `--brutal-toast-exit-duration` 调整进出场时长，默认均为 `150ms`。提示根节点上有限的离场动效结算后触发 `close`，包括切换到离场状态时改变时序的 CSS 动画。动效结束、取消或暂停时视为结算，禁用动效时直接关闭。
