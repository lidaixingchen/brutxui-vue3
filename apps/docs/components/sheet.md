---
title: Sheet 抽屉
description: 滑动抽屉组件，支持从上、下、左、右四个方向滑出。
---

# Sheet 抽屉

新粗野主义风格的侧边面板组件，可从任意边缘滑入。基于 reka-ui 的 Dialog 原语构建。

## 预览

<ComponentPreview>
  <SheetDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="sheet" />

## 用法

切换每周摘要后点击保存。点击取消、按 Esc 或直接关闭抽屉都会放弃本次修改。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import {
    Button, Label, SheetContent, SheetDescription,
    SheetFooter, SheetHeader, SheetTitle, Switch,
} from 'brutx-ui-vue'
import { DialogClose as SheetClose, DialogRoot as Sheet, DialogTrigger as SheetTrigger } from 'reka-ui'

const id = useId()
const enabled = ref(true)
const draft = ref(enabled.value)

function resetDraft(open: boolean) {
    if (open) draft.value = enabled.value
}
</script>

<template>
    <div class="space-y-4">
        <Sheet @update:open="resetDraft">
            <SheetTrigger as-child>
                <Button>打开抽屉</Button>
            </SheetTrigger>
            <SheetContent side="right">
                <SheetHeader>
                    <SheetTitle>通知</SheetTitle>
                    <SheetDescription>保存后，下次打开时会保留当前设置。</SheetDescription>
                </SheetHeader>
                <div class="flex flex-wrap items-center justify-between gap-3 py-5">
                    <Label :for="id" class="min-w-0 wrap-anywhere">每周摘要</Label>
                    <Switch :id="id" v-model="draft" />
                </div>
                <SheetFooter>
                    <SheetClose as-child>
                        <Button variant="outline">取消</Button>
                    </SheetClose>
                    <SheetClose as-child>
                        <Button variant="primary" @click="enabled = draft">保存</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
        <p role="status" aria-atomic="true" class="text-sm font-bold">
            {{ enabled ? '每周摘要已开启' : '每周摘要已关闭' }}
        </p>
    </div>
</template>
```

### 方向变体

| 方向 | 说明 |
|------|------|
| `top` | 从顶部滑入 |
| `bottom` | 从底部滑入 |
| `left` | 从左侧滑入（最大 `sm:max-w-sm`） |
| `right` | 从右侧滑入（默认，最大 `sm:max-w-sm`） |

```vue
<script setup lang="ts">
import { DialogRoot as Sheet, DialogTrigger as SheetTrigger, DialogClose as SheetClose } from 'reka-ui'
import { Button, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from 'brutx-ui-vue'

const positions = [
    { side: 'right', label: '右侧抽屉' },
    { side: 'left', label: '左侧抽屉' },
    { side: 'top', label: '顶部抽屉' },
    { side: 'bottom', label: '底部抽屉' },
] as const
</script>

<template>
    <div class="flex flex-wrap gap-3">
        <Sheet v-for="{ side, label } in positions" :key="side">
            <SheetTrigger as-child>
                <Button variant="outline">{{ label }}</Button>
            </SheetTrigger>
            <SheetContent :side="side">
                <SheetHeader>
                    <SheetTitle>{{ label }}</SheetTitle>
                    <SheetDescription>按 Esc 关闭抽屉，焦点会回到刚才的按钮。</SheetDescription>
                </SheetHeader>
                <SheetFooter>
                    <SheetClose as-child>
                        <Button variant="primary">知道了</Button>
                    </SheetClose>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    </div>
</template>
```

## 子组件

| 组件 | 说明 |
|------|------|
| `Sheet` | 根原语（从 reka-ui 导入 `DialogRoot` 并命名为 Sheet） |
| `SheetTrigger` | 触发原语（从 reka-ui 导入 `DialogTrigger`） |
| `SheetPortal` | 传送容器原语（从 reka-ui 导入 `DialogPortal`） |
| `SheetContent` | 带方向变体的面板内容，内置关闭按钮 |
| `SheetHeader` | 头部容器 |
| `SheetFooter` | 底部容器 |
| `SheetTitle` | 带样式的面板标题，包装 Reka UI DialogTitle |
| `SheetDescription` | 带样式的面板描述，包装 Reka UI DialogDescription |
| `SheetClose` | 关闭原语（从 reka-ui 导入 `DialogClose`） |

## Reka UI 原语

`Sheet`、`SheetTrigger`、`SheetPortal` 和 `SheetClose` 分别是从 `reka-ui` 导入的 `DialogRoot`、`DialogTrigger`、`DialogPortal` 和 `DialogClose` 的本地别名。下方生成 API 中的五个样式组件从 BrutxUI 导入。

`Sheet` 使用布尔值 `open` 和 `v-model:open` 控制打开状态，通过 `update:open` 发出新的布尔状态。`defaultOpen` 设置非受控初始状态，默认 false；`modal` 默认 true。默认插槽用于放置触发器与面板，并提供当前 `open` 状态和 `close()` 方法。

`SheetContent` 将其他属性和事件监听器传给 `DialogContent`。例如 `openAutoFocus` 可在模板中使用 `@open-auto-focus` 监听。内置关闭按钮使用 `sheet.close` 本地化文本；`side="left"` 时位于左上角，其余方向位于右上角。

## API 参考

<span id="sheet"></span>
<span id="sheetcontent"></span>
<span id="sheetheader-sheetfooter-sheettitle-sheetdescription"></span>
<span id="事件"></span>
<span id="sheet-1"></span>
<span id="sheetcontent-1"></span>
<span id="插槽"></span>
<span id="sheetcontent-2"></span>
<span id="sheetheader-sheetfooter-sheettitle-sheetdescription-1"></span>

<ComponentApi name="sheet" />

## 可访问性

- **键盘操作**：支持 `Escape` 关闭面板
- **ARIA 属性**：自动管理 `aria-labelledby`（关联 `SheetTitle`）、`aria-describedby`（关联 `SheetDescription`）
- **焦点管理**　打开后焦点留在抽屉内。首个控件完全在可视区外时，焦点先停在面板上，便于阅读开头的说明。使用 `Tab` 或 `Shift + Tab` 时，抽屉会滚动到目标控件。关闭后焦点回到触发器。
