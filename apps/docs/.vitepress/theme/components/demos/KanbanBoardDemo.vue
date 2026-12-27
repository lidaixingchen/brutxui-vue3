<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import {
    Button, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
    Input, KanbanBoard, Label, type KanbanCard, type KanbanColumn,
} from 'brutx-ui-vue'
import { Form } from 'brutx-ui-vue/form'
import { DialogRoot } from 'reka-ui'
import { useI18n } from '@/theme/lib/i18n'

const { lang, text } = useI18n()
const titleId = useId()
const board = ref<HTMLElement | null>(null)

function projectColumns(): KanbanColumn[] {
    return [
        {
            id: 'todo',
            title: text('待办', 'To do'),
            color: 'var(--brutal-primary)',
            cards: [
                {
                    id: 'cover',
                    title: text('设计首页封面', 'Design the cover'),
                    description: text('选定主色和标题字形', 'Choose a color and a headline font.'),
                    tags: [text('设计', 'Design')],
                },
                { id: 'copy', title: text('校对引导文案', 'Edit the intro'), tags: [text('文案', 'Copy')] },
            ],
        },
        {
            id: 'doing',
            title: text('进行中', 'In progress'),
            color: 'var(--brutal-accent)',
            cards: [
                {
                    id: 'mobile',
                    title: text('适配小屏布局', 'Tune mobile layout'),
                    tags: [text('开发', 'Dev'), 'P0'],
                    color: 'var(--brutal-primary)',
                },
            ],
        },
        {
            id: 'done',
            title: text('已完成', 'Done'),
            color: 'var(--brutal-success)',
            cards: [{ id: 'sketch', title: text('确认页面草图', 'Approve sketches') }],
        },
    ]
}

const columns = ref(projectColumns())
const open = ref(false)
const columnId = ref('')
const taskId = ref<string>()
const draft = ref('')
const column = computed(() => columns.value.find(item => item.id === columnId.value))
let nextId = 0
let focusTaskId: string | undefined
let trigger: HTMLElement | null = null

watch(lang, () => {
    open.value = false
    columns.value = projectColumns()
})

function rememberTrigger(event: Event) {
    if (event.target instanceof Element) trigger = event.target.closest<HTMLElement>('[data-card-id], button')
}

function editTask(id: string, task?: KanbanCard) {
    columnId.value = id
    taskId.value = task?.id
    focusTaskId = task?.id
    draft.value = task?.title ?? ''
    open.value = true
}

function saveTask() {
    const title = draft.value.trim()
    if (!title || !column.value) return
    const task = column.value.cards.find(card => card.id === taskId.value)
    if (task) task.title = title
    else {
        focusTaskId = `task-${++nextId}`
        column.value.cards.push({ id: focusTaskId, title })
    }
    open.value = false
}

function returnToTask(event: Event) {
    const target = focusTaskId
        ? Array.from(board.value?.querySelectorAll<HTMLElement>('[data-card-id]') ?? [])
            .find(item => item.dataset.cardId === focusTaskId)
        : trigger
    if (!target?.isConnected) return
    event.preventDefault()
    target.focus()
}
</script>

<template>
    <div class="w-full min-w-0 space-y-3">
        <p class="text-sm font-semibold text-brutal-muted-foreground">
            {{ text('横向滚动查看各列。点卡片改标题，点箭头移动卡片或整列。', 'Scroll across columns. Select a card to rename it. Use the arrows to move cards or columns.') }}
        </p>
        <div ref="board" class="min-w-0" @click.capture="rememberTrigger" @keydown.capture.enter="rememberTrigger">
            <KanbanBoard
                v-model="columns"
                @add-card="editTask"
                @card-click="(task, id) => editTask(id, task)"
            >
                <template #add-todo="{ columnId: id }">
                    <Button variant="primary" size="sm" class="w-full" @click="editTask(id)">
                        {{ text('新建任务', 'New task') }}
                    </Button>
                </template>
            </KanbanBoard>
        </div>
        <DialogRoot v-model:open="open">
            <DialogContent @close-auto-focus="returnToTask">
                <DialogHeader>
                    <DialogTitle>{{ taskId ? text('编辑任务', 'Edit task') : text('新建任务', 'New task') }}</DialogTitle>
                    <DialogDescription>{{ text('所在列', 'Column') }} · {{ column?.title }}</DialogDescription>
                </DialogHeader>
                <Form class="min-w-0 space-y-5 pt-5" @submit="saveTask">
                    <div class="grid min-w-0 gap-3">
                        <Label :for="titleId">{{ text('任务标题', 'Task title') }}</Label>
                        <Input :id="titleId" v-model="draft" required autocomplete="off" />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="outline" @click="open = false">{{ text('取消', 'Cancel') }}</Button>
                        <Button type="submit" variant="primary" :disabled="!draft.trim()">{{ text('保存', 'Save') }}</Button>
                    </DialogFooter>
                </Form>
            </DialogContent>
        </DialogRoot>
    </div>
</template>
