<script setup lang="ts">
import { ref, useId } from 'vue'
import { Button, Result } from 'brutx-ui-vue'
import ResultRetry from '../../../examples/ResultRetry.vue'
import ResultRetryEn from '../../../examples/ResultRetryEn.vue'
import { useI18n } from '@/theme/lib/i18n'

const { isEn, text } = useI18n()
const draftId = useId()
const expanded = ref(false)
const removed = ref(false)

function toggleTrash() {
    expanded.value = false
    removed.value = !removed.value
}
</script>

<template>
    <div class="@container w-full min-w-0 space-y-6">
        <Result
            :status="removed ? 'empty' : 'success'"
            :title="removed ? text('暂无草稿', 'No drafts') : text('保存成功', 'Saved')"
            title-as="h3"
        >
            <template #subTitle>
                {{ removed
                    ? text('示例草稿已移到废纸篓，可以还原。', 'Restore the sample draft from the bin.')
                    : text('示例草稿已保存，可以预览内容。', 'Your sample draft is ready to preview.') }}
                <span v-show="expanded" :id="draftId" class="mt-3 block border-t-2 border-brutal pt-3 text-brutal-fg">
                    {{ text('春季特刊将在周三发布。', 'The spring issue comes out on Wednesday.') }}
                </span>
            </template>
            <template #extra>
                <Button
                    v-show="!removed"
                    variant="accent"
                    size="sm"
                    :aria-expanded="expanded"
                    :aria-controls="draftId"
                    @click="expanded = !expanded"
                >
                    {{ expanded ? text('收起草稿', 'Hide draft') : text('查看草稿', 'View draft') }}
                </Button>
                <Button :variant="removed ? 'primary' : 'outline'" size="sm" @click="toggleTrash">
                    {{ removed ? text('还原草稿', 'Restore') : text('移除草稿', 'Remove') }}
                </Button>
            </template>
        </Result>

        <component :is="isEn ? ResultRetryEn : ResultRetry" />

        <div class="grid min-w-0 gap-5 @xl:grid-cols-2">
            <Result
                status="warning"
                title-as="h3"
                :title="text('空间不足', 'Low space')"
                :sub-title="text('上传前请清理旧文件。', 'Remove old files before uploading more.')"
            />
            <Result
                status="info"
                title-as="h3"
                :title="text('同步暂停', 'Sync paused')"
                :sub-title="text('同步暂停期间仍可编辑草稿。', 'You can keep editing drafts while sync is paused.')"
            />
        </div>
    </div>
</template>
