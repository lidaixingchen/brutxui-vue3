---
title: TreeSelect 树形选择器
description: 递归节点组件 TreeSelectNode 配合 Popover 的树形下拉选择器，支持单选、多选、搜索过滤和任意深度树结构。
---

# TreeSelect 树形选择器

新粗野主义风格的树形下拉选择组件，使用递归节点组件 `TreeSelectNode` 展示层级结构，配合 `Popover` 实现下拉交互。支持单选、多选、搜索过滤，适用于文件选择、分类选择、组织架构等场景。

## 选项交互

节点勾选与当前项高亮分别呈现，缩进和标记槽位固定。相邻导航及 Home/End 跳过禁用节点。 默认 Classic 使用柠檬黄配黑字，其他主题使用各自高亮色对。详见[主题定制](/guide/theme#集合选项高亮)。

## 预览

<ComponentPreview>
    <TreeSelectDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="tree-select" />

## 用法

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'docs',
        label: '文档',
        children: [
            { id: 'guide', label: '指南' },
            { id: 'api', label: 'API 参考' },
        ],
    },
    {
        id: 'src',
        label: '源码',
        children: [
            {
                id: 'components',
                label: '组件',
                children: [
                    { id: 'button', label: 'Button.vue' },
                    { id: 'input', label: 'Input.vue' },
                ],
            },
            { id: 'utils', label: '工具函数' },
        ],
    },
]

const selected = ref<ComponentProps<typeof TreeSelect>['modelValue']>()
</script>

<template>
    <Label :for="id">文件</Label>
    <TreeSelect
        :id="id"
        v-model="selected"
        :nodes="nodes"
        placeholder="请选择…"
        searchable
        clearable
    />
</template>
```

### 多选模式

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'components',
        label: '组件',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue' },
        ],
    },
]
const selected = ref<ComponentProps<typeof TreeSelect>['modelValue']>([])
</script>

<template>
    <Label :for="id">多个文件</Label>
    <TreeSelect
        :id="id"
        v-model="selected"
        :nodes="nodes"
        placeholder="请选择…"
        multiple
        searchable
        clearable
    />
</template>
```

### 搜索过滤

启用 `searchable` 后，按节点的 `label` 进行不区分大小写的子串匹配。命中项的祖先路径会自动展开，查询期间更新 `nodes` 时也会展开新命中项的祖先。清空搜索或关闭面板后，恢复搜索前的展开状态。

如果只有目录名匹配，目录会保持折叠并显示为禁用，方向键会跳过它。只有可用的叶节点能被用户选中，`select` 事件返回原始节点数据。

### 禁用节点

在 `TreeNode` 中设置 `disabled: true` 可禁用该节点的选择：

```ts
const nodes = [
    { id: '1', label: '可选节点' },
    { id: '2', label: '禁用节点', disabled: true },
]
```

### 受控展开

绑定 `v-model:open` 后，可通过外部按钮打开文件树。选中文件时，组件会更新选中值并关闭面板。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'components',
        label: '组件',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue' },
        ],
    },
]
const selected = ref<ComponentProps<typeof TreeSelect>['modelValue']>()
const isOpen = ref(false)
</script>

<template>
    <Button type="button" @click="isOpen = true">浏览文件</Button>
    <Label :for="id">文件</Label>
    <TreeSelect
        :id="id"
        v-model="selected"
        v-model:open="isOpen"
        :nodes="nodes"
        placeholder="请选择…"
    />
</template>
```

### 任意深度支持

组件使用递归渲染，支持任意深度的树结构，不限于两层。

## 变体

| 变体 | 说明 |
|------|------|
| `single` | 默认单选模式，`modelValue` 为 `string \| undefined` |
| `multiple` | 多选模式（设置 `multiple` prop），`modelValue` 为 `string[]` |

## 尺寸

| 尺寸 | 说明 |
|------|------|
| `sm` | 小尺寸触发器 |
| `default` | 默认尺寸触发器 |
| `lg` | 大尺寸触发器 |

## 数据类型

```ts
interface TreeNode {
    id: string              // 唯一标识
    label: string           // 显示文本
    children?: TreeNode[]   // 子节点（省略则为叶节点）
    icon?: string           // 节点图标
    disabled?: boolean      // 是否禁用
    data?: unknown          // 自定义附加数据
}
```

### TreeSelectLocale

组件使用 `useLocale` composable 支持国际化，可通过 `TreeSelectLocale` 自定义文本：

```ts
interface TreeSelectLocale {
    placeholder: string        // 触发器占位文本
    searchPlaceholder: string  // 搜索框占位文本
    search: string             // 搜索框 ARIA 标签
    emptyText: string          // 无结果提示文本
    selectedCount: string      // 多选超出 maxDisplay 时的计数文本，支持 {count} 插值
    clear: string              // 清除按钮 ARIA 标签
}
```

## API 参考

<span id="事件"></span>
<span id="方法-defineexpose"></span>

<ComponentApi name="tree-select" />

## 可访问性

- 开启 `clearable` 后，只要已有选中值且控件可用，独立的清除按钮就会显示。可直接点按，也可从触发器按 `Tab` 移到清除按钮后按 `Enter` 或空格。清除后焦点回到触发器。
- 触发器获得焦点时，按 `↓`、`↑` 或 `Alt + ↓` 展开面板。在搜索框中按 `↓` 进入首个可用节点，按 `↑` 进入末个可用节点。输入关键词后，只在名称直接匹配的节点中选取，跳过仅用于展示路径的祖先。没有可用结果时，焦点留在搜索框。
- 结果为空时，状态提示会关联触发器和搜索框。长提示可用 `PageDown`、`PageUp` 翻阅。在未显示搜索框的面板中，数据加载完成后可从触发器按 `↓` 进入首个可用节点，按 `↑` 进入末个。
- 面板内使用单键导航和选值。输入法组字、外层已取消的按键和组合键不会触发节点选择。
- 用 `↑` 和 `↓` 在节点间移动，用 `Home` 和 `End` 跳到首尾节点。按 `→` 展开分支或进入子级，按 `←` 收起分支或返回父级。从右到左排列时，按 `←` 展开、按 `→` 收起。
- **ARIA 属性**：触发器使用 `role="combobox"` 和 `aria-expanded`；下拉列表使用 `role="tree"` 和 `role="treeitem"`；多选模式下添加 `aria-multiselectable`；禁用状态下使用 `aria-disabled`
- **名称关联**：原生触发按钮支持通过 `id` 与 `Label` 的 `for` 关联。名称优先级为 `ariaLabelledby`、`ariaLabel`、关联的可见 `Label`、当前占位文案。占位文案通过原生 `title` 提供名称回退，也会显示浏览器悬停提示；面板内搜索框使用独立名称。
- 弹层和树列表沿用触发器的名称。触发器展开时和搜索框都通过 `aria-controls` 关联树列表。
- **焦点管理**：使用 roving tabindex 管理焦点；禁用节点设置 `tabindex="-1"`
- **数据更新后的导航**：树项有焦点时，重新排序或移动后可通过方向键从同一节点继续。若该节点已移除或移到折叠分支，焦点由仍可用的原祖先或附近树项接替。树内没有可用项时，焦点回到搜索框或触发器。

## 通过 ref 使用组件状态

用包含目录 ID 的新集合替换实例上的 `expandedIds`，然后将 `open` 设为 `true`，即可打开面板并展开全部目录。

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'components',
        label: '组件',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue' },
        ],
    },
]
const selected = ref<ComponentProps<typeof TreeSelect>['modelValue']>()
const treeRef = ref<InstanceType<typeof TreeSelect>>()

function folderIds(items: TreeNode[]): string[] {
    return items.flatMap(node => node.children?.length
        ? [node.id, ...folderIds(node.children)]
        : [])
}

function expandAll() {
    if (!treeRef.value) return
    treeRef.value.expandedIds = new Set(folderIds(nodes))
    treeRef.value.open = true
}
</script>

<template>
    <Button type="button" @click="expandAll">展开全部目录</Button>
    <Label :for="id">文件</Label>
    <TreeSelect
        ref="treeRef"
        :id="id"
        v-model="selected"
        :nodes="nodes"
        placeholder="请选择…"
    />
</template>
```

## 常见问题

**Q: 搜索过滤时为什么有些节点搜不到？**

A: 搜索会检查所有层级。请确认节点的 `label` 包含关键词。

**Q: 单选和多选模式的 `modelValue` 类型不同，如何统一处理？**

A: 单选模式下 `modelValue` 为 `string | undefined`，多选模式下为 `string[]`。在 TypeScript 项目中，根据是否设置了 `multiple` 属性来确定类型。如果需要动态切换模式，建议使用条件类型或分别定义 ref 变量。

**Q: 下拉列表内容很多时如何控制显示高度？**

A: 使用 `maxHeight` 属性控制下拉列表的最大高度，默认为 `'15rem'`。当树节点超出最大高度时，列表会自动出现滚动条。可以传入任意有效的 CSS 高度值，如 `'200px'`、`'50vh'` 等。
