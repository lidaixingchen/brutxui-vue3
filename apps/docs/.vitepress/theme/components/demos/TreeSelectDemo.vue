<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Label, TreeSelect, type TreeNode, type ComponentProps } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

type TreeSelectValue = ComponentProps<typeof TreeSelect>['modelValue']

const { text } = useI18n()
const id = useId()
const nodes = computed<TreeNode[]>(() => [
    {
        id: 'docs',
        label: text('文档', 'Documentation'),
        children: [
            { id: 'guide', label: text('指南', 'Guide') },
            { id: 'api', label: text('API 参考', 'API reference') },
        ],
    },
    {
        id: 'src',
        label: text('源码', 'Source'),
        children: [
            {
                id: 'components',
                label: text('组件', 'Components'),
                children: [
                    { id: 'button', label: 'Button.vue' },
                    { id: 'input', label: 'Input.vue' },
                ],
            },
            { id: 'utils', label: text('工具函数', 'Utilities') },
        ],
    },
])

const selected = ref<TreeSelectValue>()
const selectedMultiple = ref<TreeSelectValue>([])
</script>

<template>
    <div class="w-full min-w-0 max-w-sm space-y-6">
        <div class="grid min-w-0 gap-2">
            <Label :for="`${id}-single`">{{ text('单选文件', 'Single file') }}</Label>
            <TreeSelect
                :id="`${id}-single`"
                v-model="selected"
                :nodes="nodes"
                :placeholder="text('请选择…', 'Choose…')"
                searchable
                clearable
            />
        </div>

        <div class="grid min-w-0 gap-2">
            <Label :for="`${id}-multiple`">{{ text('多选文件', 'Multiple files') }}</Label>
            <TreeSelect
                :id="`${id}-multiple`"
                v-model="selectedMultiple"
                :nodes="nodes"
                :placeholder="text('请选择…', 'Choose…')"
                multiple
                searchable
                clearable
            />
        </div>

        <div class="grid min-w-0 gap-2">
            <Label :for="`${id}-disabled`" disabled>{{ text('已禁用', 'Disabled') }}</Label>
            <TreeSelect :id="`${id}-disabled`" :nodes="nodes" model-value="guide" disabled />
        </div>
    </div>
</template>
