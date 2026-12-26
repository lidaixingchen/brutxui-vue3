<script setup lang="ts">
import { computed, inject, nextTick, ref, watch } from 'vue'
import { cn } from '@/lib/utils'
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

watch(() => props.files.map(file => file.id), async (ids, previousIds) => {
    const list = listRef.value
    if (!list) return
    const owner = list.ownerDocument
    const focused = owner.activeElement
    const id = focused?.closest('[data-upload-file-id]')?.getAttribute('data-upload-file-id')
    if (id == null || !list.contains(focused) || ids.includes(id)) return

    const index = previousIds.indexOf(id)
    const adjacent = [...previousIds.slice(index + 1), ...previousIds.slice(0, index).reverse()]
    await nextTick()
    if (owner.activeElement !== owner.body) return

    const controls = Array.from(listRef.value?.querySelectorAll<HTMLButtonElement>('[data-upload-file-remove]') ?? [])
    const byId = new Map(controls.map(control => [control.dataset.uploadFileRemove, control]))
    const nextId = adjacent.find(candidate => byId.has(candidate))
    const target = byId.get(nextId) ?? controls[0]
    if (target) target.focus()
    else focusUploadTrigger?.()
})

const containerClasses = computed(() =>
    cn(
        'mt-4',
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
