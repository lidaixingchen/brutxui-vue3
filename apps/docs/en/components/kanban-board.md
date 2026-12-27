---
title: KanbanBoard
description: A kanban board component based on native HTML5 Drag and Drop API, supporting multi-column card drag-and-drop, tags, and color labels — ideal for task management scenarios.
translated: true
---

# KanbanBoard

A lightweight kanban board component with no external drag-and-drop library dependencies. Bold-bordered columns and sharp-shadow cards embody the tension of Neo-Brutalism.

## Demo

<ComponentPreview>
  <KanbanBoardDemo />
</ComponentPreview>

## Installation

<InstallationTabs componentName="kanban" />

## Usage

```vue
<script setup>
import { KanbanBoard } from 'brutx-ui-vue'
import type { KanbanColumn } from 'brutx-ui-vue'
import { ref } from 'vue'

const columns = ref<KanbanColumn[]>([
    {
        id: 'todo',
        title: 'Todo',
        color: '#FFE66D',
        cards: [
            { id: 'c1', title: 'Requirement analysis', tags: ['Dev'] },
        ],
    },
    {
        id: 'done',
        title: 'Done',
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

### Column Reordering

Drag column headers to reorder columns. The ordering is synced via `v-model` and triggers the `column-move` event.

```vue
<script setup>
import { ref } from 'vue'
import { KanbanBoard } from 'brutx-ui-vue'

const columns = ref([
    { id: 'todo', title: 'Todo', cards: [] },
    { id: 'done', title: 'Done', cards: [] },
])

function handleColumnMove(columnId, fromIndex, toIndex) {
    console.log('Column', columnId, 'moved from', fromIndex, 'to', toIndex)
}
</script>

<template>
    <KanbanBoard v-model="columns" @column-move="handleColumnMove" />
</template>
```

### Custom Add Card Entry

Listen for `@add-card` to show an add button in each column. Activating it sends the column ID. With `@add-card.once`, all default add buttons disappear after the first use. Supply `#add-{columnId}` to set a custom action for an individual column.

```vue
<script setup>
import { ref } from 'vue'
import { KanbanBoard, Button } from 'brutx-ui-vue'

const columns = ref([
    { id: 'todo', title: 'Todo', cards: [] },
])

function handleAddCard(columnId) {
    columns.value[0].cards.push({ id: Date.now().toString(), title: 'New card' })
}
</script>

<template>
    <KanbanBoard v-model="columns" @add-card="handleAddCard">
        <template #add-todo="{ columnId }">
            <Button variant="primary" size="sm" class="w-full" @click="handleAddCard(columnId)">
                New Task
            </Button>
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
    kanbanRef.value?.moveCard('card-1', 'todo', 1)
}
</script>

<template>
    <KanbanBoard ref="kanbanRef" v-model="columns" />
    <button @click="moveCardRight">Move Card Right</button>
</template>
```

## API Reference

<span id="kanbanboard-props"></span>
<span id="exposed-methods-defineexpose"></span>

<ComponentApi name="kanban-board" />

## Accessibility

- When you tab to a card or an add button, a narrow board scrolls horizontally to reveal its column. The accessible name of the default add button includes the column title.
- Pressing `Enter` after focusing triggers `card-click`; `Space` grabs or releases the card
- Empty columns display a localized prompt text to guide users to drag and drop cards
- To **move a card with the keyboard**, focus it and press `Space` to grab it. Use the arrow keys to preview its position, then press `Space` again to drop it and commit the move. Press `Escape` to cancel and return focus to the card. Moving away with `Tab` or `Shift+Tab` also cancels the preview and keeps focus on the new control.
  - `↑/↓`: Move card up/down within the current column
  - `←` and `→` move to the adjacent column on the left and right of the screen. In a right-to-left layout, Left moves to the next column in the data. The `moveCard` method always uses data order.
- The grabbed card is highlighted and marked with `aria-grabbed="true"`. A dashed border identifies the card in forced colors mode.
- The `aria-live="polite"` region announces preview and committed positions. A valid drop emits one `update:modelValue` event and one `card-move` event.

### Keyboard Drag Example

```vue
<script setup>
import { ref } from 'vue'
import { KanbanBoard } from 'brutx-ui-vue'

const columns = ref([
    { id: 'todo', title: 'Todo', cards: [
        { id: 'c1', title: 'Task 1' },
        { id: 'c2', title: 'Task 2' },
    ]},
    { id: 'done', title: 'Done', cards: [] },
])
</script>

<template>
    <!-- Users can:
         1. Tab to focus a card
         2. Press Space to grab the card
         3. Use arrow keys to move the card
         4. Press Space to drop the card
         5. Press Escape to cancel
    -->
    <KanbanBoard v-model="columns" />
</template>
```

## FAQ

**Q: Why isn't the data updated after dragging a card?**

A: `KanbanBoard` uses `v-model` for two-way data binding. Make sure the `columns` passed in are reactive data (using `ref` or `reactive`). The component automatically updates the data via the `update:modelValue` event after a card move or column reorder. If you use a plain variable, the data will not sync.

**Q: Does dragging work on mobile devices?**

A: The component is built on the native HTML5 Drag and Drop API, which may have limited support on mobile browsers. If you need to use it on mobile, test compatibility on the target device or consider providing an alternative interaction method (e.g., button-based actions) for mobile.

**Q: How can I limit the number of cards in a column?**

A: The component does not provide a built-in card count limit. You can implement this by listening to the `card-move` event, checking the card count of the target column in the event handler, and moving the card back to the original column by modifying the data if the limit is exceeded.
