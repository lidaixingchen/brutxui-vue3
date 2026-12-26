---
title: Toggle Group 切换组
description: 切换按钮组，支持单选或多选组合，适合控制视图或排版。
---

# Toggle Group 切换组

基于 reka-ui 的 ToggleGroup 原语构建的新粗野主义风格切换按钮组，支持单选或多选。变体和尺寸通过 provide/inject 下发给所有子项，支持水平和垂直排列方向。

## 预览

<ComponentPreview>
  <ToggleGroupDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="toggle-group" />

## 用法

### 单选

`type="single"` 时只能选中一个按钮，`modelValue` 为 `string`。

同一个更新事件支持两种选择模式，严格 TypeScript 模板中可用联合类型声明绑定值。单选时事件传出字符串，多选时传出字符串数组。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'
import { AlignLeft, AlignCenter, AlignRight } from '@lucide/vue'

const align = ref<string | string[]>('left')
</script>

<template>
    <ToggleGroup v-model="align" type="single" aria-label="段落对齐">
        <ToggleGroupItem value="left" aria-label="左对齐">
            <AlignLeft class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="center" aria-label="居中对齐">
            <AlignCenter class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="right" aria-label="右对齐">
            <AlignRight class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
    </ToggleGroup>
</template>
```

### 多选

`type="multiple"` 时可以同时选中多个按钮，`modelValue` 为 `string[]`。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'
import { Bold, Italic, Underline } from '@lucide/vue'

const styles = ref<string | string[]>([])
</script>

<template>
    <ToggleGroup v-model="styles" type="multiple" aria-label="文本格式">
        <ToggleGroupItem value="bold" aria-label="加粗">
            <Bold class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="italic" aria-label="斜体">
            <Italic class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
        <ToggleGroupItem value="underline" aria-label="下划线">
            <Underline class="size-4" aria-hidden="true" />
        </ToggleGroupItem>
    </ToggleGroup>
</template>
```

### 排列方向

通过 `orientation` 属性控制排列方向。`vertical` 时容器使用 `flex-col`，并透传给 reka-ui 原语设置 `aria-orientation`。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'

const styles = ref<string | string[]>([])
</script>

<template>
    <ToggleGroup v-model="styles" type="multiple" orientation="vertical" aria-label="文本格式">
        <ToggleGroupItem value="bold">加粗</ToggleGroupItem>
        <ToggleGroupItem value="italic">斜体</ToggleGroupItem>
        <ToggleGroupItem value="underline">下划线</ToggleGroupItem>
    </ToggleGroup>
</template>
```

### 原生表单

提供 `name` 后，单选组按 `name=value` 提交选中项；多选组使用 `name[0]`、`name[1]` 等字段名提交各项。`required` 要求至少选择一项；禁用整组时不提交字段，也不参与必填校验。非受控模式可用 `defaultValue` 设置初始选项。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button, ToggleGroup, ToggleGroupItem } from 'brutx-ui-vue'

const result = ref('')

function readForm(event: Event) {
    const form = event.currentTarget as HTMLFormElement
    result.value = 'alignment = ' + new FormData(form).get('alignment')
}
</script>

<template>
    <form class="min-w-0 space-y-3 wrap-anywhere" @submit.prevent="readForm" @reset="result = ''">
        <ToggleGroup type="single" name="alignment" required aria-label="段落对齐" @update:model-value="result = ''">
            <ToggleGroupItem value="left">左对齐</ToggleGroupItem>
            <ToggleGroupItem value="center">居中</ToggleGroupItem>
        </ToggleGroup>
        <div class="flex flex-wrap gap-3">
            <Button type="submit" size="sm">提交</Button>
            <Button type="reset" size="sm" variant="outline">重置</Button>
        </div>
        <p role="status">{{ result }}</p>
    </form>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 带背景和小阴影，按下时为主色背景 |
| `outline` | 透明带边框，按下时为辅助色背景 |

变体在 `ToggleGroup` 上设置，会通过 provide/inject 下发给所有 `ToggleGroupItem`，子项也可单独覆盖。

## 尺寸

| 尺寸 | 高度 | 最小宽度 | 字体大小 |
|------|------|----------|----------|
| `sm` | `h-8` | `min-w-8` | `text-xs` |
| `default` | `h-10` | `min-w-10` | `text-sm` |
| `lg` | `h-12` | `min-w-12` | `text-sm` |

## 子组件

| 组件 | 说明 |
|------|------|
| `ToggleGroup` | 根组件，管理选中状态和组配置 |
| `ToggleGroupItem` | 子项按钮，继承父组件的变体和尺寸 |

`required` 在未设置 `name` 时仍参与原生必填校验；只有设置了 `name` 的可用字段才随原生表单提交。

## API 参考

<span id="togglegroup"></span>
<span id="togglegroupitem"></span>
<span id="事件"></span>
<span id="插槽"></span>
<span id="togglegroup-插槽"></span>
<span id="togglegroupitem-插槽"></span>

<ComponentApi name="toggle-group" />

## 可访问性

- **ARIA 属性**：自动管理 `aria-pressed` 状态，`vertical` 方向时设置 `aria-orientation="vertical"`
- **键盘操作**：支持方向键在组内导航，`Space` / `Enter` 切换选中状态
