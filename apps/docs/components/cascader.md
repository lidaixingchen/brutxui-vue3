---
title: Cascader 级联选择器
description: 新粗野主义风格的级联选择器，用于多层级关联数据的展示和选择，支持路径选择、单选、多选及键盘导航。
---

# Cascader 级联选择器

新粗野主义风格的级联选择器，支持嵌套选项级联选择、路径绑定（单选/多选）、父子节点关联状态自定义以及完整的键盘操作和无障碍支持。

## 选项交互

点击行尾箭头可展开子列并保留当前选择。空间充足时，鼠标悬停即可预览子列。靠近屏幕边缘时，点击箭头再展开，菜单会横向滚动到新列。长选项名会在列内换行。

多选时，点击父项名称或行首复选框可切换勾选状态。若只想选一个叶子节点，沿途点击箭头，到最后一级再点选目标。开启 `checkStrictly` 后，点击父项名称可以直接选中该父项。

当前项整行高亮，祖先箭头标记导航路径。已选路径和多选父节点的三种勾选状态分别显示。Classic 主题使用柠檬黄配黑字，其他主题使用各自的高亮配色。详见[主题定制](/guide/theme#集合选项高亮)。

## 预览

<ComponentPreview>
  <CascaderDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="cascader" />

## 用法

### 基础用法

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Cascader, Label, type CascaderOption, type ComponentProps } from 'brutx-ui-vue'

const id = useId()
const selected = ref<ComponentProps<typeof Cascader>['modelValue']>([])
const options: CascaderOption[] = [
    {
        value: 'zh',
        label: '中国',
        children: [
            {
                value: 'bj',
                label: '北京',
                children: [
                    { value: 'hd', label: '海淀' },
                    { value: 'cy', label: '朝阳' },
                ]
            },
            {
                value: 'sh',
                label: '上海',
            }
        ]
    },
    {
        value: 'us',
        label: '美国',
        children: [
            { value: 'ny', label: '纽约' },
            { value: 'ca', label: '加州' },
        ]
    }
]
</script>

<template>
    <Label :for="id">地区</Label>
    <Cascader
        :id="id"
        v-model="selected"
        :options="options"
        placeholder="选择地区"
        clearable
    />
</template>
```

### 多选模式

设置 `multiple` 可以启用多选，此时 `v-model` 绑定值为二维数组，包含所选的所有完整路径。在非 `checkStrictly` 状态下，勾选父节点会自动选中其所有子叶子节点。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Cascader, Label, type CascaderOption, type ComponentProps } from 'brutx-ui-vue'

const id = useId()
const selected = ref<ComponentProps<typeof Cascader>['modelValue']>([])
const options: CascaderOption[] = [
    {
        value: 'zh',
        label: '中国',
        children: [
            { value: 'bj', label: '北京' },
            { value: 'sh', label: '上海' },
        ],
    },
]
</script>

<template>
    <Label :for="id">多个地区</Label>
    <Cascader
        :id="id"
        v-model="selected"
        :options="options"
        multiple
        placeholder="选择多个地区"
        clearable
    />
</template>
```

### 选择任意一级

默认情况下，只有叶子节点才能被最终选中。设置 `checkStrictly` 为 `true` 允许选中任意一级的节点（即父节点也可用作可绑定的值路径）。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Cascader, Label, type CascaderOption, type ComponentProps } from 'brutx-ui-vue'

const id = useId()
const selected = ref<ComponentProps<typeof Cascader>['modelValue']>([])
const options: CascaderOption[] = [
    {
        value: 'zh',
        label: '中国',
        children: [
            { value: 'bj', label: '北京' },
            { value: 'sh', label: '上海' },
        ],
    },
]
</script>

<template>
    <Label :for="id">任意一级</Label>
    <Cascader
        :id="id"
        v-model="selected"
        :options="options"
        check-strictly
        placeholder="选择任意级别"
        clearable
    />
</template>
```

### 异步更新选项

触发器的标签、数量和面板中的选中标记，只取决于当前 `options` 中能逐级匹配、且符合选择模式的完整路径。默认只接受叶子路径，启用 `checkStrictly` 后也接受父节点路径。

异步更新 `options` 时，暂时缺失的路径保留在 `v-model` 中。更新本身不会触发 `update:modelValue` 或 `change`。如果选项恢复且路径仍在模型中，选中状态会自动恢复。多选时勾选或取消父节点只改变当前可勾选的路径。清空会移除模型中的所有路径，单选时重新选择会替换原路径。

## API 参考

<span id="cascader"></span>
<span id="事件"></span>

<ComponentApi name="cascader" />

## 数据类型

```ts
type CascaderValue = string | number

interface CascaderOption<T = unknown> {
    value: CascaderValue
    label: string
    children?: CascaderOption<T>[]
    disabled?: boolean
    data?: T
}
```

`CascaderOption` 支持泛型注入业务数据类型：`CascaderOption<MyData>[]` 中 `data` 字段将获得类型推断；默认 `unknown` 保持宽松语义。

## 导出类型

```ts
import type { CascaderOption, CascaderValue } from 'brutx-ui-vue'
```

## 可访问性

- 开启 `clearable` 后，只要已有选中值且控件可用，独立的清除按钮就会显示。可直接点按，也可从触发器按 `Tab` 移到清除按钮后按 `Enter` 或空格。清除后焦点回到触发器。
- 触发器获得焦点时，按 `↓`、`↑` 或 `Alt + ↓` 展开面板。输入法组字期间或外层已取消按键时，组件会保留当前路径。面板内的导航和选值使用单键，组合键可留给外层快捷操作。
- **键盘操作**：
  - `ArrowDown` / `ArrowUp`：在当前选项列中移动活动选项并滚动至可见位置，自动跳过禁用项
  - `PageDown`、`PageUp` 翻阅当前列。翻页或用滚轮把高亮行移出视野后，按 `↓` 从可见区域的首个可用项继续，按 `↑` 从末个可用项继续。高亮恢复前按回车会保留原值。
  - `Home`、`End` 跳到当前列的首个和末个可用项。整列禁用时可用这两个键查看内容首尾。
  - `ArrowRight`（从右到左时用 `ArrowLeft`）进入子列并定位到首个可用项
  - `ArrowLeft`（从右到左时用 `ArrowRight`）返回父列
  - `Enter` / `Space`：确认选择或在多选下切换 Checkbox 勾选
  - `Escape`：关闭级联选择器下拉面板
- **ARIA 属性**：触发器的角色为 `combobox`，通过 `aria-expanded` 表达展开状态，展开时通过 `aria-controls` 关联角色为 `dialog` 的弹层。每列的角色为 `listbox`，每项的角色为 `option`。选项通过 `aria-selected` 和 `aria-disabled` 表达选中和禁用状态。例如，展开后可在弹层中的选项列内，以 `option` 角色和名称「上海」定位该项。
- **名称关联**：原生触发按钮支持通过 `id` 与 `Label` 的 `for` 关联。名称优先级为 `ariaLabelledby`、`ariaLabel`、关联的可见 `Label`、当前占位文案。占位文案通过原生 `title` 提供名称回退，也会显示浏览器悬停提示。
- 选项为空时，面板默认与触发器等宽，状态提示通过 `aria-describedby` 关联触发器。按 `PageDown`、`PageUp` 可翻阅长提示，焦点留在触发器。
- 弹层和第一列沿用触发器的名称，后续各列按层级和父项命名。
- **焦点管理**　单选和多选展开时，焦点都留在触发器。`aria-activedescendant` 指向已选路径的末级，尚未选择时从首次导航开始设置。活动列会随按键和排版方向的变化滚动到可见区域。多选时也可以用 `Tab` 聚焦复选框，再按空格切换勾选。
- **动效降级**：下拉弹窗面板的过渡效果支持 `prefers-reduced-motion` 系统降级，在低动效设备上自动简化动效
