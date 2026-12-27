---
title: TreeView 树形目录
description: 支持键盘导航、文件单选、级联勾选、过滤与懒加载，适合文件目录和多层分类。
---

# TreeView 树形目录

可递归展开的层级数据可视化组件，内置文件夹 / 文件图标，支持键盘导航与受控单选、复选状态。

## 选项交互

点击行选中节点，点击分支行同时展开或收起分支。复选模式用下划线标出选中行，点击复选框或在聚焦行按空格即可勾选。[当前行高亮颜色](/guide/theme#集合选项高亮)随主题切换。

## 预览

<ComponentPreview>
  <TreeViewDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="tree-view" />

## 用法

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { TreeView, type TreeNode } from 'brutx-ui-vue/tree-view'

const nodes: TreeNode[] = [
    {
        id: 'src',
        label: 'src',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue' },
        ],
    },
    { id: 'pkg', label: 'package.json' },
]

const selected = ref<string | null>(null)
</script>

<template>
    <TreeView
        v-model="selected"
        :nodes="nodes"
        :default-expanded="['src']"
    />
</template>
```

### 复选模式

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { TreeView, type TreeNode } from 'brutx-ui-vue/tree-view'

const nodes: TreeNode[] = [
    {
        id: 'src',
        label: 'src',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue', disabled: true },
        ],
    },
]

const checkedIds = ref<string[]>(['button'])
</script>

<template>
    <TreeView
        v-model:checked-ids="checkedIds"
        :nodes="nodes"
        selection-mode="checkbox"
        :default-expanded="['src']"
    />
</template>
```

## 变体

`selectionMode` 支持两种选择模式：

| 变体 | 说明 |
|------|------|
| `single` | 默认单选模式，点击节点时通过 `v-model` 同步选中 id |
| `checkbox` | 用 `v-model:checked-ids` 绑定勾选节点的 ID。勾选分支时同步勾选其可用后代，部分勾选时显示横线。 |

## 数据类型

```ts
interface TreeNode {
    id: string            // 唯一标识
    label: string         // 显示文本
    icon?: string         // 节点图标（预留字段，当前未使用）
    children?: TreeNode[] // 子节点（省略则为叶节点）
    data?: unknown        // 自定义附加数据
    disabled?: boolean    // 禁用节点选择、展开和勾选
    isLeaf?: boolean      // 是否为叶节点（懒加载模式下用于判断是否可展开）
    loaded?: boolean      // 是否已加载（懒加载模式下标记子节点是否已加载完成）
    loading?: boolean     // 是否正在加载（懒加载模式下标记子节点加载状态）
    hidden?: boolean      // 是否隐藏此节点及其子树
}
```

> 说明：节点图标当前由组件内部自动根据类型渲染——文件夹节点使用 `Folder` / `FolderOpen` 图标，叶节点使用 `File` 图标，无需手动指定。

## 导出类型

除了 `TreeNode`，组件还导出以下类型供 TypeScript 项目使用：

```ts
import type { SelectionMode, CheckState } from 'brutx-ui-vue/tree-view'
```

## API 参考

<span id="事件"></span>

<ComponentApi name="tree-view" />

## 可访问性

节点从行首逐级缩进，缩进最多占可用宽度的四分之一。长名称会换行，窄栏中也能读到完整的文件名。

展开键与收起键取决于树所在区域的阅读方向。单独按下表中的键可导航和选值。输入法组字、外层已取消的按键和组合键不会改变当前节点。

| 按键 | 说明 |
|------|------|
| `ArrowUp` | 聚焦上一个可见节点 |
| `ArrowDown` | 聚焦下一个可见节点 |
| `→`（从右到左时用 `←`） | 展开分支，已展开时聚焦第一个子节点 |
| `←`（从右到左时用 `→`） | 收起分支，已收起或位于叶节点时聚焦父节点 |
| `Enter` / `Space` | 选中节点（单选模式）或切换勾选状态（复选模式） |
| `Home` | 聚焦第一个节点 |
| `End` | 聚焦最后一个节点 |

- **ARIA 属性**：使用 `role="tree"` 和 `role="treeitem"` 语义化标记；复选模式下使用 `aria-checked` 属性（`true` / `false` / `mixed`）
- **焦点管理**：Tab 优先进入可见且可用的选中节点。选中节点被折叠、隐藏、禁用或移除时，Tab 进入首个可用树项，选中值保持原样。
- **数据更新后的导航**：树项有焦点时，重新排序或移动后可通过方向键从同一节点继续。若该节点已移除或移到折叠分支，焦点优先回到仍可用的原祖先，否则由附近可用的树项接替。

## 拖拽排序

启用 `draggable` 后节点可拖拽排序。通过 `allowDrag` 和 `allowDrop` 精细控制拖拽行为。使用 `v-model:nodes` 后，节点放下时父组件会收到重排后的树数据。

行首或行尾的虚线表示插入到节点前后。拖到行中央会将节点移入分支，并展开目标分支。使用懒加载时，请先展开目标目录并等待加载完成，再将节点移入。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { TreeView, type TreeNode } from 'brutx-ui-vue'

const nodes = ref<TreeNode[]>([
    {
        id: 'src',
        label: 'src',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue' },
        ],
    },
    { id: 'pkg', label: 'package.json' },
])
</script>

<template>
    <TreeView
        v-model:nodes="nodes"
        draggable
        :allow-drag="(node) => node.id !== 'pkg'"
        :allow-drop="(_, target, position) => position !== 'inner' || target.id === 'src'"
    />
</template>
```

`moveNode` 接收源节点和目标节点的 ID，可用于在组件之外重排树数据。

```ts
import { moveNode, type TreeNode } from 'brutx-ui-vue/tree-view'

const nodes: TreeNode[] = [
    { id: 'button', label: 'Button.vue' },
    { id: 'input', label: 'Input.vue' },
]

const newNodes = moveNode(nodes, 'input', 'button', 'before')
```

## 懒加载

启用 `lazy` 并提供 `load` 函数后，展开未加载节点时自动触发异步加载。不同节点可以同时加载，同一节点在加载期间重复展开会复用当前加载。加载成功后组件将节点标记为 `loaded`。

`defaultExpanded` 中可见的分支会在节点出现时自动加载。若父节点和子节点都默认展开，父节点返回数据后会继续加载子节点。加载失败时，折叠后再展开可以重试。父级提前回填子节点时，请同时标记 `loaded: true`，组件会保留这份数据。

```vue
<script setup lang="ts">
import { TreeView, type TreeNode } from 'brutx-ui-vue/tree-view'

const nodes: TreeNode[] = [
    { id: 'root', label: '根目录', isLeaf: false },
]

async function loadChildren(node: TreeNode): Promise<TreeNode[]> {
    if (node.id !== 'root') return []
    return [
        { id: 'guide', label: 'guide.md', isLeaf: true },
        { id: 'api', label: 'api.md', isLeaf: true },
    ]
}
</script>

<template>
    <TreeView
        :nodes="nodes"
        lazy
        :load="loadChildren"
        retry-on-error
    />
</template>
```

**TreeNode 懒加载字段：**

| 字段 | 类型 | 说明 |
|------|------|------|
| `isLeaf` | `boolean` | 是否为叶节点，懒加载模式下用于判断是否可展开 |
| `loaded` | `boolean` | 是否已加载，标记子节点是否已加载完成 |
| `loading` | `boolean` | 是否正在加载，标记当前加载状态 |

## 节点过滤

启用 `filterable` 后，调用组件实例的 `filter(query)` 按当前节点数据过滤。默认按 `label` 忽略大小写匹配，也可通过 `filterMethod` 自定义匹配规则。匹配节点及其祖先会显示，匹配路径上的分支会自动展开。父级替换数据或懒加载新增子节点时，当前查询会自动应用到新数据。

调用 `filter('')` 恢复过滤前的展开状态。`hidden: true` 始终隐藏此节点及其子树。过滤只影响显示，不修改节点数据或触发 `update:nodes`。

```vue
<script setup lang="ts">
import { Input } from 'brutx-ui-vue/input'
import { ref } from 'vue'
import { TreeView, type TreeNode } from 'brutx-ui-vue/tree-view'

const treeRef = ref<InstanceType<typeof TreeView> | null>(null)
const query = ref('')

const nodes: TreeNode[] = [
    {
        id: 'src',
        label: 'src',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue' },
        ],
    },
    { id: 'pkg', label: 'package.json' },
]

function handleSearch(value: string) {
    query.value = value
    treeRef.value?.filter(value)
}
</script>

<template>
    <div>
        <Input :model-value="query" aria-label="搜索节点" placeholder="搜索节点" @update:model-value="handleSearch" />
        <TreeView
            ref="treeRef"
            :nodes="nodes"
            filterable
            :default-expanded="['src']"
        />
    </div>
</template>
```

## 重载节点

通过组件实例的 `reloadNode` 方法可以清除指定节点的子节点并重新触发懒加载。若该节点已有请求在途，只有新请求的结果能更新该节点的子节点和加载状态。启用 `retryOnError` 后，加载失败的节点会显示带有节点名称的重试按钮。用 `Tab` 聚焦按钮，按 `Enter` 或空格重新加载。焦点会回到对应的树项。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { Button } from 'brutx-ui-vue/button'
import { TreeView, type TreeNode } from 'brutx-ui-vue/tree-view'

const treeRef = ref<InstanceType<typeof TreeView> | null>(null)
const source: TreeNode = { id: 'src', label: 'src', isLeaf: false }
const nodes = [source]
let version = 0

async function loadChildren(): Promise<TreeNode[]> {
    version++
    return [{ id: 'index', label: `index-v${version}.ts`, isLeaf: true }]
}
</script>

<template>
    <TreeView
        ref="treeRef"
        :nodes="nodes"
        :default-expanded="[source.id]"
        lazy
        :load="loadChildren"
    />
    <Button type="button" @click="treeRef?.reloadNode(source.id)">重新加载 src</Button>
</template>
```

## 常见问题

**Q: 复选模式下，为什么父节点变成了半选状态？**

横线表示分支处于半选状态。勾选最后一个可用子项时，父节点 ID 自动加入勾选列表。取消勾选任一子项时，父节点 ID 随之移除。点击半选框会清空该分支内的可用节点。若要初始化为全选，请同时传入分支自身及其所有可用后代的 ID。

**Q: 如何在初始加载时展开特定节点？**

A: 使用 `defaultExpanded` 属性传入需要初始展开的节点 `id` 数组。例如 `:default-expanded="['src', 'components']"` 会在组件加载时自动展开这些节点。后续的展开/折叠操作会触发 `update:expanded` 事件。

**Q: 禁用的节点在复选模式下会怎样？**

禁用节点无法被选中、展开或勾选。勾选祖先时，禁用节点自身的勾选值保持原样。若该分支已经展开，其中可用的子节点仍可独立勾选。
