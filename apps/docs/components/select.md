---
title: Select 选择器
description: 选择器组件，可替代浏览器原生下拉，提供更好的无障碍支持。
---

# Select 选择器

基于 reka-ui 的 Select 原语构建的新粗野主义风格下拉选择框，完整支持子组件。

## 选项交互

选项高亮表示当前交互项，勾选表示已选值。方向键移动当前项，确认后更新值；显式 `itemVariant` 保留对应色对。默认 Classic 使用柠檬黄配黑字，其他主题使用各自高亮色对。详见[主题定制](/guide/theme#集合选项高亮)。

默认 `position="popper"` 下，弹层的宽高受视口可用空间限制。长选项在列表内换行，触发器用单行省略显示已选值。重新展开即可查看完整名称。

一体化选择器的 `options` 为空时，列表显示“暂无可选项”。异步请求期间可用 `emptyText` 显示“正在加载…”等提示。列表为空或全部选项禁用时，焦点停在展开的列表上。数据到达后，焦点移至已选的可用项或首个可用项。

## 预览

<ComponentPreview>
  <SelectDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="select" />

## 用法

```vue
<script setup lang="ts">
import { Select, SelectTrigger, SelectContent, SelectItem, SelectLabel } from 'brutx-ui-vue'
import { SelectGroup, SelectValue } from 'reka-ui'
</script>

<template>
    <Select>
        <SelectTrigger aria-label="水果" class="w-full max-w-xs">
            <SelectValue placeholder="选择水果" />
        </SelectTrigger>
        <SelectContent>
            <SelectGroup>
                <SelectLabel>水果</SelectLabel>
                <SelectItem value="apple">苹果</SelectItem>
                <SelectItem value="banana">香蕉</SelectItem>
                <SelectItem value="orange">橙子</SelectItem>
                <SelectItem value="grape">葡萄</SelectItem>
            </SelectGroup>
        </SelectContent>
    </Select>
</template>
```

### 自定义插槽与属性透传

默认插槽用于完全自定义选择器内容，不提供作用域参数。组合原子组件时，Select 接收表单 name、required 和 disabled；触发器的 id 及禁用状态应在插槽内容中直接绑定。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Select, SelectTrigger, SelectContent, SelectItem } from 'brutx-ui-vue'
import { SelectValue } from 'reka-ui'
const isDisabled = ref(false)
</script>

<template>
    <Select name="fruit" required :disabled="isDisabled">
        <SelectTrigger aria-label="水果" :disabled="isDisabled" class="w-full max-w-xs">
            <SelectValue placeholder="选择水果" />
        </SelectTrigger>
        <SelectContent>
            <SelectItem value="apple">苹果</SelectItem>
            <SelectItem value="banana">香蕉</SelectItem>
        </SelectContent>
    </Select>
</template>
```

### 原生表单提交与重置

在原生 `<form>` 中，为 Select 设置 `name` 后，`FormData` 会读取选中值，`required` 会校验是否已选择，禁用的 Select 会跳过提交与校验。这些行为同时适用于 `options` 和自定义插槽。

执行 `form.reset()` 或点击表单重置按钮时，受控 Select 保留父组件 `v-model` 的当前值，非受控 Select 恢复挂载时的值。Select 的 `name` 与 BrutxUI `Form` 已登记的字段路径匹配时，原生重置使用表单记录的初始值。初始选项已经移除时，必填校验失败，且 `FormData` 省略该字段。

空值 `undefined` 在 `FormData` 中表示为空字符串，显式绑定的 `''` 则省略该字段，两者均无法通过必填校验。调用 `form.reset()` 返回时即可读取重置后的提交值和校验结果，界面随 Vue 更新同步。取消重置会保留当前选择。

### 自定义触发器

用 `trigger` 插槽替换触发器时，`options` 仍负责生成列表。在插槽内为 `SelectTrigger` 设置名称和说明。使用默认插槽时，请同时提供触发器和列表。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Select, SelectTrigger } from 'brutx-ui-vue'
import { SelectValue } from 'reka-ui'

const food = ref<string>()
const foodOptions = [
    { label: '苹果', value: 'apple' },
    { label: '牛奶', value: 'milk' },
]
</script>

<template>
    <Select v-model="food" :options="foodOptions">
        <template #trigger>
            <SelectTrigger aria-label="食物" class="w-full max-w-xs border-dashed">
                <SelectValue placeholder="请选择食物" />
            </SelectTrigger>
        </template>
    </Select>
</template>
```

### 一体化用法

除了使用原子组件拼装，还可以使用封装好的一体化 `Select` 组件，支持传入 `options` 数组并支持自动分组。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Select } from 'brutx-ui-vue'

const selectedValue = ref<string>()

const foodOptions = [
    { label: '苹果', value: 'apple', category: 'fruits', categoryName: '水果' },
    { label: '香蕉', value: 'banana', category: 'fruits', categoryName: '水果' },
    { label: '胡萝卜', value: 'carrot', category: 'vegetables', categoryName: '蔬菜' },
    { label: '土豆', value: 'potato', category: 'vegetables', categoryName: '蔬菜' },
    { label: '牛奶', value: 'milk' } // 未分组
]
</script>

<template>
    <!-- 基本用法 -->
    <Select
        v-model="selectedValue"
        :options="foodOptions"
        aria-label="食物"
        placeholder="选择你喜欢的食物"
        class="w-full max-w-xs"
    />

    <!-- 自动分组用法 -->
    <Select
        v-model="selectedValue"
        :options="foodOptions"
        group-field="category"
        group-label="categoryName"
        aria-label="按类别选择食物"
        placeholder="选择食物（分组）"
        class="w-full max-w-xs"
    />
</template>
```

### 使用 v-model

```vue
<script setup lang="ts">
import { ref } from 'vue'
import {
    Select,
    SelectTrigger,
    SelectContent,
    SelectItem,
} from 'brutx-ui-vue'
import { SelectValue } from 'reka-ui'

const selectedFruit = ref<string>()
</script>

<template>
    <Select v-model="selectedFruit">
        <SelectTrigger aria-label="水果" class="w-full max-w-xs">
            <SelectValue placeholder="选择水果" />
        </SelectTrigger>
        <SelectContent>
            <SelectItem value="apple">苹果</SelectItem>
            <SelectItem value="banana">香蕉</SelectItem>
            <SelectItem value="orange">橙子</SelectItem>
        </SelectContent>
    </Select>
</template>
```

## 异步选项

打开列表后，第一批可用选项到达时，焦点会移到已选项或首个可用项。当前选项被移除或禁用时，可继续用方向键选择。若焦点已移到列表外的其他控件，更新选项会保留该焦点。

设置 `position="item-aligned"` 时，如果打开列表时还没有可用选项，本次按触发器定位。有可用选项后再次打开，面板将按选项对齐。

## 局部主题

`SelectContent` 传送到 `body` 后，仍继承触发器所在作用域的主题预设、暗色模式和 `--brutal-*` 令牌；`popper` 和 `item-aligned` 两种定位方式均支持。打开期间，祖先的主题类名或内联令牌变化会同步，内容面板自身的 `class` 和内联令牌可覆盖继承值。详见[主题与令牌](/guide/theme#弹层的局部主题)。

## 子组件

| 组件 | 说明 |
|------|------|
| `Select` | 支持 options 数据源和插槽组合的一体化选择器，内部使用 Reka UI 原语 |
| `SelectRoot` | Reka UI 根原语，为原子组合提供选择器上下文（从 reka-ui 导入） |
| `SelectValue` | Reka UI 原语，显示当前值或占位文本（从 reka-ui 导入） |
| `SelectGroup` | Reka UI 原语，将选项组合为一个分组（从 reka-ui 导入） |
| `SelectTrigger` | 打开下拉菜单的按钮 |
| `SelectContent` | 下拉内容面板 |
| `SelectItem` | 可选项 |
| `SelectLabel` | 分组标签 |
| `SelectSeparator` | 视觉分隔线 |
| `SelectScrollUpButton` | 向上滚动指示器 |
| `SelectScrollDownButton` | 向下滚动指示器 |

`SelectSeparator` 只提供视觉分隔。需要让读屏用户识别分组时，使用 `SelectGroup` 和 `SelectLabel`，或给一体化 `Select` 设置 `group-field`。分组按首次出现的顺序展示，组内保留原始顺序。没有组名的选项排在各组之后。

## API 参考

<span id="select-一体化组件"></span>
<span id="select-原子组件"></span>
<span id="selecttrigger"></span>
<span id="selectcontent"></span>
<span id="selectitem"></span>
<span id="selectvalue"></span>
<span id="selectlabel"></span>
<span id="selectseparator"></span>
<span id="selectscrollupbutton"></span>
<span id="selectscrolldownbutton"></span>
<span id="selecttrigger-事件"></span>

<ComponentApi name="select" />

### Reka UI 原语

一体化 Select 的公开属性、事件和插槽列在上方。使用原子组合时，SelectRoot、SelectValue 等无头原语由 reka-ui 提供，应从 reka-ui 直接导入；其余属性与插槽契约由 Reka UI 定义。

## 可访问性

- 按 `Space` 或 `Enter` 打开下拉列表。用上下方向键移动到相邻可用选项，`Home` 和 `End` 跳至首尾可用选项。按 `Enter` 或单独按空格确认，按 `Escape` 关闭。
- 展开列表后连续键入选项名称可以定位选项。连续输入期间的空格属于名称的一部分。可直接按 `Enter` 确认，或停顿一秒后按空格。输入法组字和外层已取消的按键会保留当前选项。
- 开启 `clearable` 且已有选中值时，可直接点按清除按钮，或按 `Tab` 移到按钮后按 `Enter` 或空格。清除后焦点回到触发器。也可在触发器上按 `Backspace` 或 `Delete` 清除。必填或禁用时隐藏清除按钮。
- 可用 `Alt + ↓` 展开列表。触发器用单键展开或清除，输入法组字或外层已取消按键时保留当前值。
- 使用键盘选择时，静止的鼠标不会改变当前选项。直接滚动到当前项完全离开视区时，焦点也会移交给列表，已选值保留。滚轮或 `PageUp`、`PageDown` 滚动列表后，焦点交给列表。按 `↓` 从可见区域的第一项继续，按 `↑` 从最后一项继续，均跳过禁用项。
- 所有选项都禁用或只有提示文字时，方向键逐行滚动，`PageUp`、`PageDown` 翻页，`Home`、`End` 到达内容首尾。
- 列表或选项获得焦点后，`SelectContent` 会在内容区内处理上下方向键、`Home`、`End`、`PageUp` 和 `PageDown`。如需监听这些按键，可直接在 `SelectContent` 上绑定 `@keydown`，或在文档的捕获阶段监听。自定义处理器可用 `event.preventDefault()` 接管导航。
- 触发器通过 `aria-controls` 关联列表并用 `aria-expanded` 表明展开状态。各选项通过 `aria-selected` 和 `aria-disabled` 标注选中与禁用状态。
- **焦点管理**：打开时焦点锁定在下拉列表内，关闭时恢复焦点到触发器
- **名称关联**：一体化触发器可用 `id` 关联 `Label` 的 `for`；名称优先级为 `ariaLabelledby`、`ariaLabel`、关联的可见 `Label`、当前占位文案。占位文案通过原生 `title` 提供名称回退，也会显示浏览器悬停提示。自定义 `trigger` 插槽时，请在插槽内容上绑定 `id` 与 ARIA 名称属性。
- 下拉列表沿用触发器的名称。直接给 `SelectContent` 指定的名称优先。
- `aria-describedby` 可关联多条说明。错误态会自动把错误提示放在这些说明之前。即使省略 `id`，触发器仍会关联错误提示。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, Select } from 'brutx-ui-vue'

const fieldId = useId()
const hintId = useId()
const country = ref<string>()
const countries = [
    { label: '中国', value: 'CN' },
    { label: '新加坡', value: 'SG' },
]
</script>

<template>
    <Label :for="fieldId">国家或地区</Label>
    <Select
        :id="fieldId"
        v-model="country"
        :options="countries"
        :aria-describedby="hintId"
        :variant="country ? 'default' : 'error'"
        error-message="请选择国家或地区"
    />
    <p :id="hintId">用于计算运费。</p>
</template>
```
