<script setup lang="ts">
import { ref } from 'vue'
import { Button, Result } from 'brutx-ui-vue'

const sent = ref(false)
</script>

<template>
    <Result
        :status="sent ? 'success' : 'error'"
        title-as="h3"
        :title="sent ? '发送成功' : '发送失败'"
        :sub-title="sent ? '示例发送成功，可重置后再试。' : '模拟网络超时，请重试。'"
    >
        <template #extra>
            <Button :variant="sent ? 'outline' : 'accent'" size="sm" @click="sent = !sent">
                {{ sent ? '重置示例' : '重试' }}
            </Button>
        </template>
    </Result>
</template>
