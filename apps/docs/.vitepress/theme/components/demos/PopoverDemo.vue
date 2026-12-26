<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Kbd } from 'brutx-ui-vue'
import { Popover, PopoverContent, PopoverTrigger } from 'brutx-ui-vue/popover'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const helpOpen = ref(false)
const sideOffset = 20
const alignments = computed(() => [
    { align: 'start', label: text('起始', 'Start'), hint: text('面板与按钮的起始边对齐。', 'The panel lines up with the start of the button.') },
    { align: 'center', label: text('居中', 'Center'), hint: text('面板与按钮的中心对齐。', 'The panel is centered on the button.') },
    { align: 'end', label: text('结束', 'End'), hint: text('面板与按钮的结束边对齐。', 'The panel lines up with the end of the button.') },
] as const)
</script>

<template>
    <div class="w-full min-w-0 space-y-6">
        <div class="space-y-2">
            <p class="text-sm font-bold">{{ text('基础用法', 'Basic usage') }}</p>
            <Popover v-model:open="helpOpen">
                <PopoverTrigger as-child>
                    <Button>{{ text('键盘操作', 'Keyboard help') }}</Button>
                </PopoverTrigger>
                <PopoverContent class="grid gap-4">
                    <div class="flex flex-wrap items-center gap-2 text-sm font-medium">
                        <Kbd>Esc</Kbd>
                        {{ text('关闭面板并返回按钮', 'Close and return to the button') }}
                    </div>
                    <Button size="sm" variant="outline" @click="helpOpen = false">
                        {{ text('知道了', 'Got it') }}
                    </Button>
                </PopoverContent>
            </Popover>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold">{{ text('对齐方式', 'Alignment') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Popover v-for="item in alignments" :key="item.align">
                    <PopoverTrigger as-child>
                        <Button variant="outline">{{ item.label }}</Button>
                    </PopoverTrigger>
                    <PopoverContent :align="item.align" class="space-y-2">
                        <p class="font-mono text-sm font-black">align="{{ item.align }}"</p>
                        <p class="text-sm font-medium">{{ item.hint }}</p>
                    </PopoverContent>
                </Popover>
            </div>
            <p class="text-xs font-medium text-brutal-muted-foreground">
                {{ text('靠近屏幕边缘时，面板会自动避让。', 'The panel shifts to stay on screen near the edges.') }}
            </p>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold">{{ text('偏移距离', 'Offset') }}</p>
            <Popover>
                <PopoverTrigger as-child>
                    <Button variant="outline">{{ text('间距', 'Gap') }} {{ sideOffset }} px</Button>
                </PopoverTrigger>
                <PopoverContent :side-offset="sideOffset" class="space-y-2">
                    <p class="font-mono text-sm font-black">sideOffset={{ sideOffset }}</p>
                    <p class="text-sm font-medium">
                        {{ text('调整按钮与面板之间的距离。', 'Adjust the gap between the button and the panel.') }}
                    </p>
                </PopoverContent>
            </Popover>
        </div>
    </div>
</template>
