<script setup lang="ts">
import { computed, nextTick, ref, useId, watch, watchEffect } from 'vue'
import {
    FileText,
    File,
    Image,
    Video,
    Music,
    X,
    Check,
    RefreshCw,
} from '@lucide/vue'
import { cn } from '@/lib/utils'
import { useImageRequest } from '@/lib/image-request'
import {
    uploadActionVariants,
    uploadFileInfoVariants,
    uploadFileItemVariants,
    uploadFileContentVariants,
    uploadFileNameVariants,
    uploadPreviewVariants,
} from './upload-file-item-variants'
import { brutalDestructiveTextClasses, brutalSuccessTextClasses } from '@/lib/semantic-text-variants'
import type { UploadFile } from './upload-types'
import { Progress } from '@/components/progress'
import { Button } from '@/components/button'
import { useLocale } from '@/composables/useLocale'

const { t } = useLocale()
const fileNameId = useId()
const fileNameRef = ref<HTMLElement>()
const errorId = `${fileNameId}-error`
const retryActionId = `${fileNameId}-retry`
const removeActionId = `${fileNameId}-remove`

interface UploadFileItemProps {
    /** 文件信息 */
    file: UploadFile
    /** 列表类型 */
    listType?: 'text' | 'picture' | 'picture-card'
    class?: string
}

const props = withDefaults(defineProps<UploadFileItemProps>(), {
    listType: 'text',
    class: undefined,
})

const emit = defineEmits<{
    remove: []
    retry: []
}>()

// 重试控件随状态切换移除时，让键盘用户从当前文件继续导航。
watch(() => props.file.status, async (_, previous) => {
    const name = fileNameRef.value
    if (previous !== 'error' || !name) return
    const owner = name.ownerDocument
    if (owner.activeElement?.id !== retryActionId) return
    await nextTick()
    if (owner.activeElement === owner.body && name === fileNameRef.value) name.focus()
})

// 根据文件类型获取图标
const fileIcon = computed(() => {
    const type = props.file.type ?? ''
    if (type.startsWith('image/')) return Image
    if (type.startsWith('video/')) return Video
    if (type.startsWith('audio/')) return Music
    if (type.includes('pdf') || type.includes('document') || type.includes('text')) return FileText
    return File
})

// 格式化文件大小
function formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
    const i = Math.min(
        Math.floor(Math.log(bytes) / Math.log(k)),
        sizes.length - 1,
    )
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

// 是否显示进度条
const showProgress = computed(() => {
    return props.file.status === 'uploading'
})

// 是否显示图片预览
const showImagePreview = computed(() => {
    return props.listType === 'picture' || props.listType === 'picture-card'
})

const previewSource = computed(() => props.file.url?.trim())
const objectUrl = ref<string | undefined>()

watchEffect((onCleanup) => {
    const isImage = (props.file.type ?? '').startsWith('image/')
    if (!showImagePreview.value || previewSource.value || !props.file.raw || !isImage) {
        return
    }
    const url = URL.createObjectURL(props.file.raw)
    objectUrl.value = url
    onCleanup(() => {
        URL.revokeObjectURL(url)
        if (objectUrl.value === url) {
            objectUrl.value = undefined
        }
    })
})

const imageRef = ref<HTMLImageElement | null>(null)
const { imageAttrs } = useImageRequest(imageRef, () =>
    showImagePreview.value ? previewSource.value || objectUrl.value : undefined,
)

const gallery = computed(() => props.listType === 'picture-card')
const containerClasses = computed(() => cn(uploadFileItemVariants({
    gallery: gallery.value,
    failed: props.file.status === 'error',
}), props.class))
const contentClasses = computed(() => uploadFileContentVariants({ gallery: gallery.value }))
const previewClasses = computed(() => cn(uploadPreviewVariants({ listType: props.listType })))
const previewIconClasses = computed(() => cn(
    'text-brutal-muted-foreground',
    gallery.value ? 'size-8' : props.listType === 'picture' ? 'size-6' : 'size-5',
))
const infoClasses = computed(() => cn(uploadFileInfoVariants({ gallery: gallery.value })))
const fileNameClasses = computed(() => cn(uploadFileNameVariants({ gallery: gallery.value })))
const actionClasses = computed(() => cn(uploadActionVariants({ gallery: gallery.value })))

const errorMessageClasses = computed(() => cn('mt-1 text-sm font-bold wrap-anywhere [unicode-bidi:plaintext]', brutalDestructiveTextClasses))
const errorText = computed(() => props.file.error?.message || t('upload.requestError', { name: props.file.name }))
const statusText = computed(() => {
    switch (props.file.status) {
        case 'success': return t('upload.uploaded')
        case 'ready': return t('upload.ready')
        case 'canceled': return t('upload.canceled')
        default: return ''
    }
})

const successStampClasses = computed(() => cn(
    'hidden @lg/upload-item:inline-block -rotate-6 select-none border-2 border-double border-current px-1.5 py-0.5 font-mono text-xs font-black uppercase tracking-widest',
    brutalSuccessTextClasses,
))
</script>


<template>
    <div :class="containerClasses" v-bind="{ 'data-upload-file-id': file.id }">
        <div :class="contentClasses">
            <div :class="previewClasses" aria-hidden="true">
                <img
                    v-if="imageAttrs"
                    ref="imageRef"
                    v-bind="imageAttrs"
                    alt=""
                    class="size-full object-cover"
                >
                <component :is="fileIcon" v-else :class="previewIconClasses" />
            </div>

            <div :class="infoClasses">
                <p :id="fileNameId" ref="fileNameRef" tabindex="-1" :class="fileNameClasses">{{ file.name }}</p>
                <p class="font-mono text-sm text-brutal-muted-foreground [unicode-bidi:plaintext]">{{ formatFileSize(file.size) }}</p>

                <div v-if="showProgress" class="mt-2">
                    <Progress :model-value="file.progress" size="sm" :aria-labelledby="fileNameId" />
                    <p class="mt-1 font-mono text-xs text-brutal-muted-foreground"><bdi dir="ltr">{{ file.progress }}%</bdi></p>
                </div>
                <p
                    v-if="file.status === 'error'"
                    :id="errorId"
                    role="alert"
                    :class="errorMessageClasses"
                >
                    {{ errorText }}
                </p>
                <p
                    role="status"
                    class="text-sm font-bold text-brutal-muted-foreground"
                    :class="{ 'sr-only': !statusText || file.status === 'success' }"
                >
                    <span v-if="statusText" class="sr-only">{{ file.name }} · </span>{{ statusText }}
                </p>
            </div>

            <div :class="actionClasses">
                <span
                    v-if="file.status === 'success'"
                    :class="successStampClasses"
                    aria-hidden="true"
                >[ UPLOADED ]</span>
                <Check
                    v-if="file.status === 'success'"
                    class="size-5 rounded-full bg-brutal-success p-0.5 text-brutal-success-foreground"
                    aria-hidden="true"
                />

                <Button
                    v-if="file.status === 'error'"
                    :id="retryActionId"
                    size="sm"
                    variant="outline"
                    class="size-9 gap-1 p-0 @sm/upload-item:w-auto @sm/upload-item:px-2"
                    type="button"
                    :aria-label="t('upload.retryUpload')"
                    :aria-labelledby="`${retryActionId} ${fileNameId}`"
                    :aria-describedby="errorId"
                    @click.stop="emit('retry')"
                >
                    <RefreshCw class="size-4" aria-hidden="true" />
                    <span class="hidden @sm/upload-item:inline">{{ t('upload.retry') }}</span>
                </Button>
                <Button
                    :id="removeActionId"
                    type="button"
                    size="icon"
                    variant="ghost"
                    class="size-9 p-0"
                    :aria-label="t('upload.deleteFile')"
                    :aria-labelledby="`${removeActionId} ${fileNameId}`"
                    v-bind="{ 'data-upload-file-remove': file.id }"
                    @click.stop="emit('remove')"
                >
                    <X class="size-4" aria-hidden="true" />
                </Button>
            </div>
        </div>
    </div>
</template>
