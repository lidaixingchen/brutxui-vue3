# BrutxUI 组合式函数词典 (Composables Dictionary)

本文件收录常用公开组合式函数及其核心功能。根入口使用具名导入，如 `import { useReducedMotion } from 'brutx-ui-vue'`；独立子路径使用 `brutx-ui-vue/useReducedMotion`，亦可通过聚合子路径 `brutx-ui-vue/composables` 统一导入。

---

## 核心 Composable 列表

| 组合式函数 | 说明 | 导入路径 |
| --- | --- | --- |
| `useCarousel` | 轮播逻辑（embla 初始化、autoplay、状态管理），自动尊重 prefers-reduced-motion | `brutx-ui-vue/useCarousel` 或 `brutx-ui-vue/composables` |
| `useDatePicker` | 日期选择逻辑（面板开关、显示值、选择确认） | `brutx-ui-vue/useDatePicker` 或 `brutx-ui-vue/composables` |
| `useColorPicker` | 颜色选择逻辑 | `brutx-ui-vue/useColorPicker` 或 `brutx-ui-vue/composables` |
| `useColorHistory` | 颜色历史记录管理（localStorage 持久化、去重、最大数量限制） | 根入口具名导出 |
| `useReducedMotion` | 检测系统减少动态效果偏好，支持 `{ enabled }` 响应式控制监听 | `brutx-ui-vue/useReducedMotion` |
| `useFormFieldValidation` | 通用表单验证（rules、validateOn、validationState） | 根入口具名导出 |
| `useTheme` | [主题目标、变量覆盖与 SSR](./design-tokens.md#usetheme-组合式函数) | 根入口具名导出，或 `brutx-ui-vue/useTheme` |
| `useToast` | [通知队列与自定义提示](./components/feedback.md#toast) | 根入口具名导出 |
| `useClipboard` | 剪贴板复制功能（含 `isSupported` 及 `copied` 临时状态） | 根入口具名导出 |
| `useAudioEngine` | Web Audio API 音效引擎，提供 8-bit 复古点击、成功、失败音效 | 根入口具名导出 |
| `useCanvasInteraction` | Canvas 交互涂抹逻辑（涂抹进度计算、阈值触发自动揭示） | 根入口具名导出 |
| `useKanban` | 看板拖拽核心逻辑（鼠标拖拽、键盘无障碍 Space/方向键移动） | 根入口具名导出 |
| `useStepper` | 步骤条导航与控制逻辑（包含步骤验证与键盘辅助） | 根入口具名导出 |
| `useClearable` | 统一输入框清除按钮逻辑（显示状态、清除触发、悬停状态） | 根入口具名导出 |
| `useInfiniteScroll` | [观察响应式目标并请求加载](#自定义滚动哨兵) | 根入口具名导出 |
| `useDataTableSort` | DataTable 排序状态与多字段逻辑管理 | 根入口具名导出 |
| `useDataTableFilter` | DataTable 条件过滤与搜索缓存管理 | 根入口具名导出 |
| `useDataTableSelection` | [跨页选择与动态行键](./components/data.md#动态行键) | 根入口具名导出 |
| `useDataTablePagination` | DataTable 逻辑分页及页码变动管理 | 根入口具名导出 |
| `useUpload` | 文件上传核心逻辑，支持 AbortController 强行取消上传，所有参数响应式更新 | 根入口具名导出 |
| `useMessage` | 函数式消息提示调用（info/success/warning/error），支持活跃消息守卫与惰性 GC 销毁 | 根入口具名导出 |
| `useDialog` | 通用对话框响应式管理器，支持单例调度与 `isOpen: Readonly<Ref<boolean>>` 只读视图 | 根入口具名导出 |
| `useDialogGeometry` | 纯空间几何状态控制器（管理弹层拖拽、缩放、宽高比与视口边界约束，与关闭控制流解耦） | 根入口具名导出 |
| `useMessageBox` | [消息对话框](./components/feedback.md#messagebox)，提供 `show/confirm/alert/prompt` | 根入口具名导出 |

---

## 命令式浮层与应用上下文

在组件 `setup` 中调用 `useDialog()` 或 `useMessageBox()`，保存返回的方法供事件处理器使用。这些方法保留创建时的应用上下文和祖先语言配置。在组件外，给 `mountOverlay()`、`showDialog()` 或 `showMessageBox()` 传入显式 `appContext`，或在安装了 `BrutxUIPlugin` 的应用中使用同步的 `app.runWithContext()`。省略调用方上下文时，使用最近安装插件且仍存活的应用。

```typescript
import type { App } from 'vue'
import { showDialog } from 'brutx-ui-vue'

export function openDetails(app: App) {
  return app.runWithContext(() => showDialog({
    title: '任务详情',
    content: '数据已更新。',
  }))
}
```

回调内可立即拿到句柄并调用 `close()` 或 `destroy()`。浮层在最外层回调结束后同步挂载，访问面板 DOM 放在 `app.runWithContext()` 返回之后。若需先等待异步数据，等数据就绪后再进入同步回调。应用卸载时清理归属该应用的浮层。测试隔离或热更新时调用 `destroyBrutxUI()` 清理共享后备实例与命令式浮层。

## 自定义滚动哨兵

传入 DOM 元素 ref，在目标出现、替换或清空时更新观察。读取只读的 `isLoading` 渲染加载反馈，并在一次成功加载后调用 `resetLoading()` 释放加载锁并复查当前目标。加载回调抛错或拒绝时，组合式函数会记录错误并释放当前请求的锁。通过响应式 `disabled` 暂停观察或在数据耗尽时停止请求。

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { useInfiniteScroll } from 'brutx-ui-vue'

const props = defineProps<{ loadNextPage: () => Promise<boolean> }>()
const target = useTemplateRef<HTMLElement>('sentinel')
const hasMore = ref(true)
const { isLoading, resetLoading } = useInfiniteScroll(target, {
  get disabled() { return !hasMore.value },
  async onLoad() {
    hasMore.value = await props.loadNextPage()
    resetLoading()
  },
})
</script>

<template>
  <slot />
  <p v-if="isLoading">正在加载</p>
  <div ref="sentinel" aria-hidden="true" />
</template>
```

`loadNextPage` 由父组件提供，负责追加数据并返回是否还有下一页。也可直接使用 [`InfiniteScroll` 组件](./components/feedback.md#infinitescroll)。
