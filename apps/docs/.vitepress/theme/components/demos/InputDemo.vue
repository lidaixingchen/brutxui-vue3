<script setup lang="ts">
import { ref } from 'vue'
import { Input } from 'brutx-ui-vue'
import { Mail, Search } from '@lucide/vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const project = ref('')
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
const email = ref('')
const search = ref('')
const site = ref('brutx-ui')
const clearableValue = ref(text('清除这段内容', 'Clear this text'))
const password = ref('')
const limitedValue = ref('')
const insetValue = ref('')
const characterLimit = 24
</script>

<template>
    <div class="w-full min-w-0 max-w-sm space-y-6 wrap-anywhere">
        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('变体', 'Variants') }}</p>
            <DemoField v-slot="{ id }" :label="text('默认', 'Default')">
                <Input :id="id" v-model="project" :placeholder="text('项目名称', 'Project name')" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('错误', 'Error')">
                <Input :id="id" v-model="errorValue" variant="error" :placeholder="text('项目名称', 'Project name')" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('成功', 'Success')">
                <Input :id="id" v-model="successValue" variant="success" :placeholder="text('项目名称', 'Project name')" />
            </DemoField>
        </div>

        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('尺寸', 'Sizes') }}</p>
            <DemoField v-for="size in sizes" :key="size" v-slot="{ id }" :label="sizeNames[size]">
                <Input :id="id" v-model="sizeValues[size]" :size="size" :placeholder="text('项目名称', 'Project name')" />
            </DemoField>
        </div>

        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('状态', 'States') }}</p>
            <DemoField v-slot="{ id }" :label="text('禁用', 'Disabled')">
                <Input :id="id" disabled :placeholder="text('暂时无法编辑', 'Editing unavailable')" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('只读', 'Read only')">
                <Input :id="id" :model-value="text('可选中并复制', 'Select and copy this text')" readonly />
            </DemoField>
        </div>

        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('图标与装饰', 'Icons and add-ons') }}</p>
            <DemoField v-slot="{ id }" :label="text('电子邮箱', 'Email')">
                <Input :id="id" v-model="email" :prefix-icon="Mail" type="email" placeholder="you@example.com" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('搜索项目', 'Search projects')">
                <Input :id="id" v-model="search" :suffix-icon="Search" :placeholder="text('关键词', 'Keyword')" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('站点名称', 'Site name')">
                <Input :id="id" v-model="site" dir="ltr">
                    <template #prepend>https://</template>
                    <template #append>.com</template>
                </Input>
            </DemoField>
        </div>

        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('辅助能力', 'Input actions') }}</p>
            <DemoField v-slot="{ id }" :label="text('可清空的输入', 'Clearable input')">
                <Input :id="id" v-model="clearableValue" clearable />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('密码', 'Password')">
                <Input :id="id" v-model="password" type="password" show-password autocomplete="new-password" />
            </DemoField>
            <DemoField v-slot="{ id }" :label="text('字数限制', 'Character limit')">
                <Input :id="id" v-model="limitedValue" :maxlength="characterLimit" show-word-limit />
            </DemoField>
        </div>

        <DemoField v-slot="{ id }" :label="text('v-model 绑定', 'Two-way binding')">
            <Input :id="id" v-model="modelValue" :placeholder="text('输入内容', 'Type here')" />
            <p class="text-xs font-medium text-brutal-fg">{{ text('当前值', 'Current value') }} {{ modelValue }}</p>
        </DemoField>

        <DemoField v-slot="{ id }" :label="text('冲压凹槽', 'Inset')">
            <Input :id="id" v-model="insetValue" variant="inset" :placeholder="text('输入内容', 'Type here')" />
        </DemoField>
    </div>
</template>
