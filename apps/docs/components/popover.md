---
title: Popover 弹出层
description: 浮层弹出框，支持在指定元素周围展示复杂的气泡内容。
---

# Popover 弹出层

新粗野主义风格的弹出层组件，用于显示锚定到触发元素的浮动内容。基于 reka-ui 的 `PopoverRoot` 构建，支持模态/非模态模式、自定义锚点定位。

## 预览

<ComponentPreview>
  <PopoverDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="popover" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Kbd } from 'brutx-ui-vue'
import { Popover, PopoverContent, PopoverTrigger } from 'brutx-ui-vue/popover'

const open = ref(false)
</script>

<template>
    <Popover v-model:open="open">
        <PopoverTrigger as-child>
            <Button>键盘操作</Button>
        </PopoverTrigger>
        <PopoverContent class="grid gap-4">
            <p class="text-sm font-medium">
                <Kbd>Esc</Kbd> 关闭面板并返回按钮。
            </p>
            <Button variant="outline" size="sm" @click="open = false">
                知道了
            </Button>
        </PopoverContent>
    </Popover>
</template>
```

## 局部主题

`PopoverContent` 默认传送到 `body`，并继承触发器所在作用域的主题预设、暗色模式和 `--brutal-*` 令牌。弹层打开期间，祖先的主题类名或内联令牌变化也会同步。同一触发器节点经 Teleport 移入另一作用域时，弹层会跟随新的祖先主题。嵌套 Popover 与基于 Popover 的 ColorPicker 同样遵循此规则。

内容面板自身的 `class` 和内联令牌可进一步覆盖继承值。详见[主题与令牌](/guide/theme#弹层的局部主题)。

## 子组件

| 组件 | 说明 |
|------|------|
| `Popover` | 封装 Reka UI 的 `PopoverRoot`，管理打开状态 |
| `PopoverTrigger` | 打开弹出层的按钮 |
| `PopoverContent` | 弹出层内容面板 |
| `PopoverAnchor` | 从 `reka-ui` 导入的定位锚点 |

### 触发器标识

`PopoverTrigger` 会自动生成标识，也可以传入 `id`。面板默认用触发器命名。在 `PopoverContent` 上设置 `aria-label` 或 `aria-labelledby` 可以指定面板名称。展开时，触发器的 `aria-controls` 指向面板。

## API 参考

<span id="popover-根组件"></span>
<span id="popovertrigger-触发器"></span>
<span id="popovercontent-内容面板"></span>
<span id="popoveranchor-锚点"></span>
<span id="事件"></span>
<span id="popover-根组件事件"></span>
<span id="popovercontent-事件"></span>
<span id="插槽"></span>
<span id="popover-根组件插槽"></span>
<span id="popovertrigger-popovercontent-popoveranchor-插槽"></span>

<ComponentApi name="popover" />

### Reka UI 原语的扩展能力

`Popover` 包装 Reka UI 的 `PopoverRoot`。`PopoverTrigger` 和 `PopoverContent` 包装对应原语，`PopoverAnchor` 从 `reka-ui` 导入。展开 HTML 属性、ARIA 属性或原生事件可查看透传成员。

外部交互由 `Popover` 的 `modal` 控制。`PopoverContent` 将监听器透传给对应原语。例如，表中的 `onOpenAutoFocus` 在模板中写作 `@open-auto-focus`，`onInteractOutside` 写作 `@interact-outside`。

## 可访问性

- 在触发器上按 `Enter` 或空格打开对话框。按 `Escape` 关闭并返回触发器。
- 默认聚焦第一个可用控件。仅有文字、操作全部禁用或首个控件显示不全时，焦点先停在面板上，便于从头阅读。用 `Page Down` 和 `Page Up` 上下翻页。
- 按 `Tab` 和 `Shift+Tab` 在操作间切换。需要指定初始焦点时，在 `PopoverContent` 上使用 `@open-auto-focus.prevent` 并在处理函数中聚焦目标元素。
- 点击外部区域可以关闭面板。启用模态模式时，面板外的控件暂时无法操作。

## 与 Popconfirm 的关系

[Popconfirm 气泡确认框](/components/popconfirm) 本质上是 Popover + 确认/取消按钮的组合封装。它内部直接使用 `Popover`/`PopoverTrigger`/`PopoverContent`，并附加了 `TriangleAlert` 警告图标和确认/取消按钮逻辑。

### 何时使用 Popconfirm

- 只需要简单的"确认/取消"二选一操作
- 希望开箱即用，不需要自行组装按钮和事件
- 需要一致的危险操作确认体验

### 何时使用 Popover 手动组合

- 需要自定义按钮文案、样式或布局
- 需要在弹出层中放置表单、列表等复杂内容
- 需要更细粒度地控制打开/关闭时机

下面两种操作共用一份草稿。可以用确认框归档，再用自定义面板还原。取消会保留当前状态。

```vue
<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'
import { Popover, PopoverContent, PopoverTrigger } from 'brutx-ui-vue/popover'

const open = ref(false)
const archived = ref(false)
const action = computed(() => archived.value ? '还原' : '归档')
const question = computed(() => archived.value ? '还原这份草稿？' : '归档这份草稿？')

function confirm() {
    archived.value = !archived.value
    open.value = false
}
</script>

<template>
    <p role="status">{{ archived ? '草稿已归档' : '草稿在收件箱中' }}</p>
    <div class="mt-3 flex flex-wrap gap-3">
        <Popconfirm :title="question" :confirm-button-text="action" @confirm="confirm">
            <Button>{{ action }}</Button>
        </Popconfirm>

        <Popover v-model:open="open">
            <PopoverTrigger as-child>
                <Button variant="outline">自定义确认</Button>
            </PopoverTrigger>
            <PopoverContent :aria-label="question">
                <p class="font-black">{{ question }}</p>
                <form class="mt-3 flex flex-wrap justify-end gap-2" @submit.prevent="confirm">
                    <Button type="button" size="sm" variant="outline" @click="open = false">取消</Button>
                    <Button type="submit" size="sm">{{ action }}</Button>
                </form>
            </PopoverContent>
        </Popover>
    </div>
</template>
```
