# 反馈与浮层组件

查找组件的 npm 入口和 CLI 安装名，见[组件索引](../components.md)。下列模板片段可按索引补齐导入。

## Dialog

用对话框承载编辑、详情等任务。从 `reka-ui` 导入 `DialogRoot`、`DialogTrigger` 和按需使用的 `DialogClose`。从 BrutxUI 导入面板、标题及描述。面板已包含传送层和遮罩。

```vue
<script setup lang="ts">
import { DialogClose, DialogRoot, DialogTrigger } from 'reka-ui'
import {
  Button, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from 'brutx-ui-vue'
</script>

<template>
  <DialogRoot>
    <DialogTrigger as-child><Button>查看设置</Button></DialogTrigger>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>项目设置</DialogTitle>
        <DialogDescription>查看当前项目的可见范围。</DialogDescription>
      </DialogHeader>
      <p>项目仅对团队成员可见。</p>
      <DialogFooter>
        <DialogClose as-child><Button variant="outline">完成</Button></DialogClose>
      </DialogFooter>
    </DialogContent>
  </DialogRoot>
</template>
```

用根节点的 `v-model:open` 在业务操作完成后改变打开状态，或用 `default-open` 指定初始状态。`DialogContent` 支持 `size` 为 `sm`、`default`、`lg`、`xl` 或 `full`，并默认显示右上角关闭按钮。

需要拖动、缩放或占满视口时，用 `DialogEnhanced` 替换 `DialogContent`。按需启用 `draggable`、`resizable` 或 `fullscreen`，用 `drag-handle` 指定拖动区域。传入 `before-close` 并返回 `false` 可阻止面板自身发起的关闭。增强面板提供 `open`、`close` 和 `update:open` 事件。命令式打开见[浮层与应用上下文](../composables.md#命令式浮层与应用上下文)。

## AlertDialog

用于要求用户明确选择的确认流程。从 `reka-ui` 导入 `AlertDialogRoot` 和 `AlertDialogTrigger`，从 BrutxUI 导入面板、标题、描述和按钮。

```vue
<script setup lang="ts">
import { AlertDialogRoot, AlertDialogTrigger } from 'reka-ui'
import {
  AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, Button,
} from 'brutx-ui-vue'

const emit = defineEmits<{ remove: [] }>()
</script>

<template>
  <AlertDialogRoot>
    <AlertDialogTrigger as-child><Button variant="danger">删除</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>确认删除？</AlertDialogTitle>
        <AlertDialogDescription>删除后无法恢复。</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>取消</AlertDialogCancel>
        <AlertDialogAction variant="danger" @click="emit('remove')">确认删除</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialogRoot>
</template>
```

选择 `AlertDialogAction` 或 `AlertDialogCancel` 后关闭弹窗。示例通过 `remove` 将删除操作交给父组件。

## Alert

```vue
<Alert variant="default">
  <AlertTitle>提示</AlertTitle>
  <AlertDescription>提示信息。</AlertDescription>
</Alert>

<Alert variant="danger" closable @close="handleClose">
  <AlertTitle>错误</AlertTitle>
  <AlertDescription>操作失败。</AlertDescription>
  <template #actions>
    <Button variant="primary" size="sm">重试</Button>
  </template>
</Alert>
```

### Alert Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `variant` | `'default' \| 'primary' \| 'secondary' \| 'success' \| 'warning' \| 'danger' \| 'info' \| 'danger-subtle' \| 'info-subtle' \| 'primary-subtle' \| 'secondary-subtle' \| 'success-subtle' \| 'warning-subtle'` | `'default'` | 警告框变体类型 |
| `closable` | `boolean` | `false` | 是否显示关闭按钮 |
| `class` | `string` | — | 自定义样式类 |

### AlertTitle Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `as` | `string \| Component` | `'h5'` | 渲染的 HTML 元素或组件 |
| `asChild` | `boolean` | — | 是否将 props 传递给子元素 |
| `class` | `string` | — | 自定义样式类 |

### Alert 事件

| 事件 | 参数 | 说明 |
|------|------|------|
| `close` | — | 点击关闭按钮时触发 |

### Alert 插槽

| 插槽 | 说明 |
|------|------|
| `default` | 提示框主体内容 |
| `actions` | 操作按钮区域，渲染在内容下方 |

## Toast

在应用中安装 `BrutxUIPlugin`，或在共同祖先组件中调用 `provideToast()`，让触发通知的组件和 `ToastContainer` 使用同一队列。

```vue
<script setup lang="ts">
import { Button, Toast, ToastContainer, useToast } from 'brutx-ui-vue'

const { addToast } = useToast()

function notify() {
  addToast({ title: '已保存', variant: 'success', grouping: true })
}
</script>

<template>
  <Button v-on="{ click: notify }">显示通知</Button>
  <ToastContainer v-slot="{ toasts }">
    <div v-for="{ toast, key, revision, close } in toasts" :key="key">
      <Toast v-bind="toast" :presentation-revision="revision" @close="close" />
    </div>
  </ToastContainer>
</template>
```

采用默认卡片时直接渲染 `<ToastContainer />`。自定义插槽中，`toast` 是只读数据，`key` 标识 Vue 列表项，`revision` 标识当前展示轮次。把 `close` 接到 `Toast` 的关闭事件，让离场完成后只结算该轮展示。示例用 `grouping: true` 合并重复通知，应用默认开启分组时可用 `grouping: false` 让单条通知独立展示。

### useToast 返回值

| 属性 | 类型 | 说明 |
|------|------|------|
| `toasts` | `DeepReadonly<Ref<readonly ToastItem[]>>` | 响应式只读队列，包含只读的条目 |
| `addToast` | `(toast: Omit<ToastItem, 'id'>) => string` | 添加提示并返回队列 ID |
| `removeToast` | `(id: string) => void` | 按队列 ID 直接移除提示 |
| `clearToasts` | `() => void` | 清除所有提示 |
| `success` | `(title: string, description?: string) => string` | 显示成功提示 |
| `error` | `(title: string, description?: string) => string` | 显示错误提示 |
| `warning` | `(title: string, description?: string) => string` | 显示警告提示 |
| `info` | `(title: string, description?: string) => string` | 显示信息提示 |
| `promise` | `<T>(task: Promise<T> \| (() => Promise<T>), options: PromiseToastOptions<T>) => Promise<T>` | 追踪异步任务的加载、成功与失败状态 |

### Toast Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `variant` | `'default' \| 'success' \| 'error' \| 'warning' \| 'info'` | `'default'` | 提示类型 |
| `size` | `'sm' \| 'default' \| 'lg'` | `'default'` | 尺寸 |
| `title` | `string` | — | 标题文本 |
| `description` | `string` | — | 描述文本 |
| `duration` | `number` | `5000` | 显示时长（毫秒），设为 `0` 则不自动关闭 |
| `pauseOnHover` | `boolean` | `true` | 鼠标悬停时暂停倒计时与进度条动画 |

### ToastContainer Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `position` | `ToastPosition` | `'bottom-right'` | 六个预设方位，或使用 `{ x, y, anchor? }` 定位 |
| `stack` | `ToastStackOptions` | `{ maxVisible: 5, gap: 12, expandDirection: 'down' }` | 堆叠配置 |

## Popover

在触发器旁显示补充内容或简短操作。从 `brutx-ui-vue/popover` 导入 `Popover`、`PopoverTrigger` 和 `PopoverContent`。需要独立定位锚点时，从 `reka-ui` 导入 `PopoverAnchor`。

```vue
<script setup lang="ts">
import { Button } from 'brutx-ui-vue/button'
import { Popover, PopoverContent, PopoverTrigger } from 'brutx-ui-vue/popover'
</script>

<template>
  <Popover>
    <PopoverTrigger as-child><Button>查看帮助</Button></PopoverTrigger>
    <PopoverContent align="start">邀请链接仅供团队成员使用。</PopoverContent>
  </Popover>
</template>
```

用 `v-model:open` 同步打开状态。通过内容的 `align` 和 `side-offset` 调整对齐与间距。

## Popconfirm

轻量级的确认气泡弹窗，基于 Popover 构建。

```vue
<Popconfirm
    title="确定要删除此项吗？"
    confirm-button-type="destructive"
    @confirm="handleConfirm"
    @cancel="handleCancel"
>
    <Button variant="danger">删除</Button>
</Popconfirm>
```

### Popconfirm Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `title` | `string` | —（必填） | 确认标题文本 |
| `confirmButtonText` | `string` | locale: `popconfirm.confirm` | 确认按钮文字 |
| `cancelButtonText` | `string` | locale: `popconfirm.cancel` | 取消按钮文字 |
| `confirmButtonType` | `'primary' \| 'destructive'` | `'primary'` | 确认按钮样式 |
| `icon` | `Component` | `TriangleAlert` | 警告图标组件 |
| `cancelable` | `boolean` | `true` | 是否显示取消按钮 |

### Popconfirm 事件

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `confirm` | — | 点击确认按钮时触发 |
| `cancel` | — | 点击取消按钮时触发 |

## Tooltip

在悬停或键盘聚焦时补充简短说明。将共享设置放在上层 `TooltipProvider`。从 `reka-ui` 导入 `TooltipRoot`、`TooltipTrigger`，从 BrutxUI 导入 `TooltipProvider`、`TooltipContent`。

```vue
<script setup lang="ts">
import { TooltipRoot, TooltipTrigger } from 'reka-ui'
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
</script>

<template>
  <TooltipProvider>
    <TooltipRoot>
      <TooltipTrigger as-child><Button>复制链接</Button></TooltipTrigger>
      <TooltipContent>复制后可发给团队成员。</TooltipContent>
    </TooltipRoot>
  </TooltipProvider>
</template>
```

BrutxUI 的 `TooltipProvider` 默认等待 400 毫秒。调整单个工具提示时，在它的 `TooltipRoot` 上设 `delay-duration`。用 `v-model:open` 同步打开状态，面板的 `side` 和 `side-offset` 控制方位和距离。

## DropdownMenu

用于将多个操作收进菜单。从 `reka-ui` 导入 `DropdownMenuRoot`、`DropdownMenuTrigger`，从 BrutxUI 导入带样式的面板和菜单项。

```vue
<script setup lang="ts">
import { DropdownMenuRoot, DropdownMenuTrigger } from 'reka-ui'
import { Button, DropdownMenuContent, DropdownMenuItem } from 'brutx-ui-vue'

const emit = defineEmits<{ edit: []; remove: [] }>()
const edit = () => emit('edit')
const remove = () => emit('remove')
</script>

<template>
  <DropdownMenuRoot>
    <DropdownMenuTrigger as-child><Button>操作</Button></DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem v-on="{ select: edit }">编辑</DropdownMenuItem>
      <DropdownMenuItem data-tone="danger" v-on="{ select: remove }">删除</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenuRoot>
</template>
```

使用 `select` 处理键盘和指针选中。面板支持 `side-offset`、`align` 与传送目标 `to`。需要勾选项时，用 BrutxUI 的 `DropdownMenuCheckboxItem` 绑定 `v-model`。需要单选项或子菜单时，用 `reka-ui` 的 `DropdownMenuRadioGroup` 或 `DropdownMenuSub` 配合 BrutxUI 的 `DropdownMenuRadioItem` 或 `DropdownMenuSubTrigger`、`DropdownMenuSubContent`。

## Command

命令面板，基于 reka-ui Listbox 原语构建。

```vue
<Command>
  <CommandInput placeholder="搜索..." />
  <CommandList>
    <CommandEmpty>没有结果</CommandEmpty>
    <CommandGroup title="操作">
      <CommandItem value="new">新建文件</CommandItem>
      <CommandItem value="open">打开设置</CommandItem>
    </CommandGroup>
    <CommandSeparator />
    <CommandGroup title="最近">
      <CommandItem value="project-a">项目 A</CommandItem>
    </CommandGroup>
  </CommandList>
</Command>
```

子组件：Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandSeparator, CommandShortcut

### Command Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `disableFilter` | `boolean` | `false` | 禁用内部搜索过滤 |
| `class` | `string` | — | 自定义样式类 |

### CommandDialog Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `open` | `boolean` | `false` | 对话框是否打开，支持 `v-model:open` |
| `title` | `string` | 国际化默认值 | 对话框标题（无障碍访问用） |
| `description` | `string` | 国际化默认值 | 对话框描述（无障碍访问用） |
| `class` | `string` | — | 自定义样式类 |

### CommandInput Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `modelValue` | `string` | — | 输入框的值，支持 `v-model` |
| `placeholder` | `string` | 国际化默认值 | 占位符文本 |
| `class` | `string` | — | 自定义样式类 |

### CommandItem Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `value` | `string` | — | 项目的唯一标识值 |
| `disabled` | `boolean` | — | 是否禁用该项目 |
| `class` | `string` | — | 自定义样式类 |

### CommandGroup Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `title` | `string` | — | 分组标题文本 |
| `class` | `string` | — | 自定义样式类 |

### 输入与选择事件

| 组件 | 事件 | 参数 |
| --- | --- | --- |
| `CommandInput` | `update:modelValue` | 当前搜索词 |
| `CommandItem` | `select` | 选中项的 `value` |

### 暴露的 API

| 方法/属性 | 类型 | 说明 |
| --- | --- | --- |
| `filterSearch` | `Ref<string>` | 当前搜索关键词，可读写；写入后会触发内部过滤逻辑 |

## InfiniteScroll

无限滚动组件，哨兵进入触发范围时请求下一页。组件通过 `load` 通知父组件，父组件在处理完成后调用实例的 `resetLoading()`。

```vue
<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { InfiniteScroll } from 'brutx-ui-vue'

interface Item {
  id: number
  name: string
}

const items = ref<Item[]>([])
const scroll = useTemplateRef<InstanceType<typeof InfiniteScroll>>('scroll')
const cursor = ref<string | null>(null)
const hasMore = ref(true)
const loadError = ref(false)

async function loadMore(): Promise<void> {
  try {
    const query = new URLSearchParams()
    if (cursor.value !== null) query.set('cursor', cursor.value)
    const response = await fetch(`/api/items?${query}`)
    if (!response.ok) throw new Error('加载失败')
    const page: { items: Item[]; nextCursor: string | null } = await response.json()
    items.value.push(...page.items)
    cursor.value = page.nextCursor
    hasMore.value = page.nextCursor !== null
  } catch {
    loadError.value = true
  } finally {
    await nextTick()
    scroll.value?.resetLoading()
  }
}
</script>

<template>
    <InfiniteScroll ref="scroll" :disabled="!hasMore || loadError" @load="loadMore">
        <div v-for="item in items" :key="item.id">
            {{ item.name }}
        </div>
    </InfiniteScroll>
    <p v-if="loadError">加载失败。</p>
</template>
```

### InfiniteScroll Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `distance` | `number` | `100` | 触发距离阈值（像素） |
| `delay` | `number` | `200` | 防抖延迟（毫秒） |
| `disabled` | `boolean` | `false` | 是否禁用 |
| `immediate` | `boolean` | `true` | 挂载时是否立即检查 |

### InfiniteScroll 事件

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `load` | — | 需要加载更多数据时触发 |

处理完一页后先更新 `disabled` 及列表，再复位加载状态。复位会复查当前哨兵位置，仍在触发范围内时可以继续请求。自行渲染哨兵时，参见 [`useInfiniteScroll`](../composables.md#自定义滚动哨兵)。

## Loading

通过遮罩提示内容正在加载。局部加载可用组件或指令，需要整页遮罩时用组件。

### 声明式组件

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Loading } from 'brutx-ui-vue'

const isLoading = ref<boolean>(true)
</script>

<template>
  <Loading :loading="isLoading" text="同步中...">
    <div class="card p-6">
      <h4>核心内容区域</h4>
      <p>这里是需要遮罩的内容...</p>
    </div>
  </Loading>
</template>
```

### 局部加载指令

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { vLoading } from 'brutx-ui-vue'

const isLoading = ref<boolean>(true)
</script>

<template>
  <div v-loading="isLoading" v-bind="{ 'element-loading-text': '请求中...' }" class="p-6">
    <h4>账户资料</h4>
    <p>内容信息...</p>
  </div>
</template>
```

### Loading Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `loading` | `boolean` | `false` | 是否显示加载遮罩 |
| `text` | `string` | 本地化默认文案 | 自定义加载文案 |
| `class` | `string` | — | 自定义样式类 |

### Loading 插槽

| 插槽 | 说明 |
| --- | --- |
| `default` | 需要被遮罩保护的内容 |

### 指令与宿主属性

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `v-loading` | `boolean` | 绑定加载状态变量，控制遮罩显示 |
| `element-loading-text` | `string` | 挂载在宿主上的自定义加载文本属性 |

---

## Result

集中显示操作结果，并通过 `#extra` 提供后续操作。

```vue
<script setup lang="ts">
import { Result, Button } from 'brutx-ui-vue'
</script>

<template>
  <Result
    status="success"
    title="订单支付成功"
    sub-title="您的订单已顺利完成支付，商品将会在 24 小时内发出。"
  >
    <template #extra>
      <Button variant="primary">查看订单</Button>
      <Button variant="outline" class="ml-3">返回首页</Button>
    </template>
  </Result>
</template>
```

### Result Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `status` | `'success' \| 'warning' \| 'info' \| 'error' \| 'empty'` | `'info'` | 状态类型，决定底盒图标背景色与状态图标 |
| `title` | `string` | — | 主标题文本 |
| `subTitle` | `string` | — | 副标题文本 |
| `class` | `string` | — | 自定义 CSS 类 |

### Result 插槽

| 插槽 | 说明 |
| --- | --- |
| `icon` | 自定义左侧/顶部状态图标 |
| `title` | 自定义标题 |
| `sub-title` | 自定义副标题 |
| `extra` | 自定义操作按钮/控制按钮扩展区 |

---

## Message

用 `useMessage()` 在浏览器交互中显示简短消息。调用时会自动挂载消息容器。

```vue
<script setup lang="ts">
import { Button, useMessage } from 'brutx-ui-vue'

const { info } = useMessage()
const notify = () => info('导出已加入队列')
</script>

<template>
  <Button v-on="{ click: notify }">显示消息</Button>
</template>
```

也可调用 `success`、`warning` 或 `error`。需要指定时长（毫秒）或关闭按钮时，用 `show({ title, duration, closable })`。这些方法返回一个可手动关闭该条消息的函数。需要在指定位置展示或自定义通知卡片时，使用 [Toast](#toast)。

## MessageBox

需要确认、提示或请求输入时，用 `MessageBox` 组织内容和按钮，或用 `useMessageBox()` 等待用户结果。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, MessageBox, useMessageBox } from 'brutx-ui-vue'

const isOpen = ref(false)
const { alert, prompt } = useMessageBox()
const open = () => { isOpen.value = true }

async function handleAction() {
    await alert('已确认。')
}

async function rename() {
    const res = await prompt('请输入新名称', {
        inputPattern: /^[a-zA-Z0-9_-]+$/,
        inputErrorMessage: '格式不合规',
    })
    if (res.action === 'confirm') {
        console.log(res.value)
    }
}
</script>

<template>
  <Button v-on="{ click: open }">打开对话框</Button>
  <Button v-on="{ click: rename }">重命名</Button>
  <MessageBox
    v-model:open="isOpen"
    title="操作确认"
    message="确定要执行该操作吗？"
    type="warning"
    @confirm="handleAction"
  />
</template>
```

在应用入口、全局事件或测试中使用命令式方法时，参见[命令式浮层与应用上下文](../composables.md#命令式浮层与应用上下文)。

### MessageBox Props

| 属性 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `open` | `boolean` | `true` | 控制对话框显示。需要初始关闭时，将 `v-model:open` 绑定到初值为 `false` 的状态 |
| `title` | `string` | 本地化默认标题 | 对话框标题 |
| `message` | `string` | — | 正文消息文案 |
| `type` | `'info' \| 'success' \| 'warning' \| 'error'` | `'info'` | 状态类型变体 |
| `showCloseButton` | `boolean` | `true` | 是否显示右上角关闭按钮 |
| `showCancelButton` | `boolean` | `true` | 是否显示取消按钮 |
| `confirmButtonText` | `string` | 本地化默认确认文案 | 确认按钮文案 |
| `cancelButtonText` | `string` | 本地化默认取消文案 | 取消按钮文案 |
| `showInput` | `boolean` | `false` | 是否开启输入框（Prompt 模式） |
| `inputValue` | `string` | `''` | 输入框初始值 |
| `inputPattern` | `RegExp` | — | 正则校验表达式 |
| `inputErrorMessage` | `string` | 本地化默认错误文案 | 校验失败错误文案 |
| `zIndex` | `number` | — | 自定义弹层层级 |
| `class` | `string` | — | 自定义样式类 |

### MessageBox 事件

| 事件 | 参数 | 说明 |
| --- | --- | --- |
| `update:open` | `(value: boolean)` | 打开/关闭状态变化时触发 |
| `confirm` | `(value?: string)` | 点击确认并通过校验时触发，携带输入框文本 |
| `cancel` | — | 点击取消、关闭按钮、遮罩或按 ESC 时触发 |

## Tour

用 `v-model:open` 控制导览，用 `v-model:current` 保存从零开始的步骤索引。每个 `target` 可传选择器或已挂载的元素。跨路由时，先等目标元素出现再打开相应步骤。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { Tour } from 'brutx-ui-vue/tour'

const open = ref(false)
const current = ref(0)
function startTour() {
  current.value = 0
  open.value = true
}
const steps = [
  { target: '#orders', title: '订单', description: '在这里查看订单状态。' },
]
</script>

<template>
  <Button type="button" v-on="{ click: startTour }">开始导览</Button>
  <section id="orders"><slot /></section>
  <Tour v-model:open="open" v-model:current="current" :steps="steps" />
</template>
```

用 `finish` 和 `skip` 分别记录完成和跳过。
