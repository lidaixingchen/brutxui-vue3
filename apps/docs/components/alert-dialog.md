---
title: AlertDialog 提示对话框
description: 提示对话框组件，用于需要用户明确确认的操作，无障碍适配良好。
---

# AlertDialog 提示对话框

新粗野主义风格的确认对话框，需要用户交互。基于 reka-ui 的 AlertDialog 原语构建。

## 预览

<ComponentPreview>
  <AlertDialogDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="alert-dialog" />

## 用法

删除示例草稿后，入口会变成“恢复草稿”。点击取消或按 `Esc` 可保留草稿当前的状态。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { AlertDialogRoot as AlertDialog, AlertDialogTrigger } from 'reka-ui'
import {
    AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription,
    AlertDialogFooter, AlertDialogCancel, AlertDialogAction, Button,
} from 'brutx-ui-vue'

const removed = ref(false)
const restoring = ref(false)

function prepareAction(open: boolean) {
    if (open) restoring.value = removed.value
}
</script>

<template>
    <AlertDialog @update:open="prepareAction">
        <AlertDialogTrigger as-child>
            <Button :variant="removed ? 'outline' : 'danger'">
                {{ removed ? '恢复草稿' : '删除草稿' }}
            </Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>
                    {{ restoring ? '恢复草稿？' : '删除草稿？' }}
                </AlertDialogTitle>
                <AlertDialogDescription>
                    {{ restoring
                        ? '将示例草稿放回预览。'
                        : '仅删除这份示例草稿。你可以在预览中恢复它。' }}
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>取消</AlertDialogCancel>
                <AlertDialogAction :variant="restoring ? 'primary' : 'danger'" @click="removed = !restoring">
                    {{ restoring ? '恢复' : '删除' }}
                </AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
    </AlertDialog>
    <p role="status" aria-atomic="true" class="mt-4 text-sm font-bold">
        {{ removed ? '示例草稿已删除' : '示例草稿已保存' }}
    </p>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `AlertDialog` | 根组件（需从 reka-ui 导入：`import { AlertDialogRoot as AlertDialog } from 'reka-ui'`） |
| `AlertDialogTrigger` | 打开对话框的按钮（需从 reka-ui 导入：`import { AlertDialogTrigger } from 'reka-ui'`） |
| `AlertDialogPortal` | 传送门组件（需从 reka-ui 导入：`import { AlertDialogPortal } from 'reka-ui'`） |
| `AlertDialogContent` | 对话框内容面板 |
| `AlertDialogHeader` | 标题和描述的头部容器 |
| `AlertDialogFooter` | 操作按钮的底部容器 |
| `AlertDialogTitle` | 对话框标题 |
| `AlertDialogDescription` | 对话框描述文本 |
| `AlertDialogAction` | 确认操作按钮 |
| `AlertDialogCancel` | 关闭对话框的取消按钮 |

## API 参考

<span id="alertdialogcontent"></span>
<span id="alertdialogheader"></span>
<span id="alertdialogfooter"></span>
<span id="alertdialogtitle"></span>
<span id="alertdialogdescription"></span>
<span id="alertdialogaction"></span>
<span id="alertdialogcancel"></span>
<span id="插槽"></span>

<ComponentApi name="alert-dialog" />

### Reka UI 原语

`AlertDialogRoot`（示例中命名为 `AlertDialog`）、`AlertDialogTrigger` 和 `AlertDialogPortal` 从 `reka-ui` 导入。上方 API 清单覆盖 BrutxUI 的七个公开子组件；`AlertDialogContent` 已在内部组合 Portal 和遮罩层，额外的属性及监听器会转发到内容原语，例如 `aria-*`、`data-*`、`style` 和 `@escape-key-down`。

`AlertDialogCancel` 使用 `outline` 按钮变体。`AlertDialogTitle` 通过默认插槽提供标题；请写明要确认的操作。标题为空或仅包含空白时使用语言包的 `dialog.alertTitle`，默认为“操作确认”。

### 原生属性与事件

`AlertDialogAction` 和 `AlertDialogCancel` 显式继承 Reka `PrimitiveProps` 和 Vue `ButtonHTMLAttributes` 的属性。API 清单保留这些继承成员，包括 HTML 属性、ARIA 属性和 `on*` 事件监听器。默认根元素是 `button`，其类型回退为 `button`；使用 `as` 或 `asChild` 时，属性的实际效果取决于渲染元素。例如，媒体事件需要媒体根元素，表单事件发生在表单上，ARIA 状态须符合当前元素角色。

`onClick` 等监听器可在模板中写为 `@click`。激活 `AlertDialogAction` 会请求关闭对话框，异步处理函数不会延迟该关闭请求；需要业务决定关闭时机时，通过 `AlertDialogRoot` 的受控 `open` 状态管理。

继承属性的语义可查阅 [HTML 按钮属性](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/button) 与 [RDFa 属性定义](https://www.w3.org/TR/rdfa-core/#s_syntax)。`autosave`、`results` 等浏览器扩展的适用范围见 [Safari HTML 属性参考](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariHTMLRef/Articles/Attributes.html)。

## 可访问性

- **键盘操作**：按 `Escape` 关闭对话框；`AlertDialogCancel` 点击后关闭对话框；`AlertDialogAction` 确认并关闭对话框
- **ARIA 属性**：对话框使用语义化的 `role="alertdialog"` 属性
- **焦点管理**　打开后优先聚焦取消按钮。如果取消按钮缺失、无法聚焦或完全在可视区外，焦点先停在面板上。使用 `Tab` 或 `Shift + Tab` 时，面板会滚动到目标控件。需要自定义初始焦点时，使用 `@open-auto-focus.prevent` 并主动聚焦面板内的目标。
