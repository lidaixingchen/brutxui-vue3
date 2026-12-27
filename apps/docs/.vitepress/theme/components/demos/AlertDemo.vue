<script setup lang="ts">
import { nextTick, ref, useTemplateRef } from 'vue'
import { Alert, AlertTitle, AlertDescription, Button } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const visible = ref(true)
const notice = useTemplateRef<HTMLDivElement>('notice')
const response = ref<'plans' | 'later'>()

async function showNotice(value: boolean) {
    visible.value = value
    await nextTick()
    notice.value?.querySelector('button')?.focus()
}
</script>

<template>
    <div class="flex w-full min-w-0 max-w-lg flex-col gap-4 wrap-anywhere">
        <Alert variant="default">
            <AlertTitle>{{ text('草稿已保存', 'Draft saved') }}</AlertTitle>
            <AlertDescription>{{ text('可在草稿箱中继续编辑。', 'Continue editing in Drafts.') }}</AlertDescription>
        </Alert>
        <Alert variant="primary">
            <AlertTitle>{{ text('更新已就绪', 'Update ready') }}</AlertTitle>
            <AlertDescription>{{ text('刷新页面即可查看新内容。', 'Refresh the page to see the latest changes.') }}</AlertDescription>
        </Alert>
        <Alert variant="danger">
            <AlertTitle>{{ text('上传失败', 'Upload failed') }}</AlertTitle>
            <AlertDescription>{{ text('请检查网络连接后重试。', 'Check your connection and try again.') }}</AlertDescription>
        </Alert>

        <div ref="notice">
            <Alert v-if="visible" variant="info" closable @close="showNotice(false)">
                <AlertTitle>{{ text('提示', 'Tip') }}</AlertTitle>
                <AlertDescription>{{ text('关闭此提示后可以重新显示。', 'Dismiss this tip and show it again at any time.') }}</AlertDescription>
            </Alert>
            <Button v-else variant="outline" size="sm" @click="showNotice(true)">
                {{ text('重新显示', 'Show again') }}
            </Button>
        </div>

        <Alert variant="warning">
            <AlertTitle>{{ text('存储空间不足', 'Low storage') }}</AlertTitle>
            <AlertDescription>{{ text('存储空间已使用 90%。', 'You have used 90% of your space.') }}</AlertDescription>
            <template #actions>
                <div class="flex min-w-0 flex-wrap gap-2">
                    <Button variant="primary" size="sm" @click="response = 'plans'">{{ text('查看方案', 'Plans') }}</Button>
                    <Button variant="outline" size="sm" @click="response = 'later'">{{ text('稍后提醒', 'Later') }}</Button>
                </div>
            </template>
        </Alert>
        <p role="status" class="text-sm font-bold">
            <template v-if="response === 'plans'">{{ text('示例方案可将容量提升到 100 GB。', 'The sample plan includes 100 GB.') }}</template>
            <template v-if="response === 'later'">{{ text('已暂缓本次提醒。', 'Reminder snoozed.') }}</template>
        </p>
    </div>
</template>
