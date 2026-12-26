---
title: Toggle 切换
description: 独立切换按钮，用于表示启用/关闭或选中/未选中状态。
---

# Toggle 切换

基于 reka-ui 的 Toggle 原语构建的新粗野主义风格切换按钮，支持按下状态。

## 预览

<ComponentPreview>
  <ToggleDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="toggle" />

## 用法

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Toggle } from 'brutx-ui-vue'
import { Bold, Italic, Underline } from '@lucide/vue'

const bold = ref(false)
const italic = ref(false)
const underline = ref(false)
</script>

<template>
    <div class="flex flex-wrap items-center gap-2">
        <Toggle v-model="bold" aria-label="加粗">
            <Bold class="size-4" aria-hidden="true" />
        </Toggle>
        <Toggle v-model="italic" aria-label="斜体">
            <Italic class="size-4" aria-hidden="true" />
        </Toggle>
        <Toggle v-model="underline" aria-label="下划线">
            <Underline class="size-4" aria-hidden="true" />
        </Toggle>
    </div>
</template>
```

### 原生表单

提供 `name` 后，按下状态会提交字段值 `true`，未按下时不提交该字段。`required` 要求 Toggle 处于按下状态；禁用或加载中的 Toggle 不参与提交和必填校验。非受控模式默认未按下（`aria-pressed="false"`），可通过 `defaultValue` 设置初始状态。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, Toggle } from 'brutx-ui-vue'

const result = ref('')

function readForm(event: Event) {
    const form = event.currentTarget as HTMLFormElement
    result.value = 'bold = ' + new FormData(form).get('bold')
}
</script>

<template>
    <form class="min-w-0 space-y-3 wrap-anywhere" @submit.prevent="readForm" @reset="result = ''">
        <Toggle name="bold" required @update:model-value="result = ''">加粗</Toggle>
        <div class="flex flex-wrap gap-3">
            <Button type="submit" size="sm">提交</Button>
            <Button type="reset" size="sm" variant="outline">重置</Button>
        </div>
        <p role="status">{{ result }}</p>
    </form>
</template>
```

### Loading 状态

通过 `loading` prop 显示加载指示器（`Loader2` 旋转图标），此时按钮会自动禁用并设置 `aria-busy="true"`，适合异步操作场景。loading 期间原插槽内容会被替换为旋转图标。

```vue
<script setup lang="ts">
import { Toggle } from 'brutx-ui-vue'
import { Bold } from '@lucide/vue'
</script>

<template>
    <Toggle loading aria-label="加粗">
        <Bold class="size-4" aria-hidden="true" />
    </Toggle>
</template>
```

### 无障碍标签

Toggle 不会自动生成默认 `aria-label`。当插槽内容仅为图标时，建议通过 `ariaLabel` prop 提供可读文本，以便屏幕阅读器正确朗读按钮用途。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Toggle } from 'brutx-ui-vue'
import { Bold } from '@lucide/vue'

const bold = ref(false)
</script>

<template>
    <Toggle v-model="bold" aria-label="加粗">
        <Bold class="size-4" aria-hidden="true" />
    </Toggle>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 带背景和小阴影，按下时为主色背景 |
| `outline` | 透明带边框，按下时为辅助色背景 |

## 尺寸

| 尺寸 | 高度 | 最小宽度 | 字体大小 |
|------|------|----------|----------|
| `sm` | `h-8` | `min-w-8` | `text-xs` |
| `default` | `h-10` | `min-w-10` | `text-sm` |
| `lg` | `h-12` | `min-w-12` | `text-sm` |

`required` 在未设置 `name` 时仍参与原生必填校验；只有设置了 `name` 的可用字段才随原生表单提交。

## API 参考

<span id="事件"></span>

<ComponentApi name="toggle" />

## 可访问性

- **键盘操作**：支持 `Space` / `Enter` 触发切换
- **ARIA 属性**：自动管理 `aria-pressed` 状态；`loading` 时设置 `aria-busy="true"`
- **无障碍标签**：Toggle 不会自动生成默认 `aria-label`，当插槽内容仅为图标时，建议通过 `ariaLabel` prop 提供可读文本
