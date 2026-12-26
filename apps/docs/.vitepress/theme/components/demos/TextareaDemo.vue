<script setup lang="ts">
import { ref } from 'vue'
import { Textarea } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const notes = ref('')
const errorValue = ref('')
const successValue = ref('')
const modelValue = ref('')
const sizes = ['sm', 'default', 'lg'] as const
const sizeValues = ref({ sm: '', default: '', lg: '' })
const sizeNames = {
    sm: text('小号', 'Small'),
    default: text('标准', 'Medium'),
    lg: text('大号', 'Large'),
}
</script>

<template>
    <div class="w-full min-w-0 max-w-sm space-y-6 wrap-anywhere">
        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('变体', 'Variants') }}</p>
            <DemoField v-slot="{ id }" :label="text('默认', 'Default')">
                <Textarea :id="id" v-model="notes" :placeholder="text('填写项目说明', 'Enter project notes')" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('错误', 'Error')">
                <Textarea :id="id" v-model="errorValue" variant="error" :placeholder="text('填写项目说明', 'Enter project notes')" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('成功', 'Success')">
                <Textarea :id="id" v-model="successValue" variant="success" :placeholder="text('填写项目说明', 'Enter project notes')" />
            </DemoField>
        </div>

        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('尺寸', 'Sizes') }}</p>
            <DemoField v-for="size in sizes" :key="size" v-slot="{ id }" :label="sizeNames[size]">
                <Textarea :id="id" v-model="sizeValues[size]" :size="size" :placeholder="text('填写项目说明', 'Enter project notes')" />
            </DemoField>
        </div>

        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('状态', 'States') }}</p>
            <DemoField v-slot="{ id }" :label="text('禁用', 'Disabled')">
                <Textarea :id="id" disabled :placeholder="text('暂时无法编辑', 'Editing unavailable')" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('只读', 'Read only')">
                <Textarea :id="id" :model-value="text('可选中并复制', 'Select and copy this text')" readonly />
            </DemoField>
        </div>

        <DemoField v-slot="{ id }" :label="text('v-model 绑定', 'Two-way binding')">
            <Textarea :id="id" v-model="modelValue" :placeholder="text('输入内容', 'Type here')" />
            <p class="text-xs font-medium text-brutal-fg">{{ text('当前值', 'Current value') }} {{ modelValue }}</p>
        </DemoField>
    </div>
</template>
