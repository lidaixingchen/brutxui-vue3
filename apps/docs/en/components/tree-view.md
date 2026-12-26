---
title: TreeView
description: Recursive tree component supporting node expand/collapse, single selection, checkbox, icons, and custom indentation. Ideal for file systems, category hierarchies, and more.
translated: true
---

# TreeView

A recursive expandable hierarchical data visualization component with built-in folder/file icons, supporting keyboard navigation and controlled single/checkbox selection states.

## Item interaction

Selection, current-item highlighting, and drop targets are distinct. Single-select checkmark slots stay fixed. Arrow-key branch expansion and collapse retain the existing node selection behavior. Classic uses lemon yellow with black text; other presets retain their own highlight pairs. See [theme customization](/en/guide/theme#collection-item-highlighting).

## Demo

<ComponentPreview>
  <TreeViewDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="tree-view" />

## Usage

```vue
<script setup>
import { ref } from 'vue'
import { TreeView } from 'brutx-ui-vue'
import type { TreeNode } from 'brutx-ui-vue'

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

const selected = ref(null)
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
<script setup>
import { ref } from 'vue'
import { TreeView } from 'brutx-ui-vue'
import type { TreeNode } from 'brutx-ui-vue'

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
| `checkbox` | Checkbox mode; each node renders a `Checkbox` with cascading selection -- checking a parent selects all descendants; when only some descendants are checked, the parent shows an indeterminate state (`aria-checked="mixed"`). Checked items are two-way bound via `v-model:checkedIds`. Nodes with `disabled: true` cannot be checked |

## Data Types

```ts
interface TreeNode {
    id: string            // Unique identifier
    label: string         // Display text
    icon?: string         // Node icon (reserved field, currently unused)
    children?: TreeNode[] // Child nodes (omit for leaf nodes)
    data?: unknown        // Custom attached data
    disabled?: boolean    // Whether disabled (cannot be checked in checkbox mode)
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
<script setup>
import { TreeView } from 'brutx-ui-vue'
import type { TreeNode } from 'brutx-ui-vue'

const nodes: TreeNode[] = [
    { id: 'root', label: 'Root', isLeaf: false },
]

async function loadChildren(node: TreeNode): Promise<TreeNode[]> {
    const response = await fetch(`/api/children/${node.id}`)
    return response.json()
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
<script setup>
import { ref } from 'vue'
import { TreeView } from 'brutx-ui-vue'
import type { TreeNode } from 'brutx-ui-vue'

const treeRef = ref()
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

function handleSearch() {
    treeRef.value?.filter(query.value)
}
</script>

<template>
    <div>
        <input v-model="query" @input="handleSearch" placeholder="Search nodes..." />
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
<script setup>
import { ref } from 'vue'
import { TreeView } from 'brutx-ui-vue'
import type { TreeNode } from 'brutx-ui-vue'

const treeRef = ref()

function refreshNode(nodeKey: string) {
    treeRef.value?.reloadNode(nodeKey)
}
</script>

<template>
    <TreeView
        ref="treeRef"
        :nodes="nodes"
        lazy
        :load="loadChildren"
    />
    <button @click="refreshNode('src')">Reload src Node</button>
</template>
```

## FAQ

**Q: In checkbox mode, why does the parent node become indeterminate?**

A: This is by design with cascading selection. When only some of a parent node's children are checked, the parent displays an indeterminate state (`aria-checked="mixed"`), indicating "partially selected". The parent only shows as fully checked when all children are checked. Conversely, checking a parent automatically checks all its descendants.

**Q: How do I expand specific nodes on initial load?**

A: Use the `defaultExpanded` prop to pass an array of node `id` values that should be initially expanded. For example, `:default-expanded="['src', 'components']"` will automatically expand those nodes when the component loads. Subsequent expand/collapse operations will trigger the `update:expanded` event.

**Q: What happens to disabled nodes in checkbox mode?**

A: Nodes with `disabled: true` cannot be checked in checkbox mode, and their checkbox will display as disabled. If a parent node is disabled, its children can still be independently checked. Disabled nodes do not affect click-to-select behavior in single mode (single mode does not use the `disabled` property).
