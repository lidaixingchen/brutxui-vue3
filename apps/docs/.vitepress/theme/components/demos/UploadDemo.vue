<script setup lang="ts">
import { reactive } from 'vue'
import { withBase } from 'vitepress'
import {
    Upload,
    UploadTrigger,
    UploadFileList,
    type UploadFile,
    type UploadRequestOptions,
} from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const MAX_SIZE_MB = 5
const BYTES_PER_MB = 1024 * 1024
const PICTURE_CARD_LIMIT = 3
const PROGRESS_INCREMENT = 25
const INTERVAL_MS = 250
const COMPLETE = 100
const previewImage = withBase('/demo-preview.svg')

interface UploadExample {
    listType: 'text' | 'picture' | 'picture-card'
    title: string
    hint: string
    accept: string
    limit?: number
    files: UploadFile[]
    error: string
}

const examples = reactive<UploadExample[]>([
    {
        listType: 'text',
        title: text('文件列表', 'File list'),
        hint: text('支持 PDF 或图片', 'PDF or image files'),
        accept: 'application/pdf,image/*',
        files: [
            { id: 'file-1', name: 'document.pdf', size: 1542000, type: 'application/pdf', status: 'success', progress: COMPLETE },
            { id: 'file-2', name: 'avatar.png', size: 320000, type: 'image/png', status: 'success', progress: COMPLETE, url: previewImage },
        ],
        error: '',
    },
    {
        listType: 'picture',
        title: text('缩略图', 'Thumbnails'),
        hint: text('仅限图片', 'Images only'),
        accept: 'image/*',
        files: [
            { id: 'file-3', name: 'sunset.jpg', size: 2450000, type: 'image/jpeg', status: 'success', progress: COMPLETE, url: previewImage },
        ],
        error: '',
    },
    {
        listType: 'picture-card',
        title: text('照片墙', 'Gallery'),
        hint: text(`最多 ${PICTURE_CARD_LIMIT} 张图片`, `Up to ${PICTURE_CARD_LIMIT} images`),
        accept: 'image/*',
        limit: PICTURE_CARD_LIMIT,
        files: [
            { id: 'file-4', name: 'landscape.jpg', size: 3120000, type: 'image/jpeg', status: 'success', progress: COMPLETE, url: previewImage },
        ],
        error: '',
    },
])

function mockHttpRequest({ signal, onProgress, onSuccess }: UploadRequestOptions) {
    return new Promise<void>((resolve) => {
        let progress = 0
        const timer = setInterval(() => {
            progress += PROGRESS_INCREMENT
            if (progress >= COMPLETE) {
                finish()
                onSuccess({})
            } else {
                onProgress(progress)
            }
        }, INTERVAL_MS)

        function finish() {
            clearInterval(timer)
            signal.removeEventListener('abort', finish)
            resolve()
        }
        signal.addEventListener('abort', finish, { once: true })
    })
}
</script>

<template>
    <div class="w-full min-w-0 max-w-xl space-y-6 wrap-anywhere">
        <p class="text-sm text-brutal-muted-foreground">
            {{ text(`每个文件最大 ${MAX_SIZE_MB} MB。上传进度仅在本地模拟，删除文件可取消上传。`, `Up to ${MAX_SIZE_MB} MB per file. Uploads are simulated locally. Remove a file to cancel.`) }}
        </p>
        <section v-for="example in examples" :key="example.listType" class="space-y-2" :aria-label="example.title">
            <h3 class="text-sm font-bold tracking-wide">{{ example.title }}</h3>
            <Upload
                v-model:file-list="example.files"
                :http-request="mockHttpRequest"
                :list-type="example.listType"
                :limit="example.limit"
                :accept="example.accept"
                :max-size="MAX_SIZE_MB * BYTES_PER_MB"
                :on-error="error => example.error = error.message"
                @file-remove="example.error = ''"
            >
                <template #trigger="{ selectFiles, drag, accept, multiple }">
                    <UploadTrigger
                        :drag="drag"
                        :accept="accept"
                        :multiple="multiple"
                        @select="files => { example.error = ''; selectFiles(files) }"
                    >
                        <template #hint>{{ example.hint }}</template>
                    </UploadTrigger>
                    <p v-if="example.error" role="alert" class="border-s-3 border-brutal-destructive ps-2 text-sm font-bold text-brutal-fg">
                        {{ example.error }}
                    </p>
                </template>
                <template #file-list="{ files, listType, remove, retry }">
                    <UploadFileList :files="files" :list-type="listType" @remove="remove" @retry="retry" />
                </template>
            </Upload>
        </section>
    </div>
</template>
