---
title: NumberInput 数字输入框
description: 数字微调输入框组件，带有一对粗野主义的加减控制按钮，提供两种加减按钮的排版布局。
---

# NumberInput 数字输入框

用于录入数字的文本框，内置了长按加减按钮连续滚动的逻辑，并支持最大值、最小值、精度步长调整。

## 预览

<ComponentPreview>
  <NumberInputDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="number-input" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { NumberInput } from 'brutx-ui-vue'

const count = ref<number | null>(5)
</script>

<template>
    <NumberInput v-model="count" aria-label="数量" :min="0" :max="10" :step="1" />
</template>
```

## 变体

NumberInput 提供两种按钮排版形态，通过 `layout` 属性配置：

| 布局属性 | 排版说明 |
|----------|----------|
| `split` (默认) | **双侧分立式**：减号按钮在输入框左侧，加号按钮在右侧，极具粗野对称感。 |
| `stacked` | **右侧堆叠式**：加减上下按钮成组排列在右边。 |

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, NumberInput } from 'brutx-ui-vue'

const id = useId()
const counts = ref<Record<'split' | 'stacked', number | null>>({ split: 10, stacked: 20 })
</script>

<template>
    <div class="space-y-4">
        <div class="space-y-2">
            <Label :for="`${id}-split`">双侧按钮</Label>
            <NumberInput :id="`${id}-split`" v-model="counts.split" layout="split" />
        </div>
        <div class="space-y-2">
            <Label :for="`${id}-stacked`">堆叠按钮</Label>
            <NumberInput :id="`${id}-stacked`" v-model="counts.stacked" layout="stacked" />
        </div>
    </div>
</template>
```

### 边框样式变体

通过 `variant` 属性设置不同的边框样式，用于表单验证状态反馈：

| 变体 | 说明 |
|------|------|
| `default` | 标准边框 |
| `error` | 错误边框，聚焦时使用危险色阴影 |
| `success` | 成功边框，聚焦时使用成功色阴影 |

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, NumberInput } from 'brutx-ui-vue'

const id = useId()
const counts = ref<Record<'default' | 'error' | 'success', number | null>>({ default: 10, error: 20, success: 30 })
</script>

<template>
    <div class="space-y-4">
        <div class="space-y-2">
            <Label :for="`${id}-default`">默认</Label>
            <NumberInput :id="`${id}-default`" v-model="counts.default" variant="default" />
        </div>
        <div class="space-y-2">
            <Label :for="`${id}-error`">错误</Label>
            <NumberInput :id="`${id}-error`" v-model="counts.error" variant="error" />
        </div>
        <div class="space-y-2">
            <Label :for="`${id}-success`">成功</Label>
            <NumberInput :id="`${id}-success`" v-model="counts.success" variant="success" />
        </div>
    </div>
</template>
```

## API 参考

<span id="事件"></span>

<ComponentApi name="number-input" />

## 提交与步进

- 清空后按 Enter 或离开输入框会提交 `null`。绑定值及 `update:modelValue` 处理器的参数类型使用 `number | null`。该字段的表单值为空，必填时校验失败。受控模式下由父组件决定最终值。表单重置会恢复非受控字段的初始值或受控字段当前的父组件值。
- 步进按钮、方向键和滚轮按同一规则调整数值。关闭步长对齐时，最后一步可停在 `min` 或 `max`。显示精度可以通过 `formatOptions` 设置，步进和原生表单提交保留范围内的实际数值。

## 可访问性

- **键盘操作**：输入框支持 Tab 键聚焦、方向键 Up/Down 步进、Page Up/Page Down 大步调整、Home/End 跳到边界，加减按钮支持 Enter/Space 键触发。只读时保留焦点和表单值，所有调整方式均停止写入
- **ARIA 属性**：加减按钮自动设置 `aria-label`（如"增加"/"减少"），输入框设置 `aria-valuemin`、`aria-valuemax`、`aria-valuenow` 属性
- **可访问名称**：可用关联 `id` 的原生标签、`aria-label` 或 `aria-labelledby` 命名数值输入框；同时提供 `aria-label` 和 `aria-labelledby` 时，以 `aria-labelledby` 为准。其他 ARIA 和原生输入属性会传给数值输入控件
- **表单集成**：支持 `name`、`required`、`disabled`、`readonly` 等原生表单属性，与表单验证兼容
- **焦点管理**：`focusOnChange` 属性控制值变化时是否自动聚焦，`disabled` 状态下禁止所有交互
- **动效与音效降级**：数值变化触发的 Drum Ticker 滚轮微动效在 `prefers-reduced-motion` 下自动停用；`sound` 音效遵循浏览器自动播放策略，未交互前不发声
