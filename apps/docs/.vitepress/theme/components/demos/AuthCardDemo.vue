<script setup lang="ts">
import { ref } from 'vue'
import { AuthCard } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const result = ref('')
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-md space-y-3 wrap-anywhere" @input="result = ''">
        <AuthCard
            :description="text('请用虚构信息体验。演示仅在本地验证。', 'Use sample details. This demo checks them locally.')"
            @login-submit="result = text('登录表单验证通过。', 'The sign-in form is valid.')"
            @forgot-password="result = text('已选择重设密码。', 'Password reset selected.')"
            @google-click="result = text('已选择使用 Google 登录。', 'Google sign-in selected.')"
            @github-click="result = text('已选择使用 GitHub 登录。', 'GitHub sign-in selected.')"
            @register-click="result = text('已选择创建账户。', 'Create account selected.')"
        />
        <p role="status" class="text-center text-sm font-bold">
            {{ result || text('预览不会发送数据或登录账户。', 'No data is sent and no account is accessed.') }}
        </p>
    </div>
</template>
