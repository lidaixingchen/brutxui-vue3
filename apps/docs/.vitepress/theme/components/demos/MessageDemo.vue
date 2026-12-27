<script setup lang="ts">
import { Button, useMessage } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const { info, success, warning, error, show } = useMessage()
const EXTENDED_DURATION_MS = 8000
const PERSISTENT_DURATION_MS = 0

function previewExtended() {
    show({
        type: 'warning',
        title: text('提醒', 'Reminder'),
        description: text('这条消息将在 8 秒后关闭。', 'This message closes in 8 seconds.'),
        duration: EXTENDED_DURATION_MS,
    })
}

function previewPersistent() {
    show({
        type: 'error',
        title: text('连接中断', 'Connection lost'),
        description: text('此提示将保留到你手动关闭。', 'This message stays open until you dismiss it.'),
        duration: PERSISTENT_DURATION_MS,
    })
}
</script>

<template>
    <div class="w-full min-w-0 space-y-6 wrap-anywhere">
        <div>
            <h4 class="mb-3 text-sm font-black text-brutal-fg">{{ text('消息类型', 'Message types') }}</h4>
            <div class="flex flex-wrap gap-3">
                <Button variant="secondary" @click="info(text('提示', 'Info'), text('草稿会自动保存。', 'Drafts save automatically.'))">{{ text('提示', 'Info') }}</Button>
                <Button variant="success" @click="success(text('保存成功', 'Saved'), text('已同步最新内容。', 'Your changes are synced.'))">{{ text('成功', 'Success') }}</Button>
                <Button variant="primary" @click="warning(text('请检查', 'Check details'), text('请填写联系人。', 'Add a contact name.'))">{{ text('警告', 'Warning') }}</Button>
                <Button variant="danger" @click="error(text('保存失败', 'Save failed'), text('请稍后重试。', 'Try again later.'))">{{ text('错误', 'Error') }}</Button>
            </div>
        </div>
        <div>
            <h4 class="mb-3 text-sm font-black text-brutal-fg">{{ text('显示时长', 'Duration') }}</h4>
            <div class="flex flex-wrap gap-3">
                <Button variant="outline" @click="previewExtended">{{ text('显示 8 秒', '8 seconds') }}</Button>
                <Button variant="outline" @click="previewPersistent">{{ text('手动关闭', 'Persistent') }}</Button>
            </div>
        </div>
    </div>
</template>
