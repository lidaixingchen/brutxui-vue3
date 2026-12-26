---
title: Dialog 对话框
description: 模态对话框，支持焦点锁定、无障碍角色标记，硬边缘遮罩设计。
---

# Dialog 对话框

新粗野主义风格的模态对话框，基于 reka-ui 的 Dialog 原语构建。支持遮罩层、关闭按钮和可组合的子组件。

## 预览

<ComponentPreview>
  <DialogDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="dialog" />

## 用法

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import {
    Button, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription, Input, Label,
} from 'brutx-ui-vue'
import { Form } from 'brutx-ui-vue/form'

const nameId = useId()
const name = ref('Alex')
const draft = ref(name.value)
const open = ref(false)

function edit(value: boolean) {
    if (value) draft.value = name.value
    open.value = value
}

function save() {
    const next = draft.value.trim()
    if (!next) return
    name.value = next
    open.value = false
}
</script>

<template>
    <p role="status" class="mb-3 font-bold wrap-anywhere">昵称为 {{ name }}</p>
    <Dialog :open="open" @update:open="edit">
        <DialogTrigger as-child>
            <Button type="button" variant="primary">编辑昵称</Button>
        </DialogTrigger>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>编辑昵称</DialogTitle>
                <DialogDescription>保存后，资料将显示新昵称。</DialogDescription>
            </DialogHeader>
            <Form class="space-y-5 pt-5" @submit="save">
                <div class="grid gap-3">
                    <Label :for="nameId">昵称</Label>
                    <Input :id="nameId" v-model="draft" required autocomplete="off" />
                </div>
                <DialogFooter>
                    <DialogClose as-child>
                        <Button type="button" variant="outline">取消</Button>
                    </DialogClose>
                    <Button type="submit" variant="primary" :disabled="!draft.trim()">保存</Button>
                </DialogFooter>
            </Form>
        </DialogContent>
    </Dialog>
</template>
```

## 尺寸

通过 `DialogContent` 的 `size` 属性控制对话框的最大宽度。默认值为 `default`（`max-w-lg`）。

| 尺寸 | 最大宽度 | 适用场景 |
|------|----------|----------|
| `sm` | `max-w-sm` | 确认框、简单提示 |
| `default` | `max-w-lg` | 标准表单、常规内容 |
| `lg` | `max-w-2xl` | 多列表单、详细设置 |
| `xl` | `max-w-4xl` | 复杂内容、数据展示 |
| `full` | `max-w-[calc(100vw-2rem)]` | 大幅内容、全屏式交互 |

```vue
<script setup lang="ts">
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import { Button, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from 'brutx-ui-vue'
</script>

<template>
    <Dialog>
        <DialogTrigger as-child>
            <Button type="button" variant="outline">查看权限说明</Button>
        </DialogTrigger>
        <DialogContent size="sm">
            <DialogHeader>
                <DialogTitle>谁可以查看资料？</DialogTitle>
                <DialogDescription>资料设为私密时，只有你自己可以查看。</DialogDescription>
            </DialogHeader>
            <DialogFooter>
                <DialogClose as-child>
                    <Button type="button" variant="primary">知道了</Button>
                </DialogClose>
            </DialogFooter>
        </DialogContent>
    </Dialog>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `Dialog` | 根组件（需从 reka-ui 导入：`import { DialogRoot as Dialog } from 'reka-ui'`） |
| `DialogTrigger` | 打开对话框的按钮（需从 reka-ui 导入：`import { DialogTrigger } from 'reka-ui'`） |
| `DialogContent` | 带遮罩层的对话框内容面板 |
| `DialogHeader` | 头部容器 |
| `DialogFooter` | 底部容器，弹性布局 |
| `DialogTitle` | 对话框标题 |
| `DialogDescription` | 对话框描述文本 |
| `DialogClose` | 关闭按钮（需从 reka-ui 导入：`import { DialogClose } from 'reka-ui'`） |
| `DialogOverlay` | 背景遮罩层 |
| `DialogPortal` | 传送门容器（需从 reka-ui 导入：`import { DialogPortal } from 'reka-ui'`） |
| `DialogEnhanced` | 支持可拖拽和可调整大小的增强版对话框 |

### DialogEnhanced 用法

支持可拖拽和可调整大小的增强版对话框：

```vue
<script setup lang="ts">
import { DialogRoot as Dialog, DialogTrigger, DialogClose } from 'reka-ui'
import { Button, DialogEnhanced, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from 'brutx-ui-vue'
</script>

<template>
    <Dialog>
        <DialogTrigger as-child>
            <Button type="button" variant="outline">移动与缩放</Button>
        </DialogTrigger>
        <DialogEnhanced draggable resizable drag-handle=".dialog-header">
            <DialogHeader class="dialog-header">
                <DialogTitle>调整预览窗口</DialogTitle>
                <DialogDescription>
                    拖动标题栏移动窗口，拖动任一角调整大小。
                </DialogDescription>
            </DialogHeader>
            <p class="py-5 font-bold wrap-anywhere">Alex · 私密</p>
            <DialogFooter>
                <DialogClose as-child>
                    <Button type="button" variant="primary">完成</Button>
                </DialogClose>
            </DialogFooter>
        </DialogEnhanced>
    </Dialog>
</template>
```

面板和遮罩继承触发器所在区域的主题与排版方向。没有触发器时，使用组件声明处的设置。可以在 `DialogEnhanced` 上指定 `dir`、`aria-*`、`data-*` 和自定义样式，或通过 `@open-auto-focus.prevent` 自行聚焦编辑控件。

内置关闭按钮、`Escape` 和点击遮罩都会发起关闭请求。可以用 `@escape-key-down.prevent` 或 `@pointer-down-outside.prevent` 拦截对应操作。其余请求会执行 `beforeClose`。回调返回或异步解析为 `false` 时，对话框保持打开。通过 `DialogRoot` 的 `v-model:open` 控制对话框时，由父组件确认关闭并更新状态。

## API 参考

<span id="dialog-根组件"></span>
<span id="dialogtrigger"></span>
<span id="dialogcontent"></span>
<span id="dialogclose"></span>
<span id="dialogenhanced"></span>
<span id="dialogheader-dialogfooter-dialogtitle-dialogdescription-dialogoverlay"></span>
<span id="事件"></span>
<span id="dialog"></span>
<span id="dialogenhanced-事件"></span>
<span id="插槽"></span>
<span id="dialog-1"></span>
<span id="dialogcontent-dialogheader-dialogfooter-dialogtitle-dialogdescription-dialogoverlay-dialogenhanced"></span>

<ComponentApi name="dialog" />

### Reka UI 原语

DialogRoot、DialogTrigger、DialogClose 和 DialogPortal 是示例中直接从 reka-ui 导入的原语；DialogContent、DialogHeader、DialogFooter、DialogTitle、DialogDescription、DialogOverlay 和 DialogEnhanced 是 BrutxUI 组件。DialogEnhanced 需要放在 DialogRoot 提供的上下文中使用。

## 可访问性

- **键盘操作**：按 `Escape` 关闭对话框
- **焦点管理**　对话框会将焦点限制在面板内。默认聚焦的控件完全在可视区外时，打开后先聚焦面板，保留开头的说明。按 `Tab` 或 `Shift + Tab` 切换时，面板会滚动到目标控件。关闭后焦点回到入口。
- **ARIA 属性**：关闭按钮包含屏幕阅读器文本
- **交互元素**：拖拽时自动排除交互元素（Input、Button 等）

将 `drag-handle` 指向标题栏，正文就可以选择文字和触摸滚动。拖动有直角标记的四个角可以调整面板大小。

增强对话框的内容超出可用高度时，在面板内滚动即可访问底部操作。可缩放对话框的关闭按钮和角落手柄固定在面板上。关闭嵌套对话框后，焦点优先回到仍可使用的打开控件。

## 函数式 API

除了声明式组件，Dialog 还提供命令式调用与 Composable 方式，适合在业务逻辑中快速弹出自定义对话框容器。如需结构化确认框、状态图标或输入提示，请参阅独立的 [MessageBox 消息对话框](./message-box.md)。

### showDialog

调用 `showDialog` 以命令式挂载通用的 Dialog 对话框容器：

```ts
import { showDialog } from 'brutx-ui-vue'

const instance = showDialog({
    title: '系统设置',
    description: '查看当前设置后再决定是否修改。',
    content: '你的资料目前为私密状态。',
    size: 'default',
    draggable: true,
    dragHandle: '[data-modal-header]',
    showCloseButton: true,
    onCancel: () => {
        console.log('对话框已关闭')
    },
})

// 手动关闭
// instance.close()
```

**常用参数：**

| 参数 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `title` | `string` | — | 对话框标题 |
| `description` | `string` | — | 对话框描述 |
| `content` | `string \| Component \| VNode \| (() => ...)` | — | 自定义正文内容 |
| `footer` | `string \| Component \| VNode \| (() => ...)` | — | 自定义底部插槽内容 |
| `size` | `'sm' \| 'default' \| 'lg' \| 'xl' \| 'full'` | `'default'` | 对话框尺寸 |
| `draggable` | `boolean` | `false` | 是否开启拖拽 |
| `resizable` | `boolean` | `false` | 是否开启缩放 |
| `fullscreen` | `boolean` | `false` | 是否全屏展示 |
| `zIndex` | `number` | — | 自定义弹层层级 |
| `beforeClose` | `() => boolean \| Promise<boolean>` | — | 返回 `false` 可阻止内置关闭操作 |
| `onCancel` | `() => void` | — | 内置关闭操作获准后调用一次 |

`showDialog()` 返回 `DialogInstance<T>`，包含 `close()`、`destroy()` 方法和 `Promise<DialogResult<T> | undefined>` 类型的 `promise`。内置关闭操作获准后，结果为 `{ action: 'cancel' }`。在服务端调用或由全局清理结束仍未结算的对话框时，结果为 `undefined`。

声明式 Dialog 与 `showDialog()`、`showMessageBox()` 共用当前文档的活动模态层级。默认打开的面板显示在已有模态面板之上。传入 `zIndex` 时，面板与遮罩使用该值。低于已有模态的 `showDialog()` 面板在成为最上层模态后接收指针、焦点和 Escape。

安装 `BrutxUIPlugin` 后，在最外层 `app.runWithContext()` 返回后读取新对话框的 DOM。详见[应用上下文与挂载时机](./message.md#命令式浮层的应用上下文)。

### useDialog（Composable）

在组件中使用 `useDialog` 组合式函数，获得响应式的状态与单例实例管理：

```vue
<script setup lang="ts">
import { Button, useDialog } from 'brutx-ui-vue'

const { show, isOpen } = useDialog()

function showDetails() {
    show({
        title: '当前权限',
        description: '你的资料目前为私密状态。',
        content: '只有你自己可以查看昵称和个人简介。',
    })
}
</script>

<template>
    <Button type="button" variant="primary" :aria-expanded="isOpen" aria-haspopup="dialog" @click="showDetails">
        查看权限
    </Button>
</template>
```

> [!TIP]
> `useDialog` 返回的 `isOpen` 属性为 `Readonly<Ref<boolean>>` 只读响应式视图，状态仅由 Composable 内部统一调度。

### useDialogGeometry（空间几何状态控制器）

当需要对自定义弹窗或浮层实现拖拽、缩放与边界约束时，可直接使用底层的 `useDialogGeometry` 纯空间几何状态控制器：

```ts
import { useDialogGeometry } from 'brutx-ui-vue'

const {
    contentRef,
    position,
    size,
    contentStyle,
    isDragging,
    isResizing,
    onDragStart,
    onResizeStart,
} = useDialogGeometry({
    draggable: true,
    resizable: true,
    bounds: 'viewport',
    minWidth: 320,
    minHeight: 240,
})
```

关闭后仍保留挂载的面板可以传入响应式选项 `useDialogGeometry(() => ({ active: open.value, draggable: true }))`。`active` 默认为 `true`，切换到 `false` 会结束当前拖动或缩放并保留位置和尺寸。

- **纯空间几何职责**：专注管理位置、尺寸、拖拽、缩放、宽高比与视口/父级边界限制，彻底与业务关闭控制流解耦；
- **只读视图契约**：`position` 与 `size` 为只读 Ref，程序化改写请通过 `setPosition` 与 `setSize`。

## 常见问题

**Q: 打开对话框后页面还能滚动怎么办？**

A: 默认情况下 `Dialog` 的 `modal` 属性为 `true`，打开时会锁定背景滚动。如果遇到背景仍可滚动的情况，请确认没有通过 CSS 手动覆盖了 `overflow` 属性，或者检查是否有其他全局样式干扰了对话框的遮罩层行为。

**Q: 如何通过代码控制对话框的打开和关闭？**

A: 使用受控模式：将 `Dialog` 的 `open` 属性绑定到一个 `ref` 变量，然后通过修改该变量来控制对话框状态。也可以监听 `update:open` 事件来响应对话框的关闭操作（如按 Escape 键或点击遮罩层）。

**Q: DialogEnhanced 的拖拽区域不正确，怎样设置拖拽手柄？**

A: 通过 `drag-handle` 属性指定拖拽手柄，可以是 CSS 选择器字符串（如 `".dialog-header"`）或 DOM 元素引用。确保选择器能正确匹配到对话框内的某个元素，只有按住该元素区域才能拖拽。不设置时，默认整个对话框内容区域可拖拽。
