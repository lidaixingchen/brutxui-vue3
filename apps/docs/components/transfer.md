---
title: Transfer 穿梭框
description: 新粗野主义风格的穿梭框组件，用于在两个列表之间转移数据。
---

# Transfer 穿梭框

双栏穿梭选择框，拥有经典的 Neo-Brutalism 双像素边框、硬投影和活跃状态的按压反馈。

## 选项交互

行复选框表示待转移勾选，目标面板成员由 `modelValue` 决定。勾选保留到执行转移，表头支持全选和半选。 默认 Classic 使用柠檬黄配黑字，其他主题使用各自高亮色对。详见[主题定制](/guide/theme#集合选项高亮)。

## 预览

<ComponentPreview>
  <TransferDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="transfer" />

## 用法

### 基础用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Transfer, type TransferDataItem } from 'brutx-ui-vue'

const data: TransferDataItem[] = [
    { key: 1, label: '设计' },
    { key: 2, label: '开发' },
    { key: 3, label: '测试', disabled: true },
    { key: 4, label: '支持' },
]
const value = ref<(string | number)[]>([1])
</script>

<template>
    <Transfer v-model="value" :data="data" />
</template>
```

### 搜索过滤

通过设置 `filterable` 属性为 `true` 可以开启搜索过滤功能。

面板表头显示「待转移勾选数 / 当前面板总数」，总数包含禁用项。搜索会筛选可见行，表头复选框只操作可见的启用项。被搜索隐藏的勾选项仍计入待转移数，点击转移按钮时会一并移动。

在原生表单中，搜索框里的普通 `Enter` 保留查询和勾选，输入法仍可用 `Enter` 确认候选词。转移按钮只移动勾选项，表单照常通过自己的提交按钮保存。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Transfer, type TransferDataItem } from 'brutx-ui-vue'

const data: TransferDataItem[] = [
    { key: 1, label: '设计' },
    { key: 2, label: '开发' },
    { key: 3, label: '测试', disabled: true },
    { key: 4, label: '支持' },
]
const value = ref<(string | number)[]>([1])
</script>

<template>
    <Transfer v-model="value" :data="data" filterable />
</template>
```

### 自定义标题与按钮文本

可以通过 `titles` 和 `buttonTexts` 分别自定义面板标题和转移按钮的文本内容。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Transfer, type TransferDataItem } from 'brutx-ui-vue'

const data: TransferDataItem[] = [
    { key: 1, label: '设计' },
    { key: 2, label: '开发' },
    { key: 3, label: '测试', disabled: true },
    { key: 4, label: '支持' },
]
const value = ref<(string | number)[]>([1])
</script>

<template>
    <Transfer
        v-model="value"
        :data="data"
        :titles="['可选项', '已选项']"
        :button-texts="['移回', '添加']"
    />
</template>
```

## API 参考

<span id="transfer"></span>
<span id="事件"></span>
<span id="transfer-1"></span>

<ComponentApi name="transfer" />

## 数据类型

```ts
interface TransferDataItem {
    key: string | number
    label: string
    disabled?: boolean
}
```

## 导出类型

```ts
import type { TransferDataItem } from 'brutx-ui-vue'
```

## 可访问性

- **键盘操作**：
  - 各面板内的 Checkbox 控件支持 `Space` / `Enter` 键进行勾选
  - 中间转移按钮支持 `Tab` 键聚焦并使用 `Enter` / `Space` 键触发穿梭
- 搜索框和全选控件的无障碍名称包含所在面板的标题。每个复选框与可见标签关联。
- 移动箭头指向接收项目的面板。面板并排时随阅读方向排列，窄栏中上下排列。`change` 事件中的 `right` 表示移入目标列表，`left` 表示移回源列表。父组件确认变更后，组件播报实际移动的数量和目标列表。
- 用键盘移动项目后，焦点优先落在原列表中相邻的可选项上。如果原列表已空，焦点会跟随刚移动的可见项目。等待更新期间已移到其他控件的焦点会保留。
