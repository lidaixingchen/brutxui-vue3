<script setup lang="ts">
import { ref } from 'vue'
import {
    AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription,
    AlertDialogFooter, AlertDialogAction, AlertDialogCancel, Button,
} from 'brutx-ui-vue'
import { AlertDialogRoot as AlertDialog, AlertDialogTrigger } from 'reka-ui'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const removed = ref(false)
const restoring = ref(false)

function prepareAction(open: boolean) {
    if (open) restoring.value = removed.value
}
</script>

<template>
    <div class="space-y-4">
        <AlertDialog @update:open="prepareAction">
            <AlertDialogTrigger as-child>
                <Button :variant="removed ? 'outline' : 'danger'">
                    {{ removed ? text('恢复草稿', 'Restore draft') : text('删除草稿', 'Delete draft') }}
                </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>
                        {{ restoring ? text('恢复草稿？', 'Restore draft?') : text('删除草稿？', 'Delete draft?') }}
                    </AlertDialogTitle>
                    <AlertDialogDescription>
                        {{ restoring
                            ? text('将示例草稿放回预览。', 'Put the sample draft back in this preview.')
                            : text('仅删除这份示例草稿。你可以在预览中恢复它。', 'This only removes the sample draft. You can restore it in the preview.') }}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>{{ text('取消', 'Cancel') }}</AlertDialogCancel>
                    <AlertDialogAction :variant="restoring ? 'primary' : 'danger'" @click="removed = !restoring">
                        {{ restoring ? text('恢复', 'Restore') : text('删除', 'Delete') }}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
        <p role="status" aria-atomic="true" class="text-sm font-bold">
            {{ removed ? text('示例草稿已删除', 'Draft deleted') : text('示例草稿已保存', 'Draft saved') }}
        </p>
    </div>
</template>
