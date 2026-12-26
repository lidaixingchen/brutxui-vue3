<script setup lang="ts">
import { ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'

const submitted = ref(false)
</script>

<template>
    <div class="grid min-w-0 justify-items-start gap-2">
        <Popconfirm
            :title="submitted ? 'Withdraw this request?' : 'Submit this request?'"
            :confirm-button-text="submitted ? 'Withdraw' : 'Submit'"
            :cancel-button-text="submitted ? 'Keep request' : 'Keep editing'"
            @confirm="submitted = !submitted"
        >
            <Button type="button" variant="primary">{{ submitted ? 'Withdraw request' : 'Submit request' }}</Button>
        </Popconfirm>
        <p role="status" class="text-sm font-bold text-brutal-muted-foreground">{{ submitted ? 'Submitted' : 'Editing' }}</p>
    </div>
</template>
