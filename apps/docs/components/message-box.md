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

通过 `v-model:open` 控制显示与隐藏：

```vue
<script setup>
import { ref } from 'vue'
import { MessageBox, Button } from 'brutx-ui-vue'

const isOpen = ref(false)

function handleConfirm() {
    console.log('操作已确认')
}
</script>

<template>
    <Button @click="isOpen = true">打开确认对话框</Button>
    <MessageBox
        v-model:open="isOpen"
        title="重要提醒"
        message="该操作将永久同步所有配置，确定继续吗？"
        type="warning"
        @confirm="handleConfirm"
    />
</template>
```

### 命令式便捷函数

无需在模板中放置组件，直接调用函数触发：

```vue
<script setup>
import { showConfirm, showAlert, showPrompt } from 'brutx-ui-vue'

async function handleConfirm() {
    const isConfirmed = await showConfirm('确定要删除选中的项目吗？')
    if (isConfirmed) {
        console.log('已确认删除')
    }
}

async function handleAlert() {
    await showAlert('操作执行成功！')
}

async function handlePrompt() {
    const result = await showPrompt('请输入新的项目名称', {
        inputValue: 'My Project',
        inputPattern: /^[A-Za-z0-9_-]+$/,
        inputErrorMessage: '名称仅支持字母、数字、下划线与中划线',
    })

    if (result.action === 'confirm') {
        console.log('输入内容:', result.value)
    }
}
</script>

<template>
    <div class="flex flex-wrap gap-3">
        <button @click="handleConfirm">确认对话框 (showConfirm)</button>
        <button @click="handleAlert">提示对话框 (showAlert)</button>
        <button @click="handlePrompt">输入提示框 (showPrompt)</button>
    </div>
</template>
```

### 组合式 API (useMessageBox)

在组件内通过 `useMessageBox` 获取响应式的调用方法：

```vue
<script setup>
import { useMessageBox } from 'brutx-ui-vue'

const { confirm, prompt, alert } = useMessageBox()

async function deleteRecord() {
    const confirmed = await confirm('确认删除当前记录？', {
        title: '删除警示',
        confirmButtonText: '确定删除',
        cancelButtonText: '暂不删除',
    })
    if (confirmed) {
        // 执行删除操作
    }
}
</script>

<template>
    <button @click="deleteRecord">删除记录</button>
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

在需要用户输入信息的场景下，开启 `showInput` 并传入 `inputPattern` 正则表达式。当输入不符合正则规则时，点击确认将自动阻断并展示 `inputErrorMessage`：

```vue
<script setup>
import { showPrompt } from 'brutx-ui-vue'

async function renameFile() {
    const result = await showPrompt('请输入新的文件名：', {
        title: '重命名文件',
        inputPlaceholder: '如 index.ts',
        inputPattern: /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]+$/,
        inputErrorMessage: '请输入带合法扩展名的文件名',
    })

    if (result.action === 'confirm') {
        console.log('新文件名:', result.value)
    }
}
</script>
```

## API 参考

<span id="messagebox-组件"></span>
<span id="事件"></span>

<ComponentApi name="message-box" />

## 可访问性

- **键盘导航**：按 `Escape` 键可快速退出并关闭对话框，在多层弹层叠加时优先分发至活动栈顶层实例。
- **焦点捕获与锁定**：对话框打开时，焦点自动锁定在弹窗内部（优先聚焦确认按钮或 Prompt 输入框），关闭后自动恢复失焦前 DOM 节点的焦点。
- **ARIA 语义**：内置 `role="alertdialog"` / `role="dialog"` 语义角色，支持屏幕阅读器完整朗读标题与正文。
- **高对比度可见性**：严格基于 Neo-Brutalism 3px 高反差黑边框与明晰的主题状态色板，满足 WCAG AAA 级色彩对比度标准。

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
