<script setup lang="ts">
import { computed, ref } from 'vue'
import {
    Button,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from 'brutx-ui-vue'
import { DropdownMenuRoot as DropdownMenu, DropdownMenuTrigger, DropdownMenuGroup } from 'reka-ui'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const starred = ref(false)
const archived = ref(false)
const trashed = ref(false)

const folder = computed(() => {
    if (trashed.value) return text('回收站', 'Trash')
    return archived.value ? text('已归档', 'Archived') : text('收件箱', 'Inbox')
})
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-center gap-3">
        <DropdownMenu>
            <DropdownMenuTrigger as-child>
                <Button variant="outline">
                    {{ text('文件操作', 'File actions') }}
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
                <DropdownMenuGroup>
                    <DropdownMenuLabel inset>{{ text('项目简报', 'Project brief') }}</DropdownMenuLabel>
                    <DropdownMenuCheckboxItem v-model="starred" :disabled="trashed">
                        {{ text('标星', 'Starred') }}
                    </DropdownMenuCheckboxItem>
                    <DropdownMenuItem inset :disabled="trashed" @select="archived = !archived">
                        {{ archived ? text('移回收件箱', 'Move to inbox') : text('归档', 'Archive') }}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem inset :data-tone="trashed ? undefined : 'danger'" @select="trashed = !trashed">
                        {{ trashed ? text('还原', 'Restore') : text('移至回收站', 'Move to trash') }}
                    </DropdownMenuItem>
                </DropdownMenuGroup>
            </DropdownMenuContent>
        </DropdownMenu>
        <span class="min-w-0 wrap-anywhere text-sm font-bold" role="status">
            {{ text('项目简报', 'Project brief') }} · {{ folder }}
            <template v-if="starred"> · {{ text('标星', 'Starred') }}</template>
        </span>
    </div>
</template>
