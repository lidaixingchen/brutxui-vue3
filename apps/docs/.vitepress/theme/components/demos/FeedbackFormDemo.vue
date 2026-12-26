<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { FeedbackForm, Button } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const DEMO_SUBMISSION_DURATION_MS = 1200
const submitted = ref(false)
const loading = ref(false)
const success = ref(false)
const previewSuccess = ref(false)
const previewButton = ref<InstanceType<typeof Button>>()
let timer: ReturnType<typeof setTimeout> | undefined

function handleSubmit() {
    loading.value = true
    timer = setTimeout(() => {
        success.value = true
        loading.value = false
    }, DEMO_SUBMISSION_DURATION_MS)
}

function closePreview() {
    previewSuccess.value = false
    previewButton.value?.$el.focus()
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
    <div class="w-full min-w-0 space-y-8 wrap-anywhere">
        <div class="space-y-3" @input="submitted = false">
            <FeedbackForm
                :description="text('请用虚构信息体验。所有示例仅在本地模拟提交。', 'Use sample details. All submissions are simulated locally.')"
                @submit="submitted = true"
            />
            <p role="status" class="text-center text-sm font-bold">{{ submitted ? text('反馈已通过本地验证。', 'Your feedback passed local validation.') : '' }}</p>
        </div>

        <div class="space-y-3">
            <h3 class="text-sm font-bold tracking-wide">{{ text('提交与成功状态', 'Submitting and confirming') }}</h3>
            <FeedbackForm
                :loading="loading"
                :success="success"
                :description="text('提交后会显示加载进度，再切换到成功提示。', 'Submit to see the loading state and confirmation.')"
                :success-title="text('模拟提交完成', 'Demo submission complete')"
                :success-description="text('可以继续填写一份新的反馈。', 'You can now start a new message.')"
                :success-confirm-text="text('继续填写', 'Write another')"
                @submit="handleSubmit"
                @success-confirm="success = false"
            />
        </div>

        <div class="space-y-3">
            <Button
                ref="previewButton"
                variant="outline"
                size="sm"
                class="h-auto max-w-full whitespace-normal"
                :aria-expanded="previewSuccess"
                @click="previewSuccess = !previewSuccess"
            >
                {{ previewSuccess ? text('收起成功提示', 'Hide confirmation') : text('预览成功提示', 'Preview confirmation') }}
            </Button>
            <FeedbackForm
                v-if="previewSuccess"
                success
                :success-title="text('操作成功', 'Success')"
                :success-description="text('这是模拟提交后的确认页面。', 'This is the confirmation after a simulated submission.')"
                :success-confirm-text="text('确认', 'Done')"
                @success-confirm="closePreview"
            />
        </div>
    </div>
</template>
