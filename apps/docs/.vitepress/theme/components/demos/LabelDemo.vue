<script setup lang="ts">
import { ref, useId } from 'vue'
import { Input, Label } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const id = useId()
const username = ref('')
const email = ref('')
const emailError = ref(false)

function checkEmail(event: Event) {
    if (event.currentTarget instanceof HTMLInputElement) {
        emailError.value = event.currentTarget.validity.typeMismatch
    }
}
</script>

<template>
    <div class="flex min-w-0 flex-col gap-6 wrap-anywhere">
        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('标签状态', 'Label states') }}</p>
            <div class="flex flex-wrap items-center gap-4">
                <Label>{{ text('默认', 'Default') }}</Label>
                <Label variant="error">{{ text('错误', 'Error') }}</Label>
                <Label variant="success">{{ text('成功', 'Success') }}</Label>
                <Label variant="muted">{{ text('弱化', 'Muted') }}</Label>
            </div>
        </div>
        <div class="flex flex-col gap-3">
            <p class="text-sm font-bold tracking-wide">{{ text('尺寸', 'Sizes') }}</p>
            <div class="flex flex-wrap items-center gap-4">
                <Label size="sm">{{ text('小号', 'Small') }}</Label>
                <Label>{{ text('默认', 'Default') }}</Label>
                <Label size="lg">{{ text('大号', 'Large') }}</Label>
            </div>
        </div>
        <div class="flex flex-col gap-4">
            <p class="text-sm font-bold tracking-wide">{{ text('点击必填标签可聚焦输入框', 'Click a required label to focus its field') }}</p>
            <div class="flex flex-col gap-2">
                <Label :for="`${id}-username`" required>{{ text('用户名', 'Username') }}</Label>
                <Input
                    :id="`${id}-username`"
                    v-model="username"
                    required
                    :placeholder="text('输入用户名', 'Username')"
                />
            </div>
            <div class="flex flex-col gap-2">
                <Label :for="`${id}-email`" required :variant="emailError ? 'error' : 'default'">
                    {{ text('邮箱', 'Email') }}
                </Label>
                <Input
                    :id="`${id}-email`"
                    v-model="email"
                    type="email"
                    required
                    placeholder="a@b.co"
                    :variant="emailError ? 'error' : 'default'"
                    :error-message="text('请输入有效的邮箱地址', 'Enter a valid email address')"
                    @blur="checkEmail"
                    @input="emailError && checkEmail($event)"
                />
            </div>
        </div>
    </div>
</template>
