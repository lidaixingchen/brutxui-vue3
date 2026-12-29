---
title: Tree Select
description: A tree dropdown select using the recursive TreeSelectNode component with Popover, supporting single-select, multi-select, search filtering, and arbitrary depth tree structures.
translated: true
---

# Tree Select

A neo-brutalist style tree dropdown select component that uses the recursive `TreeSelectNode` component to render hierarchical structures, combined with `Popover` for dropdown interaction. Supports single-select, multi-select, and search filtering. Ideal for file selection, category selection, organization charts, and similar scenarios.

## Item interaction

Node selection marks are separate from current-item highlighting, with stable indentation and marker slots. Adjacent navigation and Home/End skip disabled nodes. Classic uses lemon yellow with black text; other presets retain their own highlight pairs. See [theme customization](/en/guide/theme#collection-item-highlighting).

## Demo

<ComponentPreview>
    <TreeSelectDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="tree-select" />

## Usage

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'docs',
        label: 'Documentation',
        children: [
            { id: 'guide', label: 'Guide' },
            { id: 'api', label: 'API Reference' },
        ],
    },
    {
        id: 'src',
        label: 'Source',
        children: [
            {
                id: 'components',
                label: 'Components',
                children: [
                    { id: 'button', label: 'Button.vue' },
                    { id: 'input', label: 'Input.vue' },
                ],
            },
            { id: 'utils', label: 'Utilities' },
        ],
    },
]

const selected = ref<ComponentProps<typeof TreeSelect>['modelValue']>()
</script>

<template>
    <Label :for="id">File</Label>
    <TreeSelect
        :id="id"
        v-model="selected"
        :nodes="nodes"
        placeholder="Choose…"
        searchable
        clearable
    />
</template>
```

### Multi-select Mode

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'components',
        label: 'Components',
        children: [
            { id: 'button', label: 'Button.vue' },
            { id: 'input', label: 'Input.vue' },
        ],
    },
]
const selected = ref<ComponentProps<typeof TreeSelect>['modelValue']>([])
</script>

<template>
    <Label :for="id">Files</Label>
    <TreeSelect
        :id="id"
        v-model="selected"
        :nodes="nodes"
        placeholder="Choose…"
        multiple
        searchable
        clearable
    />
</template>
```

### Search Filtering

With `searchable` enabled, the search field matches a case-insensitive substring of each node's `label`. Ancestors of matching nodes expand automatically, including when `nodes` changes during a search. Clearing the query or closing the panel restores the expansion state from before the search.

When only a folder’s name matches, it stays collapsed and appears disabled. Arrow keys skip it. Users can select enabled leaf nodes, and the `select` event returns the original node data.

### Disabling Nodes

Set `disabled: true` on a `TreeNode` to disable selection of that node:

```ts
const nodes = [
    { id: '1', label: 'Selectable node' },
    { id: '2', label: 'Disabled node', disabled: true },
]
```

### Controlled Expansion

Bind `v-model:open` to open the file tree from a separate button. Choosing a file updates the selection and closes the panel.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'components',
        label: 'Components',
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
    <Button type="button" @click="isOpen = true">Browse files</Button>
    <Label :for="id">File</Label>
    <TreeSelect
        :id="id"
        v-model="selected"
        v-model:open="isOpen"
        :nodes="nodes"
        placeholder="Choose…"
    />
</template>
```

### Arbitrary Depth Support

The component uses recursive rendering and supports tree structures of any depth, not limited to two levels.

## Variants

| Variant | Description |
|---------|-------------|
| `single` | Default single-select mode, `modelValue` is `string \| undefined` |
| `multiple` | Multi-select mode (set the `multiple` prop), `modelValue` is `string[]` |

## Sizes

| Size | Description |
|------|-------------|
| `sm` | Small trigger |
| `default` | Default trigger |
| `lg` | Large trigger |

## Data Types

```ts
interface TreeNode {
    id: string              // Unique identifier
    label: string           // Display text
    children?: TreeNode[]   // Child nodes (omit for leaf nodes)
    icon?: string           // Node icon
    disabled?: boolean      // Whether disabled
    data?: unknown          // Custom attached data
}
```

### TreeSelectLocale

The component uses the `useLocale` composable for i18n support. You can customize text via `TreeSelectLocale`:

```ts
interface TreeSelectLocale {
    placeholder: string        // Trigger placeholder text
    searchPlaceholder: string  // Search box placeholder text
    search: string             // Search box ARIA label
    emptyText: string          // No results text
    selectedCount: string      // Count text when multi-select exceeds maxDisplay, supports {count} interpolation
    clear: string              // Clear button ARIA label
}
```

## API Reference

<span id="exposed-methods-defineexpose"></span>

<ComponentApi name="tree-select" />

## Accessibility

- With `clearable` enabled, an active selector with a value shows a separate clear button. Tap it or press `Tab` from the trigger, then `Enter` or `Space`. Focus returns to the trigger.
- With the trigger focused, press `↓`, `↑`, or `Alt + ↓` to open the panel. From the search field, press `↓` to focus the first enabled result or `↑` to focus the last. When filtering, these keys skip ancestors shown only for context. Focus stays in the search field if there are no enabled matches.
- The empty result message describes the trigger and search field. Use `PageDown` and `PageUp` to read a long message. When the panel has no search field and results arrive, press `↓` or `↑` on the trigger to focus the first or last enabled node.
- Use unmodified keys to navigate and select in the panel. IME composition, canceled key events, and modified shortcuts leave the selection unchanged.
- Use `↑` and `↓` to move between nodes and `Home` and `End` to jump to the first and last nodes. Press `→` to expand or enter a branch and `←` to collapse it or return to its parent. In right-to-left layouts, use `←` to expand and `→` to collapse.
- **ARIA Attributes**: The trigger uses `role="combobox"` and `aria-expanded`; the dropdown list uses `role="tree"` and `role="treeitem"`; multi-select mode adds `aria-multiselectable`; disabled state uses `aria-disabled`
- **Name association**: The native trigger button supports a visible `Label` associated through `id` and `for`. Name priority is `ariaLabelledby`, `ariaLabel`, associated visible `Label`, then the current placeholder. The placeholder is exposed through the native `title` fallback, which also shows the browser hover tooltip. The search field inside the panel keeps its own accessible name.
- The popup and tree share the trigger’s accessible name. The expanded trigger and search field both reference the tree through `aria-controls`.
- **Focus Management**: Uses roving tabindex for focus management; disabled nodes have `tabindex="-1"`
- **Navigation after data updates** continues from the focused node when it is reordered or moved. If the node is removed or moves into a collapsed branch, focus returns to its nearest available former ancestor or a nearby available item. When the tree has no available items, focus returns to the search field or trigger.

## Using the component ref

Replace `expandedIds` with a new set of folder IDs, then set `open` to `true` to show the expanded tree.

```vue
<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Label, TreeSelect, type ComponentProps, type TreeNode } from 'brutx-ui-vue'

const id = useId()
const nodes: TreeNode[] = [
    {
        id: 'components',
        label: 'Components',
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
    <Button type="button" @click="expandAll">Expand all folders</Button>
    <Label :for="id">File</Label>
    <TreeSelect
        ref="treeRef"
        :id="id"
        v-model="selected"
        :nodes="nodes"
        placeholder="Choose…"
    />
</template>
```

## FAQ

**Q: Why can't some nodes be found during search filtering?**

A: Search checks every level. Make sure the node's `label` contains the query.

**Q: The `modelValue` type differs between single-select and multi-select modes. How do I handle this uniformly?**

A: In single-select mode, `modelValue` is `string | undefined`; in multi-select mode, it is `string[]`. In TypeScript projects, determine the type based on whether the `multiple` attribute is set. If you need to dynamically switch modes, consider using conditional types or defining separate ref variables.

**Q: How do I control the display height when the dropdown has many items?**

A: Use the `maxHeight` prop to control the maximum height of the dropdown list (default: `'15rem'`). When tree nodes exceed the maximum height, the list automatically shows a scrollbar. You can pass any valid CSS height value, such as `'200px'` or `'50vh'`.
