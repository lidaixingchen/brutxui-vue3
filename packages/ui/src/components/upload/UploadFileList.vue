<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { cn } from '@/lib/utils'
import { useReorderFocus } from '@/lib/control-focus'
import { restoreRemovalFocus } from '@/lib/removal-focus'
import type { UploadFile } from './upload-types'
import UploadFileItem from './UploadFileItem.vue'
import { uploadTriggerFocusKey } from './upload-focus'

interface UploadFileListProps {
    /** 文件列表 */
    files: UploadFile[]
    /** 列表类型 */
    listType?: 'text' | 'picture' | 'picture-card'
    class?: string
}

const props = withDefaults(defineProps<UploadFileListProps>(), {
    listType: 'text',
    class: undefined,
})

const emit = defineEmits<{
    remove: [file: UploadFile]
    retry: [file: UploadFile]
}>()

const listRef = ref<HTMLDivElement | null>(null)
const focusUploadTrigger = inject(uploadTriggerFocusKey, undefined)

useReorderFocus(listRef)

watch(() => props.files.map(file => file.id), (ids) => {
    const group = listRef.value
    const item = group?.ownerDocument.activeElement?.closest<HTMLElement>('[data-upload-file-id]')
    const id = item?.dataset.uploadFileId
    if (!group || !item || !group.contains(item) || id == null || ids.includes(id)) return
    restoreRemovalFocus({
        group,
        item,
        selector: '[data-upload-file-remove]',
        fallback: focusUploadTrigger,
    })
})

const containerClasses = computed(() =>
    cn(
        'mt-4 min-w-0',
        props.listType === 'picture-card' ? 'flex flex-wrap gap-2' : 'space-y-2',
        props.class,
    )
)
</script>

<template>
    <div
        v-if="files.length > 0"
        ref="listRef"
        :class="containerClasses"
    >
        <UploadFileItem
            v-for="file in files"
            :key="file.id"
            :file="file"
            :list-type="listType"
            @remove="emit('remove', file)"
            @retry="emit('retry', file)"
        />
    </div>
</template>
