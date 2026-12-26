---
title: MessageBox 消息对话框
description: 结构化反馈对话框，支持确认提示、状态图标、输入验证与Promise 结果。
---

# MessageBox 消息对话框

新粗野主义风格的结构化反馈对话框组件，基于 reka-ui 的 Dialog 原语构建。支持确认弹窗、状态图标、Prompt 输入校验，提供声明式组件、命令式函数（`showMessageBox` / `showConfirm` / `showAlert` / `showPrompt`）与 Composable（`useMessageBox`）三种调用方式。

## 预览

<ComponentPreview>
  <MessageBoxDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="message-box" />

## 用法

### 声明式组件用法

用 `v-model:open` 控制对话框。确认和取消后，触发按钮下方会显示本次选择。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, MessageBox } from 'brutx-ui-vue'

const isOpen = ref(false)
const result = ref('')

function openDialog(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    isOpen.value = true
}
</script>

<template>
    <Button type="button" variant="primary" aria-haspopup="dialog" @click="openDialog" :aria-expanded="isOpen">
        同步配置
    </Button>
    <MessageBox
        v-model:open="isOpen"
        title="同步配置？"
        message="这会覆盖其他设备上的设置。"
        type="warning"
        confirm-button-text="同步"
        @confirm="result = '已确认同步'"
        @cancel="result = '已取消同步'"
    />
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ result }}</p>
</template>
```

### 命令式便捷函数

三个快捷函数分别返回确认结果、等待提示关闭、读取输入。重命名后，点击“详情”可查看新名称。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, showConfirm, showAlert, showPrompt } from 'brutx-ui-vue'

const project = ref('my-project')
const result = ref('')

function focusTrigger(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
}

async function archive() {
    const confirmed = await showConfirm('归档当前项目？')
    result.value = confirmed ? '已确认归档' : '已取消归档'
}

async function showDetails() {
    await showAlert(project.value, { title: '项目名称' })
    result.value = '已关闭项目详情'
}

async function rename() {
    const response = await showPrompt('输入新的项目名称', {
        inputValue: project.value,
        inputPattern: /^[A-Za-z0-9_-]+$/,
        inputErrorMessage: '请使用字母、数字、下划线或连字符',
    })
    if (response.action === 'confirm' && response.value) {
        project.value = response.value
        result.value = project.value
    } else {
        result.value = '已保留项目名称'
    }
}
</script>

<template>
    <div class="flex flex-wrap gap-3">
        <Button type="button" variant="outline" aria-haspopup="dialog" @click="archive" @click.capture="focusTrigger">归档</Button>
        <Button type="button" variant="outline" aria-haspopup="dialog" @click="showDetails" @click.capture="focusTrigger">详情</Button>
        <Button type="button" variant="outline" aria-haspopup="dialog" @click="rename" @click.capture="focusTrigger">重命名</Button>
    </div>
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ result }}</p>
</template>
```

### 组合式 API (useMessageBox)

在组件的 `setup` 中调用 `useMessageBox()`，可让点击事件创建的弹窗沿用当前组件的语言设置，包括关闭、确认和取消按钮。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, useMessageBox } from 'brutx-ui-vue'

const { confirm } = useMessageBox()
const result = ref('')

async function clearDraft(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    const confirmed = await confirm('清空草稿后将丢失未保存的修改。', {
        title: '清空草稿？',
        confirmButtonText: '清空',
        cancelButtonText: '保留',
    })
    result.value = confirmed ? '已选择清空' : '已保留草稿'
}
</script>

<template>
    <Button type="button" variant="danger" aria-haspopup="dialog" @click="clearDraft">清空草稿</Button>
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ result }}</p>
</template>
```

## 类型变体

支持 4 种类型变体，对应粗黑边框的新粗野主义状态色板：

| 类型 (`type`) | 状态色板 | 适用场景 |
|---------------|----------|----------|
| `info` | `bg-brutal-info text-brutal-info-foreground` | 常规消息通知与一般确认 |
| `success` | `bg-brutal-success text-brutal-success-foreground` | 操作成功完成提示 |
| `warning` | `bg-brutal-accent text-brutal-accent-foreground` | 破坏性或不可撤销操作二次确认（`showConfirm` 默认） |
| `error` | `bg-brutal-destructive text-brutal-destructive-foreground` | 严重异常阻断与错误提示 |

## Prompt 输入框与正则校验

`showPrompt` 会启用输入框。声明式组件可设置 `showInput`。示例要求文件名包含一个扩展名，试着输入 `draft`，看到提示后再改为 `draft.md` 并按 `Enter`。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, showPrompt } from 'brutx-ui-vue'

const filename = ref('index.ts')

async function renameFile(event: MouseEvent) {
    if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus({ preventScroll: true })
    const result = await showPrompt('输入带扩展名的文件名', {
        title: '重命名文件',
        inputValue: filename.value,
        inputPattern: /^[A-Za-z0-9_-]+\.[A-Za-z0-9]+$/,
        inputErrorMessage: '请输入一个文件名和扩展名，例如 index.ts',
    })
    if (result.action === 'confirm' && result.value) filename.value = result.value
}
</script>

<template>
    <Button type="button" variant="primary" aria-haspopup="dialog" @click="renameFile">重命名文件</Button>
    <p role="status" class="mt-3 wrap-anywhere font-bold">{{ filename }}</p>
</template>
```

## API 参考

<span id="messagebox-组件"></span>
<span id="事件"></span>

<ComponentApi name="message-box" />

## 可访问性

- 长消息的首个操作在可视区外时，焦点会留在面板上，方便从开头阅读。按 `Tab` 可进入操作区。
- 按 `Escape` 关闭当前最上层的对话框。关闭后，焦点会返回仍可聚焦的触发元素。
- 输入提示框打开后，焦点默认落在输入框。校验失败时，输入框重新获得焦点，并通过 `aria-describedby` 关联错误提示。修改后可按 `Enter` 再次提交。
- 输入框使用消息正文作为可访问名称，省略正文时使用标题。声明式组件可在 `@open-auto-focus` 中调用 `event.preventDefault()` 并自行设置焦点。

## 命令式与 Composable API

### showMessageBox(options)

`showMessageBox(options)` 与 `useMessageBox().show(options)` 均返回 `MessageBoxInstance`。

```ts
import { showMessageBox, type MessageBoxResult } from 'brutx-ui-vue'

const { promise } = showMessageBox({
    title: '系统通知',
    message: '核心服务已成功升级。',
    type: 'success',
})

const result: MessageBoxResult = await promise
// result.action 取值：'confirm' | 'cancel' | 'destroy'
```

安装 `BrutxUIPlugin` 后，在最外层 `app.runWithContext()` 返回后读取新对话框的 DOM。详见[应用上下文与挂载时机](./message.md#命令式浮层的应用上下文)。

### Promise 结果

`MessageBoxInstance.promise` 在关闭或销毁时兑现为 `MessageBoxResult`。首次挂载失败时，仍待结算的 Promise 会拒绝。

```ts
export type MessageBoxAction = 'confirm' | 'cancel' | 'destroy'

export interface MessageBoxResult {
    action: MessageBoxAction
    /** 输入框确认时的值（Prompt 模式） */
    value?: string
}
```

| `action` | 触发方式 |
| --- | --- |
| `confirm` | 点击确认按钮。输入模式下带有 `value`。 |
| `cancel` | 取消按钮、Escape、遮罩、关闭按钮、无参 `close()` 或 SSR。 |
| `destroy` | 无参 `destroy()` 或 `destroyBrutxUI()` 全局清理。 |

调用 `close(result)` 或 `destroy(result)` 可以显式传入结果。Promise 采用首次接受的结果，离场期间的销毁和全局清理仍会移除实例。

`showConfirm` 和 `useMessageBox().confirm` 只在结果为 `confirm` 时兑现 `true`。`showPrompt` 和 `useMessageBox().prompt` 兑现同一个 `MessageBoxResult`。`showAlert` 和 `useMessageBox().alert` 在关闭或销毁后兑现 `void`。

## 常见问题

**Q: MessageBox 与其他模态浮层混用时，如何确定显示层级？**

A: 同一文档中的声明式 Dialog、AlertDialog、Sheet、MessageBox 和命令式弹窗共用活动层级。默认打开的 MessageBox 显示在已有模态面板之上。显式 `zIndex` 同时设置面板与遮罩。低于已有模态的 MessageBox 保持绘制，成为最上层模态后才接收指针、焦点和 Escape。命令式 MessageBox 关闭后，只要调用元素仍可聚焦且属于当前顶层模态（包括它的 Portal 浮层），或文档已无活动模态，焦点就会回到该元素。调用元素失效时，由顶层模态保留或接收焦点。

**Q: 在 SSR / 服务端渲染环境下调用会报错吗？**

A: 在 SSR 中，`showMessageBox` 和 `useMessageBox().show` 返回的句柄立即兑现 `{ action: 'cancel' }`。对应的确认、输入和提示快捷方法分别兑现 `false`、`{ action: 'cancel' }` 和 `void`。
