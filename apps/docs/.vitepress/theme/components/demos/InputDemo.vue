<script setup lang="ts">
import { ref, useId } from 'vue'
import { Input, Label } from 'brutx-ui-vue'
import { Mail, Search } from '@lucide/vue'

const value = ref('')
const errorValue = ref('')
const successValue = ref('')
const modelValue = ref('')
const insetValue = ref('')
const readonlyValue = ref('只读内容，可选中复制')
const clearableValue = ref('聚焦后可以清除这段内容')
const password = ref('')
const limitedValue = ref('')
const email = ref('')
const site = ref('brutx-ui')

const readonlyId = useId()
const clearableId = useId()
</script>

<template>
    <div class="space-y-6 w-full max-w-sm">
        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">变体</p>
            <div class="flex flex-col gap-3">
                <Input v-model="value" placeholder="默认输入" />
                <Input v-model="errorValue" variant="error" placeholder="错误输入" />
                <Input v-model="successValue" variant="success" placeholder="成功输入" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">尺寸</p>
            <div class="flex flex-col gap-3">
                <Input size="sm" placeholder="小型输入" />
                <Input size="default" placeholder="默认输入" />
                <Input size="lg" placeholder="大型输入" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">状态</p>
            <div class="flex flex-col gap-3">
                <Input disabled placeholder="禁用输入" />
                <div class="space-y-2">
                    <Label :for="readonlyId">只读输入</Label>
                    <Input :id="readonlyId" v-model="readonlyValue" readonly />
                </div>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">图标与装饰</p>
            <div class="flex flex-col gap-3">
                <Input v-model="email" :prefix-icon="Mail" type="email" placeholder="you@example.com" />
                <Input :suffix-icon="Search" placeholder="搜索项目" />
                <Input v-model="site" dir="ltr" placeholder="站点名称">
                    <template #prepend>https://</template>
                    <template #append>.com</template>
                </Input>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">辅助能力</p>
            <div class="flex flex-col gap-3">
                <div class="space-y-2">
                    <Label :for="clearableId">可清空的输入</Label>
                    <Input :id="clearableId" v-model="clearableValue" clearable />
                </div>
                <Input v-model="password" type="password" show-password placeholder="请输入密码" />
                <Input v-model="limitedValue" :maxlength="24" show-word-limit placeholder="最多 24 个字符" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">v-model 绑定</p>
            <div class="flex flex-col gap-2">
                <Input v-model="modelValue" placeholder="请输入内容..." />
                <p class="text-xs font-medium text-brutal-fg">值：{{ modelValue }}</p>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">冲压凹槽形态（inset）</p>
            <div class="flex flex-col gap-2 max-w-sm">
                <Input v-model="insetValue" variant="inset" placeholder="沉入外壳的凹槽输入框" />
            </div>
        </div>
    </div>
</template>
