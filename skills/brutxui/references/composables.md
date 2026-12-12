# 组合式函数

下列函数均可从 `brutx-ui-vue` 具名导入。按功能使用子路径时，`useInfiniteScroll` 从 `brutx-ui-vue/infinite-scroll` 导入，其余可从 `brutx-ui-vue/composables` 导入。CLI 项目的路径按实际安装文件查找，见[接入指南](./installation.md)。

| 任务 | 函数 |
| --- | --- |
| 布置主题范围、切换模式或覆盖样式变量 | [`useTheme`](./design-tokens.md) |
| 读取当前语言、翻译文本 | [`useLocale`](./locale.md) |
| 共享通知队列、显示临时消息 | [`useToast`](./components/feedback.md#toast)、[`useMessage`](./components/feedback.md#message) |
| 打开对话框、确认操作或请求输入 | [`useDialog`](#命令式浮层与应用上下文)、[`useMessageBox`](./components/feedback.md#messagebox) |
| 自定义加载哨兵 | [`useInfiniteScroll`](#自定义滚动哨兵) |
| 校验表单字段、选择和校验文件 | [`useFormFieldValidation`](./components/form.md#useformfieldvalidation)、[`useUpload`](./components/form.md#useupload) |
| 选择日期、选择颜色、保存最近选过的颜色 | `useDatePicker`、`useColorPicker`、`useColorHistory` |
| 管理表格筛选、排序、选择和分页 | `useDataTableFilter`、`useDataTableSort`、[`useDataTableSelection`](./components/data.md#动态行键)、`useDataTablePagination` |
| 读取系统的减少动态效果偏好 | `useReducedMotion` |
| 控制轮播、步骤或看板 | `useCarousel`、`useStepper`、`useKanban` |
| 实现清除、复制、音效或画布交互 | `useClearable`、`useClipboard`、`useAudioEngine`、`useCanvasInteraction` |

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

回调内可使用返回句柄的 `close()` 或 `destroy()`。读取面板 DOM 时，等最外层 `app.runWithContext()` 返回。请求数据时先完成 `await`，再调用 `app.runWithContext()` 打开面板。需要在测试间清理共享浮层时，调用 `destroyBrutxUI()`。

## 自定义滚动哨兵

将哨兵元素的 ref 传给 `useInfiniteScroll()`，通过只读的 `isLoading` 显示加载状态。每页数据追加后，先更新是否还有下一页，再调用 `resetLoading()`。哨兵仍在触发范围时会继续加载。处理失败时可捕获错误，用响应式 `disabled` 暂停请求，用户重试时再恢复。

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
