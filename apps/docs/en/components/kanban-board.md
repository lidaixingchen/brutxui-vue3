---
title: KanbanBoard
description: Reorder cards and columns with drag and drop, touch controls, or a keyboard. Customize how tasks are added and accept or reject changes.
translated: true
---

# KanbanBoard

Organize tasks by stage. Drag a card to reorder it or move it to another stage. Select the count beside a heading to move the column. Select a task in the demo to rename it.

## Demo

<ComponentPreview>
  <KanbanBoardDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="kanban" />

## Usage

Use `v-model` to store each new order. Give every column a unique ID and keep card IDs unique across the board. Pair each `color` marker with a title or tag to identify the status.

Select a card or press `Enter` to reveal move options. When you bind `@card-click`, the card runs your action and the arrow button in its corner opens the move options.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'

const columns = ref<KanbanColumn[]>([
    {
        id: 'todo',
        title: 'To do',
        color: 'var(--brutal-primary)',
        cards: [
            { id: 'cover', title: 'Design the cover', tags: ['Design'] },
            { id: 'copy', title: 'Review the copy', color: 'var(--brutal-accent)' },
        ],
    },
    { id: 'done', title: 'Done', cards: [] },
])
</script>

<template>
    <KanbanBoard v-model="columns" />
</template>
```

### Column Reordering

Drag a heading or select the count button and choose a position. `column-move` provides the column ID, original index, and destination index. Both indices start at zero.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'

const columns = ref<KanbanColumn[]>([
    { id: 'todo', title: 'To do', cards: [{ id: 'cover', title: 'Design the cover' }] },
    { id: 'done', title: 'Done', cards: [] },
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

### Custom Add Card Entry

Bind `@add-card` to display a button at the bottom of each column. It passes the column ID. With `@add-card.once`, the default buttons disappear after the first activation. Use `#add-{columnId}` to replace the control for a specific column.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'
import { Button } from 'brutx-ui-vue/button'

const columns = ref<KanbanColumn[]>([
    { id: 'todo', title: 'To do', cards: [{ id: 'cover', title: 'Design the cover' }] },
    { id: 'done', title: 'Done', cards: [] },
])

let nextId = 0

function addTask(id: string) {
    const column = columns.value.find(item => item.id === id)
    if (!column) return
    nextId += 1
    column.cards.push({ id: `task-${nextId}`, title: `Task ${nextId}` })
}
</script>

<template>
    <KanbanBoard v-model="columns" @add-card="addTask">
        <template #add-todo="{ columnId }">
            <Button size="sm" class="w-full" @click="addTask(columnId)">New task</Button>
        </template>
    </KanbanBoard>
</template>
```

## Data Types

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

## Programmatic Control

`moveCard` takes a card ID, current column ID, and direction. Use `1` for the next column in data order and `-1` for the previous one. With `'in-column'` as the fourth argument, those values mean down and up. This example recalculates the direction when you swap columns.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'
import { Button } from 'brutx-ui-vue/button'

const columns = ref<KanbanColumn[]>([
    { id: 'todo', title: 'To do', cards: [{ id: 'cover', title: 'Design the cover' }] },
    { id: 'done', title: 'Done', cards: [] },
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
    <Button @click="moveCover">Move the cover task to the other column</Button>
</template>
```

## API Reference

<span id="kanbanboard-props"></span>
<span id="exposed-methods-defineexpose"></span>

<ComponentApi name="kanban-board" />

## Accessibility

- Use `Tab` to reach column counts, cards, and add buttons. On narrow screens the board reveals the focused column. A single card in a one-column board is focusable when you bind `@card-click`.
- Use `Enter` to open move options, `Tab` to browse available directions, and `Enter` to confirm. `Escape` closes the options and returns focus to the original button or card.
- Press `Space` on a movable card to grab it. Up and Down preview positions in the same column. Left and Right follow the screen direction. In right-to-left layouts, Left moves to the next column in the data.
- Press `Space` again to commit or `Escape` to cancel and return to the original card. Leaving with `Tab` or `Shift+Tab` cancels the preview and keeps focus on the next control.
- The grabbed card is highlighted with `aria-grabbed="true"` and a dashed border in forced colors. A polite live region announces previews and committed moves. Each valid card move emits `update:modelValue` and `card-move` once.

### Keyboard Drag Example

Grab the first card, press Down, then press `Space`. Watch the order and the stage summary change.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { KanbanBoard, type KanbanColumn } from 'brutx-ui-vue/kanban'

const columns = ref<KanbanColumn[]>([
    {
        id: 'todo',
        title: 'To do',
        cards: [
            { id: 'cover', title: 'Design the cover' },
            { id: 'copy', title: 'Review the copy' },
        ],
    },
    { id: 'done', title: 'Done', cards: [] },
])
</script>

<template>
    <KanbanBoard v-model="columns" />
    <ul>
        <li v-for="column in columns" :key="column.id">
            {{ column.title }} · {{ column.cards.map(card => card.title).join(', ') || 'Empty' }}
        </li>
    </ul>
</template>
```

## FAQ

**How do I move a card on a phone?**

Tap the card or its move button and choose a direction or a neighboring column. Moving across columns puts the card at the end of the destination. Tap a column count to reorder columns.

**How do I keep a new order?**

Bind a reactive column array with `v-model` or pair `:model-value` with `@update:model-value` to accept the proposed order. A keyboard preview leaves the original data intact.

**How can I limit the number of tasks in a column?**

In a controlled board, inspect `cards.length` for each proposed column in `@update:model-value`. Accept the update only if it meets the limit and explain any rejection to the user. `card-move` describes the request. The columns you supply determine the final position.
