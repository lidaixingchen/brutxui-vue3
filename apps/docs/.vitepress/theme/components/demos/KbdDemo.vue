<script setup lang="ts">
import { computed, ref } from 'vue'
import { Kbd, Switch } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const mac = ref(false)
const shortcuts = computed(() => [
    { key: 'S', action: text('保存文件', 'Save file'), variant: 'primary' },
    { key: 'F', action: text('查找文本', 'Find text'), variant: 'secondary' },
    { key: 'Z', action: text('撤销编辑', 'Undo edit'), variant: 'accent' },
] as const)
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-lg space-y-5">
        <div class="rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal-sm">
            <div class="flex flex-wrap items-center justify-between gap-3 border-b-3 border-brutal px-3 py-3">
                <p class="bg-brutal-accent px-2 py-1 font-black text-brutal-accent-foreground">{{ text('编辑快捷键', 'Editing shortcuts') }}</p>
                <DemoField v-slot="{ id }" inline :label="text('Mac 键位', 'Mac keys')">
                    <Switch :id="id" v-model="mac" size="sm" />
                </DemoField>
            </div>
            <dl class="divide-y-2 divide-brutal">
                <div v-for="shortcut in shortcuts" :key="shortcut.key" class="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <dt class="font-bold">{{ shortcut.action }}</dt>
                    <dd class="flex min-w-0 flex-wrap items-center gap-2 font-bold">
                        <Kbd v-if="mac" variant="backlit">
                            <span aria-hidden="true">⌘</span>
                            <span class="sr-only">Command</span>
                        </Kbd>
                        <Kbd v-else>Ctrl</Kbd>
                        <span>+</span>
                        <Kbd :variant="shortcut.variant">{{ shortcut.key }}</Kbd>
                    </dd>
                </div>
            </dl>
        </div>
        <div class="flex flex-wrap items-end gap-3">
            <Kbd size="sm">Esc</Kbd>
            <Kbd>Enter</Kbd>
            <Kbd size="lg" variant="backlit">Space</Kbd>
        </div>
    </div>
</template>
