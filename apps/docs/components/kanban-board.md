---
title: KanbanBoard 看板
description: 使用拖放、点按或键盘给任务排序，支持自定义添加入口和受控更新。
---

# KanbanBoard 看板

按列管理任务。拖动卡片可以调整顺序或切换阶段，点列标题旁的计数按钮可以移动整列。演示中的任务可直接点开改名。

## 预览

<ComponentPreview>
  <KanbanBoardDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="kanban" />

## 用法

用 `v-model` 保存排序结果。列 ID 在看板内唯一，卡片 ID 跨列唯一。`color` 接受 CSS 颜色值，配合标题或标签表达状态。

点卡片或按 `Enter` 展开移动选项。绑定 `@card-click` 后，卡片本身触发你的操作，右上角的箭头按钮负责移动。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'

const columns = ref<KanbanColumn[]>([
    {
        id: 'todo',
        title: '待办',
        color: 'var(--brutal-primary)',
        cards: [
            { id: 'cover', title: '设计封面', tags: ['设计'] },
            { id: 'copy', title: '校对文案', color: 'var(--brutal-accent)' },
        ],
    },
    { id: 'done', title: '已完成', cards: [] },
])
</script>

<template>
    <KanbanBoard v-model="columns" />
</template>
```

### 列排序

拖动列标题，或点计数按钮选择目标位置。`column-move` 按顺序传出列 ID、原下标和目标下标。下标从零开始。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'

const columns = ref<KanbanColumn[]>([
    { id: 'todo', title: '待办', cards: [{ id: 'cover', title: '设计封面' }] },
    { id: 'done', title: '已完成', cards: [] },
])

const message = ref('')

function trackMove(id: string, from: number, to: number) {
    const column = columns.value.find(item => item.id === id)
    message.value = `${column?.title} · ${from + 1} → ${to + 1}`
}
</script>

<template>
    <KanbanBoard v-model="columns" @column-move="trackMove" />
    <p role="status">{{ message }}</p>
</template>
```

### 自定义添加卡片入口

绑定 `@add-card` 后，各列底部会显示添加按钮。点按时传出列 ID。使用 `@add-card.once` 时，首次触发后所有默认添加按钮都会收起。`#add-{columnId}` 可替换指定列的入口。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'
import { Button } from 'brutx-ui-vue/button'

const columns = ref<KanbanColumn[]>([
    { id: 'todo', title: '待办', cards: [{ id: 'cover', title: '设计封面' }] },
    { id: 'done', title: '已完成', cards: [] },
])

let nextId = 0

function addTask(id: string) {
    const column = columns.value.find(item => item.id === id)
    if (!column) return
    nextId += 1
    column.cards.push({ id: `task-${nextId}`, title: `任务 ${nextId}` })
}
</script>

<template>
    <KanbanBoard v-model="columns" @add-card="addTask">
        <template #add-todo="{ columnId }">
            <Button size="sm" class="w-full" @click="addTask(columnId)">新建任务</Button>
        </template>
    </KanbanBoard>
</template>
```

## 数据类型

```ts
interface KanbanCard {
    id: string
    title: string
    description?: string
    tags?: string[]
    color?: string
}

interface KanbanColumn {
    id: string
    title: string
    color?: string
    cards: KanbanCard[]
}
```

## 程序化控制

`moveCard` 接收卡片 ID、当前列 ID 和方向。`1` 指向数据中的下一列，`-1` 指向上一列。第四个参数传 `'in-column'` 时，同样的方向值分别表示下移和上移。下面的示例在两列间移动封面任务，手动交换列后仍按当前顺序计算方向。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'
import { Button } from 'brutx-ui-vue/button'

const columns = ref<KanbanColumn[]>([
    { id: 'todo', title: '待办', cards: [{ id: 'cover', title: '设计封面' }] },
    { id: 'done', title: '已完成', cards: [] },
])

const board = ref<InstanceType<typeof KanbanBoard>>()

function moveCover() {
    const index = columns.value.findIndex(item => item.cards.some(card => card.id === 'cover'))
    const current = columns.value[index]
    if (current) board.value?.moveCard('cover', current.id, index === 0 ? 1 : -1)
}
</script>

<template>
    <KanbanBoard ref="board" v-model="columns" />
    <Button @click="moveCover">将封面任务移到另一列</Button>
</template>
```

## API 参考

<span id="kanbanboard-props"></span>
<span id="事件"></span>
<span id="插槽"></span>
<span id="方法-defineexpose"></span>

<ComponentApi name="kanban-board" />

## 可访问性

- 按 `Tab` 聚焦列计数按钮、卡片或添加按钮，窄屏会露出当前列。只有一列且只有一张卡片时，绑定 `@card-click` 可让卡片接收焦点。
- 用 `Enter` 展开移动选项，按 `Tab` 浏览可用方向，再按 `Enter` 确认。`Escape` 关闭选项并返回原按钮或卡片。
- 聚焦可移动的卡片后按 `Space` 抓取。上下键在同列内预览排序，左右键沿屏幕方向预览跨列移动。在从右向左的布局中，左键移向数据中的下一列。
- 再按 `Space` 提交，按 `Escape` 撤销并聚焦原卡片。用 `Tab` 或 `Shift+Tab` 离开卡片也会撤销预览，焦点留在新控件上。
- 抓取时卡片会高亮并设置 `aria-grabbed="true"`，强制颜色模式下显示虚线边框。预览与提交结果通过 `aria-live="polite"` 播报。一次有效的卡片移动会发出一次 `update:modelValue` 和一次 `card-move`。

### 键盘拖拽示例

抓取第一张任务卡，按下方向键再按 `Space`。观察列表顺序和下方的当前阶段。

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'

const columns = ref<KanbanColumn[]>([
    {
        id: 'todo',
        title: '待办',
        cards: [
            { id: 'cover', title: '设计封面' },
            { id: 'copy', title: '校对文案' },
        ],
    },
    { id: 'done', title: '已完成', cards: [] },
])
</script>

<template>
    <KanbanBoard v-model="columns" />
    <ul>
        <li v-for="column in columns" :key="column.id">
            {{ column.title }} · {{ column.cards.map(card => card.title).join('、') || '空' }}
        </li>
    </ul>
</template>
```

## 常见问题

**如何在手机上移动卡片？**

点卡片或卡片右上角的移动按钮，再选方向或相邻列名。跨列移动会将卡片放在目标列末尾。点列标题旁的计数按钮可调整整列顺序。

**如何同步排序结果？**

用 `v-model` 绑定响应式列数组，或将 `:model-value` 与 `@update:model-value` 配对，接收下一份列数据。预览过程中原数组保持不变。

**如何限制每列的任务数？**

受控使用时，在 `@update:model-value` 中检查候选列的 `cards.length`。仅在符合容量限制时才写回列数组，超出时提示用户。`card-move` 描述本次移动请求，最终位置由写回的列数据决定。
