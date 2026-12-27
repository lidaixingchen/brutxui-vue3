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
    AlertCircle,
    RefreshCw,
} from '@lucide/vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { brutalDestructiveTextClasses, brutalSuccessTextClasses } from '@/lib/semantic-text-variants'
import type { UploadFile } from './upload-types'
import { Progress } from '@/components/progress'
import { Button } from '@/components/button'
import { useLocale } from '@/composables/useLocale'

const { t } = useLocale()
const fileNameId = useId()
const fileNameRef = ref<HTMLElement>()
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

const objectUrl = ref<string | undefined>()

watchEffect((onCleanup) => {
    const isImage = (props.file.type ?? '').startsWith('image/')
    if (!showImagePreview.value || props.file.url || !props.file.raw || !isImage) {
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

const previewUrl = computed(() => props.file.url ?? objectUrl.value)

const pictureCardClasses = computed(() =>
    cn(
        'relative w-24 h-24 border-3 border-brutal rounded-brutal overflow-hidden',
        'flex items-center justify-center',
        props.file.status === 'error' && 'border-brutal-destructive',
        props.class,
    )
)

const listItemClasses = computed(() =>
    cn(
        '@container/upload-item [contain-intrinsic-inline-size:var(--container-sm)]',
        'flex min-w-0 flex-wrap items-center gap-2 border-3 border-brutal p-3 rounded-brutal',
        'transition-colors duration-200',
        props.file.status === 'error' && 'border-brutal-destructive',
        props.class,
    )
)

const errorMessageClasses = computed(() =>
    cn('mt-1 text-sm wrap-anywhere', brutalDestructiveTextClasses)
)

const fileNameClasses = computed(() =>
    cn(FOCUS_RING_CLASSES, 'text-brutal-fg', props.listType === 'picture-card'
        ? 'truncate text-xs focus-visible:ring-inset'
        : 'font-mono font-bold wrap-anywhere')
)

const successStampClasses = computed(() =>
    cn(
        'hidden @lg/upload-item:inline-block -rotate-6 select-none border-2 border-double border-current px-1.5 py-0.5 font-mono text-xs font-black uppercase tracking-widest',
        brutalSuccessTextClasses,
    )
)
</script>

<template>
    <!-- 图片卡片类型 -->
    <div
        v-if="listType === 'picture-card'"
        :class="pictureCardClasses"
        :data-upload-file-id="file.id"
    >
        <!-- 图片预览 -->
        <img
            v-if="showImagePreview && previewUrl"
            :src="previewUrl"
            :alt="file.name"
            class="w-full h-full object-cover"
        >
        <!-- 文件图标 -->
        <component
            :is="fileIcon"
            v-else
            class="h-8 w-8 text-brutal-placeholder"
        />

        <!-- 上传中遮罩 -->
        <div
            v-if="file.status === 'uploading'"
            class="absolute inset-0 bg-brutal-bg/80 flex flex-col items-center justify-center"
        >
            <Progress :model-value="file.progress" size="sm" class="w-16 max-w-full" :aria-labelledby="fileNameId" />
            <span class="text-xs mt-1 text-brutal-muted-foreground">{{ file.progress }}%</span>
        </div>

        <!-- 成功状态 -->
        <div
            v-if="file.status === 'success'"
            class="absolute end-1 top-1 bg-brutal-success rounded-full p-0.5"
        >
            <Check class="h-3 w-3 text-brutal-success-foreground" />
        </div>

        <!-- 错误状态 -->
        <AlertCircle
            v-if="file.status === 'error'"
            class="absolute end-1 top-1 h-6 w-6 rounded-full bg-brutal-destructive p-0.5 text-brutal-destructive-foreground"
        />

        <!-- 文件名提示 -->
        <div class="absolute inset-x-0 bottom-0 z-10 bg-brutal-bg/80 px-1 py-0.5">
            <p :id="fileNameId" ref="fileNameRef" tabindex="-1" :title="file.name" :class="fileNameClasses">{{ file.name }}</p>
        </div>
        <span v-if="file.status === 'error' && file.error" role="alert" class="sr-only">{{ file.error.message }}</span>

        <!-- 操作按钮 -->
        <div class="picture-card-actions absolute inset-0 bg-brutal-bg/60 hover:bg-brutal-bg/70 focus-within:bg-brutal-bg/70 flex items-center justify-center gap-1 opacity-100 focus-within:opacity-100 transition-opacity">
            <Button
                v-if="file.status === 'error'"
                :id="retryActionId"
                size="sm"
                variant="ghost"
                class="h-9 w-9 p-0"
                type="button"
                :aria-label="t('upload.retryUpload')"
                :aria-labelledby="`${retryActionId} ${fileNameId}`"
                @click.stop="emit('retry')"
            >
                <RefreshCw class="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button
                :id="removeActionId"
                type="button"
                size="sm"
                variant="ghost"
                class="h-9 w-9 p-0"
                :aria-label="t('upload.deleteFile')"
                :aria-labelledby="`${removeActionId} ${fileNameId}`"
                :data-upload-file-remove="file.id"
                @click.stop="emit('remove')"
            >
                <X class="h-4 w-4" aria-hidden="true" />
            </Button>
        </div>
    </div>

    <!-- 列表类型（text 和 picture） -->
    <div
        v-else
        :class="listItemClasses"
        :data-upload-file-id="file.id"
    >
        <!-- 图片预览或文件图标 -->
        <div
            v-if="listType === 'picture'"
            class="w-12 h-12 rounded-brutal overflow-hidden flex-shrink-0"
        >
            <img
                v-if="showImagePreview && previewUrl"
                :src="previewUrl"
                :alt="file.name"
                class="w-full h-full object-cover"
            >
            <div
                v-else
                class="w-full h-full flex items-center justify-center bg-brutal-muted"
            >
                <component :is="fileIcon" class="h-6 w-6 text-brutal-placeholder" />
            </div>
        </div>
        <div
            v-else
            class="flex-shrink-0"
        >
            <component :is="fileIcon" class="h-5 w-5 text-brutal-placeholder" />
        </div>

        <!-- 文件信息 -->
        <div class="order-last w-full min-w-0 @sm/upload-item:order-none @sm/upload-item:flex-1">
            <p :id="fileNameId" ref="fileNameRef" tabindex="-1" :class="fileNameClasses">{{ file.name }}</p>
            <p class="text-sm text-brutal-muted-foreground font-mono wrap-anywhere">{{ formatFileSize(file.size) }}</p>

            <!-- 进度条 -->
            <div v-if="showProgress" class="mt-2">
                <Progress :model-value="file.progress" size="sm" :aria-labelledby="fileNameId" />
                <p class="text-xs text-brutal-muted-foreground mt-1">{{ file.progress }}%</p>
            </div>

            <!-- 错误信息 -->
            <p
                v-if="file.status === 'error' && file.error"
                role="alert"
                :class="errorMessageClasses"
            >
                {{ file.error?.message }}
            </p>
        </div>

        <!-- 状态图标和操作按钮 -->
        <div class="ms-auto flex max-w-full flex-wrap items-center justify-end gap-1">
            <!-- 上传成功图章：等宽 ASCII 印戳（纯装饰，状态语义由既有 aria/文案承担） -->
            <span
                v-if="file.status === 'success'"
                :class="successStampClasses"
                aria-hidden="true"
            >[ UPLOADED ]</span>

            <!-- 成功状态 -->
            <Check
                v-if="file.status === 'success'"
                class="h-5 w-5 rounded-full bg-brutal-success p-0.5 text-brutal-success-foreground"
            />

            <!-- 重试按钮 -->
            <Button
                v-if="file.status === 'error'"
                :id="retryActionId"
                size="sm"
                variant="outline"
                class="h-8 w-8 gap-1 p-0 @sm/upload-item:w-auto @sm/upload-item:px-2"
                type="button"
                :aria-label="t('upload.retryUpload')"
                :aria-labelledby="`${retryActionId} ${fileNameId}`"
                @click.stop="emit('retry')"
            >
                <RefreshCw class="h-4 w-4" aria-hidden="true" />
                <span class="hidden @sm/upload-item:inline">{{ t('upload.retry') }}</span>
            </Button>

            <!-- 删除按钮 -->
            <Button
                :id="removeActionId"
                type="button"
                size="icon"
                variant="ghost"
                class="h-8 w-8 p-0"
                :aria-label="t('upload.deleteFile')"
                :aria-labelledby="`${removeActionId} ${fileNameId}`"
                :data-upload-file-remove="file.id"
                @click.stop="emit('remove')"
            >
                <X class="h-4 w-4" aria-hidden="true" />
            </Button>
        </div>
    </div>
</template>

<style scoped>
@media (hover: hover) and (pointer: fine) {
    .picture-card-actions {
        opacity: 0;
    }

    .picture-card-actions:hover,
    .picture-card-actions:focus-within {
        opacity: 1;
    }
}
</style>
