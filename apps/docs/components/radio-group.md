---
title: Radio Group 单选组
description: 单选按钮组组件，用于在互斥选项中进行单项选择。
---

# Radio Group 单选组

基于 reka-ui 的 RadioGroup 原语构建的新粗野主义风格单选组，用于单项选择。

## 预览

<ComponentPreview>
  <RadioGroupDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="radio-group" />

## 用法

为每个单选项生成唯一的 `id`，再通过 `Label` 的 `for` 属性关联选项。点击标签即可选中对应选项。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { RadioGroup, RadioGroupItem, Label } from 'brutx-ui-vue'

const selected = ref('comfortable')
const groupLabelId = useId()
const defaultId = useId()
const comfortableId = useId()
const compactId = useId()
</script>

<template>
    <p :id="groupLabelId">布局密度</p>
    <RadioGroup v-model="selected" :aria-labelledby="groupLabelId" orientation="vertical">
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="defaultId" value="default" />
            <Label :for="defaultId">默认</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="comfortableId" value="comfortable" />
            <Label :for="comfortableId">舒适</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="compactId" value="compact" />
            <Label :for="compactId">紧凑</Label>
        </div>
    </RadioGroup>
</template>
```

### 可访问性标签

通过 `ariaLabel` 为单选组提供可读名称，便于屏幕阅读器识别分组用途。当没有可见的分组标题（如 `Label` 或字段集标题）时尤为有用。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { RadioGroup, RadioGroupItem, Label } from 'brutx-ui-vue'

const density = ref('comfortable')
const defaultId = useId()
const comfortableId = useId()
const compactId = useId()
</script>

<template>
    <RadioGroup v-model="density" aria-label="布局密度" orientation="vertical">
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="defaultId" value="default" />
            <Label :for="defaultId">默认</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="comfortableId" value="comfortable" />
            <Label :for="comfortableId">舒适</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="compactId" value="compact" />
            <Label :for="compactId">紧凑</Label>
        </div>
    </RadioGroup>
</template>
```

## 变体

| 变体 | 说明 |
|------|------|
| `default` | 默认风格，选中时使用 Primary（珊瑚色）背景 |
| `secondary` | 选中时使用 Secondary 背景 |
| `accent` | 选中时使用 Accent 背景 |
| `success` | 选中时使用 Success 背景 |
| `danger` | 选中时使用 Danger 背景 |

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { RadioGroup, RadioGroupItem, Label } from 'brutx-ui-vue'

const action = ref('keep')
const keepId = useId()
const deleteId = useId()
</script>

<template>
    <RadioGroup v-model="action" aria-label="文件操作" orientation="vertical">
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="keepId" value="keep" />
            <Label :for="keepId">保留</Label>
        </div>
        <div class="flex items-center gap-3">
            <RadioGroupItem :id="deleteId" value="delete" variant="danger" />
            <Label :for="deleteId">删除</Label>
        </div>
    </RadioGroup>
</template>
```

## 尺寸

小号控件的方框更紧凑，点击区域与默认尺寸一致。外侧留有间距，方便连续点选相邻选项。

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸（20 × 20） |
| `default` | 默认尺寸（24 × 24） |
| `lg` | 大尺寸（28 × 28） |

## 子组件

| 组件 | 说明 |
|------|------|
| `RadioGroup` | 根容器，管理选中状态和键盘导航 |
| `RadioGroupItem` | 单选项，每个选项对应一个可选值 |

## API 参考

<span id="radiogroup"></span>
<span id="radiogroupitem"></span>
<span id="事件"></span>
<span id="radiogroup-1"></span>

<ComponentApi name="radio-group" />

## 可访问性

- **键盘操作**：方向键在单选项之间导航，空格键选中当前聚焦项
- **ARIA 属性**：选中项使用 `aria-checked="true"`，支持通过 `ariaLabel` 为分组提供可读名称
- **焦点管理**：`Tab` 键聚焦到选中项或第一项，方向键在选项间循环移动焦点
