---
title: TreeView
description: Browse, select and check nested files or categories with keyboard navigation, filtering and lazy loading.
translated: true
---

# TreeView

A recursive expandable hierarchical data visualization component with built-in folder/file icons, supporting keyboard navigation and controlled single/checkbox selection states.

## Item interaction

Select a row to make it current. Select a branch to expand or collapse it. In checkbox mode, the current row is underlined. Click a checkbox or press Space on a focused row to check it. The [active row color](/en/guide/theme#collection-item-highlighting) follows the current theme.

## Demo

<ComponentPreview>
  <TreeViewDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="tree-view" />

## Usage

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

### Checkbox Mode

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

## Variants

`selectionMode` supports two selection modes:

| Variant | Description |
|------|------|
| `single` | Default single selection mode; clicking a node syncs the selected id via `v-model` |
| `checkbox` | Bind checked node IDs with `v-model:checked-ids`. Checking a branch includes its enabled descendants. A partially checked branch shows a dash. |

## Data Types

```ts
interface TreeNode {
    id: string            // Unique identifier
    label: string         // Display text
    icon?: string         // Node icon (reserved field, currently unused)
    children?: TreeNode[] // Child nodes (omit for leaf nodes)
    data?: unknown        // Custom attached data
    disabled?: boolean    // Disable selection, expansion and checking
    isLeaf?: boolean      // Whether the node is a leaf (used in lazy mode to determine if expandable)
    loaded?: boolean      // Whether children have been loaded (marks lazy load completion)
    loading?: boolean     // Whether children are currently loading
    hidden?: boolean      // Whether this node and its subtree are hidden
}
```

> Note: Node icons are currently rendered automatically by the component based on type -- folder nodes use `Folder` / `FolderOpen` icons, leaf nodes use `File` icons. No manual specification is needed.

## Exported Types

In addition to `TreeNode`, the component also exports the following types for TypeScript projects:

```ts
import type { SelectionMode, CheckState } from 'brutx-ui-vue/tree-view'
```

## API Reference

<ComponentApi name="tree-view" />

## Accessibility

Nodes are indented from the start of the line, up to a quarter of the available width. Long names wrap so you can read the full filename in a narrow panel.

The expand and collapse keys follow the reading direction of the tree. Use the keys below without modifiers. The current node stays in place during IME composition, when the host cancels a key event, or when you press a shortcut.

| Key | Description |
|------|------|
| `ArrowUp` | Focus the previous visible node |
| `ArrowDown` | Focus the next visible node |
| `→` (`←` in right-to-left layouts) | Expand a branch or focus its first child if already expanded |
| `←` (`→` in right-to-left layouts) | Collapse a branch or focus the parent of a collapsed branch or leaf |
| `Enter` / `Space` | Select the node (single mode) or toggle check state (checkbox mode) |
| `Home` | Focus the first node |
| `End` | Focus the last node |

- **ARIA Attributes**: Uses `role="tree"` and `role="treeitem"` semantic markup; checkbox mode uses `aria-checked` attribute (`true` / `false` / `mixed`)
- **Focus management** uses a single tab stop. Tab enters the selected node when it is visible and enabled. If the selection is collapsed, hidden, disabled, or removed, Tab enters the first available tree item and preserves the selection.
- **Navigation after data updates** continues from the focused node when it is reordered or moved. If the node is removed or moves into a collapsed branch, focus returns to its nearest available former ancestor or a nearby available tree item.

## Drag and Drop Sorting

Enable `draggable` to allow nodes to be dragged and reordered. Use `allowDrag` and `allowDrop` to finely control drag behavior. Use `v-model:nodes` to receive the reordered tree data in the parent when a node is dropped.

A dashed line marks a position before or after a row. Drop in the middle to move the node inside a branch and expand it. In lazy mode, load the destination branch first so the response can safely populate its children.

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

`moveNode` takes the IDs of the source and target nodes. Use it to reorder tree data outside the component.

```ts
import { moveNode, type TreeNode } from 'brutx-ui-vue/tree-view'

const nodes: TreeNode[] = [
    { id: 'button', label: 'Button.vue' },
    { id: 'input', label: 'Input.vue' },
]

const newNodes = moveNode(nodes, 'input', 'button', 'before')
```

## Lazy Loading

Enable `lazy` and provide a `load` function to load children asynchronously when expanding unloaded nodes. Different nodes can load concurrently. Expanding a node again while it is loading reuses the current load. A successful load marks the node as `loaded`.

Visible branches listed in `defaultExpanded` load when they appear. If both a parent and its child start expanded, the child loads when the parent returns it. Collapse and reopen a branch to retry a failed request. If the parent supplies children while a request is pending, mark the node as `loaded: true` to keep the supplied data.

```vue
<script setup lang="ts">
import { TreeView, type TreeNode } from 'brutx-ui-vue/tree-view'

const nodes: TreeNode[] = [
    { id: 'root', label: 'Root', isLeaf: false },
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

**TreeNode Lazy Loading Fields:**

| Field | Type | Description |
|-------|------|-------------|
| `isLeaf` | `boolean` | Whether the node is a leaf; used in lazy mode to determine if expandable |
| `loaded` | `boolean` | Whether children have been loaded |
| `loading` | `boolean` | Whether children are currently loading |

## Node Filtering

Enable `filterable` and call `filter(query)` on the component instance to search the current node data. By default, the query matches `label` case-insensitively. Use `filterMethod` to supply your own predicate. Matching nodes and their ancestors are shown, and branches along the matching paths expand automatically. The active query also applies when the parent replaces the data or lazy loading adds children.

Call `filter('')` to restore the expansion state from before filtering. `hidden: true` always hides the node and its subtree. Filtering affects display only and neither changes node data nor emits `update:nodes`.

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
        <Input :model-value="query" aria-label="Search nodes" placeholder="Search nodes" @update:model-value="handleSearch" />
        <TreeView
            ref="treeRef"
            :nodes="nodes"
            filterable
            :default-expanded="['src']"
        />
    </div>
</template>
```

## Reload Node

Use the component instance's `reloadNode` method to clear a node's children and start a new lazy load. If a request is already pending for that node, only the new request can update its children and loading state. With `retryOnError` enabled, a failed node shows a retry button labeled with its name. Tab to the button and press `Enter` or `Space` to reload. Focus returns to the tree item.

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
    <Button type="button" @click="treeRef?.reloadNode(source.id)">Reload src</Button>
</template>
```

## FAQ

**Q: In checkbox mode, why does the parent node become indeterminate?**

The dash means the branch is partially checked. Check the last available child to include the parent ID. Uncheck a child to remove the parent ID. Activating a partially checked branch clears all enabled nodes in it. For an initial fully checked branch, include its own ID and all enabled descendant IDs.

**Q: How do I expand specific nodes on initial load?**

A: Use the `defaultExpanded` prop to pass an array of node `id` values that should be initially expanded. For example, `:default-expanded="['src', 'components']"` will automatically expand those nodes when the component loads. Subsequent expand/collapse operations will trigger the `update:expanded` event.

**Q: What happens to disabled nodes in checkbox mode?**

A disabled node cannot be selected, expanded or checked. Its checked value stays unchanged when you toggle an ancestor. Enabled children of an expanded disabled branch can still be checked.
