---
title: KanbanBoard 看板
description: 基于原生 HTML5 拖拽 API 的看板组件，支持多列卡片拖拽移动、标签、颜色标记，适合任务管理场景。
---

# KanbanBoard 看板

轻量级、无外部拖拽库依赖的看板组件，粗边框列 + 硬朗阴影卡片尽显新粗野主义张力。

## 预览

<ComponentPreview>
  <KanbanBoardDemo />
</ComponentPreview>

## 安装

<InstallationTabs componentName="kanban" />

## 用法

```vue
<script setup>
import { KanbanBoard } from 'brutx-ui-vue'
import type { KanbanColumn } from 'brutx-ui-vue'
import { ref } from 'vue'

const columns = ref<KanbanColumn[]>([
    {
        id: 'todo',
        title: '待办',
        color: '#FFE66D',
        cards: [
            { id: 'c1', title: '需求分析', tags: ['研发'] },
        ],
    },
    {
        id: 'done',
        title: '已完成',
        cards: [],
    },
])
</script>

<template>
    <KanbanBoard
        v-model="columns"
        @card-move="(id, from, to) => console.log(id, from, to)"
    />
</template>
```

### 列排序

拖拽列标题即可在列之间重新排序，排序结果通过 `v-model` 同步，并触发 `column-move` 事件。

```vue
<script setup>
import { ref } from 'vue'
import { KanbanBoard } from 'brutx-ui-vue'

const columns = ref([
    { id: 'todo', title: '待办', cards: [] },
    { id: 'done', title: '已完成', cards: [] },
])

function handleColumnMove(columnId, fromIndex, toIndex) {
    console.log('列', columnId, '从', fromIndex, '移动到', toIndex)
}
</script>

<template>
    <KanbanBoard v-model="columns" @column-move="handleColumnMove" />
</template>
```

### 自定义添加卡片入口

监听 `@add-card` 后，各列底部会显示添加按钮，激活时传出所在列的 ID。使用 `@add-card.once` 时，首次添加后各列的默认按钮会收起。可直接用 `#add-{columnId}` 插槽为指定列提供自定义入口。

```vue
<script setup>
import { ref } from 'vue'
import { KanbanBoard, Button } from 'brutx-ui-vue'

const columns = ref([
    { id: 'todo', title: '待办', cards: [] },
])

function handleAddCard(columnId) {
    columns.value[0].cards.push({ id: Date.now().toString(), title: '新卡片' })
}
</script>

<template>
    <KanbanBoard v-model="columns" @add-card="handleAddCard">
        <template #add-todo="{ columnId }">
            <Button variant="primary" size="sm" class="w-full" @click="handleAddCard(columnId)">
                新建任务
            </Button>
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

通过 `ref` 访问组件实例后可调用以下方法：

```vue
<script setup>
import { ref } from 'vue'
import { KanbanBoard } from 'brutx-ui-vue'

const kanbanRef = ref(null)
const columns = ref([
    { id: 'todo', title: 'Todo', cards: [{ id: 'card-1', title: 'Task 1' }] },
    { id: 'done', title: 'Done', cards: [] },
])

function moveCardRight() {
    // 将卡片移动到右侧列
    kanbanRef.value?.moveCard('card-1', 'todo', 1)
}
</script>

<template>
    <KanbanBoard ref="kanbanRef" v-model="columns" />
    <button @click="moveCardRight">Move Card Right</button>
</template>
```

## API 参考

<span id="kanbanboard-props"></span>
<span id="事件"></span>
<span id="插槽"></span>
<span id="方法-defineexpose"></span>

<ComponentApi name="kanban-board" />

## 可访问性

- 用 `Tab` 聚焦卡片或添加按钮时，窄栏看板会横向滚动，露出所在列。默认添加按钮的无障碍名称包含列标题。
- 聚焦后按 `Enter` 键可触发 `card-click` 事件，`Space` 用于抓取和放下卡片
- 空列会显示本地化的提示文本，引导用户拖放卡片
- **键盘拖拽**时，聚焦卡片后按 `Space` 抓取，使用方向键预览位置，再次按 `Space` 放下并提交。按 `Escape` 会取消预览并将焦点留在原卡片上。用 `Tab` 或 `Shift+Tab` 移出卡片也会取消预览，焦点移至新控件。
  - `↑/↓`：在当前列内上下移动卡片
  - `←` 和 `→` 分别移到屏幕左侧和右侧的相邻列。从右向左布局时，左侧对应数据中的下一列。调用 `moveCard` 时，方向参数仍按数据顺序解释。
- 抓取时卡片会高亮并设置 `aria-grabbed="true"`。强制颜色模式下，虚线边框标识正在移动的卡片。
- 预览与实际提交的位置通过 `aria-live="polite"` 区域播报。放下后的有效移动触发一次 `update:modelValue` 和一次 `card-move`

### 键盘拖拽示例

```vue
<script setup>
import { ref } from 'vue'
import { KanbanBoard } from 'brutx-ui-vue'

const columns = ref([
    { id: 'todo', title: '待办', cards: [
        { id: 'c1', title: '任务 1' },
        { id: 'c2', title: '任务 2' },
    ]},
    { id: 'done', title: '已完成', cards: [] },
])
</script>

<template>
    <!-- 用户可以：
         1. Tab 聚焦到卡片
         2. 按 Space 抓取卡片
         3. 使用方向键移动卡片
         4. 按 Space 放下卡片
         5. 按 Escape 取消操作
    -->
    <KanbanBoard v-model="columns" />
</template>
```

## 常见问题

**Q: 为什么拖拽卡片后数据没有更新？**

A: `KanbanBoard` 使用 `v-model` 双向绑定数据。请确保传入的 `columns` 是响应式数据（使用 `ref` 或 `reactive`），组件会在卡片移动或列排序后通过 `update:modelValue` 事件自动更新数据。如果使用普通变量，数据将无法同步。

**Q: 移动端是否支持拖拽？**

A: 组件基于原生 HTML5 拖拽 API 实现，在移动端浏览器上的支持可能有限。如果需要在移动端使用，建议测试目标设备的兼容性，或考虑为移动端提供替代的交互方式（如通过按钮操作）。

**Q: 如何限制某个列中的卡片数量？**

A: 组件本身不提供卡片数量限制功能。可以通过监听 `card-move` 事件，在事件处理函数中判断目标列的卡片数量，如果超出限制则通过修改数据将卡片移回原列来实现。
