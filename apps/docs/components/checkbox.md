---
title: Checkbox 复选框
description: 复选框组件，带有厚边框和鲜明勾选图标，实现完全的键盘操作支持。
---

# Checkbox 复选框

新粗野主义风格的复选框，基于 reka-ui 的 CheckboxRoot 原语构建，带勾选指示器。

## 预览

<ComponentPreview>
  <CheckboxDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="checkbox" />

## 用法

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">同意条款</Label>
    </div>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 默认背景，标准前景色 |
| `primary` | Primary（珊瑚色）背景 |
| `secondary` | Secondary（薄荷青）背景 |
| `accent` | Accent（黄色）背景 |
| `danger` | Danger（红色）背景 |

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" variant="primary" default-value />
        <Label :for="id">显示预览</Label>
    </div>
</template>
```

## 尺寸

小号控件的方框更紧凑，点击区域与默认尺寸一致。外侧留有间距，方便连续点选相邻选项。

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸 |
| `default` | 默认尺寸 |
| `lg` | 大尺寸 |

## 搭配 Label

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">同意条款与条件</Label>
    </div>
</template>
```

## 禁用状态

```vue
<script setup lang="ts">
import { useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" disabled />
        <Label :for="id" disabled>同步设置</Label>
    </div>
</template>
```

## 不确定状态

将 `checked` 设置为 `'indeterminate'` 可展示不确定状态，此时指示器显示 `Minus`（减号）图标，常用于"部分选中"等层级选择场景。

非受控模式同样支持：`<Checkbox defaultValue="indeterminate" />` 初始渲染 `Minus` 图标且 `aria-checked="mixed"`。按 reka-ui 语义，用户点击后状态切换为 `checked`，不会自动回到不确定态。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>('indeterminate')
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">全选</Label>
    </div>
</template>
```

## API 参考

<span id="事件"></span>

<ComponentApi name="checkbox" />

## 可访问性

- **键盘操作**：支持 `Space` 键切换选中状态
- **名称优先级**：`ariaLabelledby` 优先于 `ariaLabel`，之后使用通过 `Label for` 关联或包裹复选框的可见文本；未提供名称时才使用 locale 屏幕阅读器回退文本
- **焦点管理**：使用 `--brutal-ring` 令牌显示可见聚焦环

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Checkbox } from 'brutx-ui-vue'

const id = useId()
const checked = ref<boolean | 'indeterminate'>(false)
</script>

<template>
    <div class="flex min-w-0 items-center gap-3">
        <Checkbox :id="id" v-model:checked="checked" />
        <Label :for="id">接收营销邮件</Label>
    </div>
</template>
```
