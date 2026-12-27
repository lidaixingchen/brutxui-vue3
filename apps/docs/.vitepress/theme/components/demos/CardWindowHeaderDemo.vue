<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { Button, CardWindowHeader } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const collapsed = ref(false)
const closed = ref(false)
const warningsOnly = ref(false)
const panel = useTemplateRef<HTMLElement>('panel')
let closedFromEnd = false

async function closeWindow(event: MouseEvent | KeyboardEvent) {
    const controls = panel.value?.querySelectorAll('button')
    closedFromEnd = event.currentTarget === controls?.item(controls.length - 1)
    closed.value = true
    await nextTick()
    panel.value?.querySelector('button')?.focus()
}

async function reopenWindow() {
    closed.value = false
    collapsed.value = false
    await nextTick()
    const controls = panel.value?.querySelectorAll('button')
    controls?.item(closedFromEnd ? controls.length - 1 : 0)?.focus()
}
</script>

<template>
    <div class="w-full min-w-0 space-y-6 wrap-anywhere">
        <div ref="panel" class="space-y-3">
            <h3 class="text-sm font-black">{{ text('折叠、展开与关闭', 'Collapse, expand and close') }}</h3>
            <div v-if="!closed" class="overflow-hidden rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal">
                <CardWindowHeader
                    :title="text('印刷队列', 'Print queue')"
                    closable
                    :minimizable="!collapsed"
                    :maximizable="collapsed"
                    interactive-lamps
                    :close-aria-label="text('关闭队列', 'Close queue')"
                    :minimize-aria-label="text('折叠队列', 'Collapse queue')"
                    :maximize-aria-label="text('展开队列', 'Expand queue')"
                    @close="closeWindow"
                    @minimize="collapsed = true"
                    @maximize="collapsed = false"
                />
                <div v-show="!collapsed" class="space-y-2 p-4 text-sm">
                    <p class="font-mono font-bold">poster.pdf · {{ text('正在印刷', 'Printing') }}</p>
                    <p>{{ text('选择带图标的指示灯或右侧按钮来操作窗口。', 'Use a lamp with an icon or a button on the right to control the window.') }}</p>
                </div>
            </div>
            <div v-else class="space-y-3 rounded-brutal border-3 border-dashed border-brutal p-4 text-center">
                <p class="text-sm font-bold">{{ text('队列窗口已关闭', 'Queue window closed') }}</p>
                <Button type="button" size="sm" @click="reopenWindow">{{ text('重新打开', 'Reopen') }}</Button>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('静态标题栏', 'Decorative controls') }}</h3>
            <div class="overflow-hidden rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal">
                <CardWindowHeader :title="text('设备状态', 'Printer status')" />
                <p class="p-4 font-mono text-sm font-bold">{{ text('就绪 · 已装入再生纸', 'Ready · Recycled paper loaded') }}</p>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('仅显示标题与指示灯', 'Title and lamps only') }}</h3>
            <div class="overflow-hidden rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal">
                <CardWindowHeader :title="text('作业记录', 'Print history')" :show-controls="false" />
                <p class="p-4 font-mono text-sm font-bold">proof.pdf · {{ text('已完成', 'Completed') }}</p>
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('自定义操作', 'Custom action') }}</h3>
            <div class="overflow-hidden rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal">
                <CardWindowHeader :title="text('检查结果', 'Preflight')">
                    <template #actions>
                        <Button
                            type="button"
                            size="sm"
                            :variant="warningsOnly ? 'accent' : 'outline'"
                            :pressed="warningsOnly"
                            @click="warningsOnly = !warningsOnly"
                        >
                            {{ text('只看警告', 'Warnings only') }}
                        </Button>
                    </template>
                </CardWindowHeader>
                <ul class="space-y-2 p-4 text-sm font-bold">
                    <li v-show="!warningsOnly">{{ text('通过 · 字体已嵌入', 'Pass · Fonts embedded') }}</li>
                    <li>{{ text('警告 · 缺少裁切线', 'Warning · Missing trim marks') }}</li>
                </ul>
            </div>
        </div>
    </div>
</template>
