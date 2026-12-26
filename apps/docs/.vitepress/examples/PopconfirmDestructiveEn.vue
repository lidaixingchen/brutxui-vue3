<script setup lang="ts">
import { ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'

const inTrash = ref(false)
</script>

<template>
    <div class="grid min-w-0 justify-items-start gap-2">
        <Popconfirm
            :title="inTrash ? 'Restore the draft?' : 'Move the draft to trash?'"
            :confirm-button-type="inTrash ? 'primary' : 'destructive'"
            :confirm-button-text="inTrash ? 'Restore' : 'Move to trash'"
            :cancelable="inTrash"
            @confirm="inTrash = !inTrash"
        >
            <Button type="button" :variant="inTrash ? 'outline' : 'danger'">{{ inTrash ? 'Restore draft' : 'Delete draft' }}</Button>
            <template #description>
                {{ inTrash ? 'The draft will return to the editor.' : 'You can restore it later. Press Esc or click outside to close.' }}
            </template>
        </Popconfirm>
        <p role="status" class="text-sm font-bold text-brutal-muted-foreground">{{ inTrash ? 'In trash' : 'Draft saved' }}</p>
    </div>
</template>
