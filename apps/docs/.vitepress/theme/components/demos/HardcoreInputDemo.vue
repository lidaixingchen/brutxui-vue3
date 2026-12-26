<script setup lang="ts">
import { ref } from 'vue'
import { HardcoreInput } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const onBlur = ref('')
const live = ref('')
const silent = ref('')
const steady = ref('')

const minLength = (value: string) => value.length >= 5 || text('至少需要 5 个字符', 'Use at least 5 characters.')
const hasNumber = (value: string) => /\d/.test(value) || text('必须包含数字', 'Include a number.')
</script>

<template>
    <div class="flex w-full min-w-0 max-w-md flex-col gap-6 wrap-anywhere">
        <DemoField v-slot="{ id }" :label="text('失焦校验', 'Validate on blur')">
            <HardcoreInput
                :id="id"
                v-model="onBlur"
                :placeholder="text('至少 5 个字符', 'At least 5 characters')"
                :rules="[minLength]"
                validate-on="blur"
            />
        </DemoField>
        <DemoField v-slot="{ id }" :label="text('实时校验多条规则', 'Check multiple rules as you type')">
            <HardcoreInput
                :id="id"
                v-model="live"
                :placeholder="text('至少 5 个字符，含数字', '5+ characters with a digit')"
                :rules="[minLength, hasNumber]"
                validate-on="input"
            />
        </DemoField>
        <DemoField v-slot="{ id }" :label="text('静音输入', 'Silent input')">
            <HardcoreInput
                :id="id"
                v-model="silent"
                :placeholder="text('至少 5 个字符', 'At least 5 characters')"
                :sound="false"
                :rules="[minLength]"
            />
        </DemoField>
        <DemoField v-slot="{ id }" :label="text('关闭错误抖动', 'Shake on error turned off')">
            <HardcoreInput
                :id="id"
                v-model="steady"
                :placeholder="text('至少 5 个字符', 'At least 5 characters')"
                :rules="[minLength]"
                :shake-on-error="false"
                validate-on="blur"
            />
        </DemoField>
        <DemoField v-slot="{ id }" :label="text('只读状态', 'Read only')">
            <HardcoreInput :id="id" :model-value="text('只读内容', 'Read-only text')" readonly />
        </DemoField>
    </div>
</template>
