<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Cascader, Label, type CascaderOption, type CascaderValue, type ComponentProps } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

type PathSelection = NonNullable<ComponentProps<typeof Cascader>['modelValue']>

const { text } = useI18n()
const id = useId()

const singleVal = ref<PathSelection>([])
const multiVal = ref<PathSelection>([])
const strictlyVal = ref<PathSelection>([])
const selectedPaths = computed(() => multiVal.value.filter(
    (path): path is CascaderValue[] => Array.isArray(path),
))

const options = computed<CascaderOption[]>(() => [
    {
        value: 'guide',
        label: text('指南', 'Guide'),
        children: [
            {
                value: 'design',
                label: text('设计原则', 'Design principles'),
                children: [
                    { value: 'consistent', label: text('一致性', 'Consistency') },
                    { value: 'feedback', label: text('反馈', 'Feedback') },
                    { value: 'efficiency', label: text('效率', 'Efficiency') },
                ],
            },
            {
                value: 'navigation',
                label: text('导航', 'Navigation'),
                children: [
                    { value: 'side', label: text('侧栏导航', 'Sidebar') },
                    { value: 'top', label: text('顶部导航', 'Top bar') },
                ],
            },
        ],
    },
    {
        value: 'component',
        label: text('组件', 'Components'),
        children: [
            {
                value: 'basic',
                label: text('基础组件', 'Basics'),
                children: [
                    { value: 'button', label: text('Button 按钮', 'Button') },
                    { value: 'color', label: text('Color 色彩', 'Color') },
                ],
            },
            {
                value: 'form',
                label: text('表单组件', 'Form controls'),
                children: [
                    { value: 'input', label: text('Input 输入框', 'Input') },
                    { value: 'select', label: text('Select 选择器', 'Select') },
                    { value: 'cascader', label: text('Cascader 级联选择', 'Cascader') },
                ],
            },
        ],
    },
])
</script>

<template>
    <div class="w-full min-w-0 max-w-md space-y-6">
        <div class="grid min-w-0 gap-2">
            <Label :for="`${id}-single`">{{ text('单选路径', 'Single selection') }}</Label>
            <Cascader
                :id="`${id}-single`"
                v-model="singleVal"
                :options="options"
                :placeholder="text('请选择…', 'Choose…')"
                clearable
            />
            <output v-if="singleVal.length" class="font-mono text-sm wrap-anywhere">{{ singleVal.join(' / ') }}</output>
        </div>

        <div class="grid min-w-0 gap-2">
            <Label :for="`${id}-multiple`">{{ text('多选路径', 'Multiple selection') }}</Label>
            <Cascader
                :id="`${id}-multiple`"
                v-model="multiVal"
                :options="options"
                :placeholder="text('请选择…', 'Choose…')"
                multiple
                clearable
            />
            <ul
                v-if="selectedPaths.length"
                :aria-label="text('已选路径', 'Selected paths')"
                class="grid min-w-0 gap-2 font-mono text-sm wrap-anywhere"
            >
                <li v-for="path in selectedPaths" :key="path.join('/')" class="border-s-3 border-brutal ps-2">
                    {{ path.join(' / ') }}
                </li>
            </ul>
        </div>

        <div class="grid min-w-0 gap-2">
            <Label :for="`${id}-strict`">{{ text('选择任意一级', 'Any level') }}</Label>
            <Cascader
                :id="`${id}-strict`"
                v-model="strictlyVal"
                :options="options"
                :placeholder="text('请选择…', 'Choose…')"
                check-strictly
                clearable
            />
            <output v-if="strictlyVal.length" class="font-mono text-sm wrap-anywhere">{{ strictlyVal.join(' / ') }}</output>
        </div>
    </div>
</template>
