<script setup lang="ts">
import { ref } from 'vue'
import { Button, Popconfirm } from 'brutx-ui-vue'

const submitted = ref(false)
</script>

<template>
    <div class="grid min-w-0 justify-items-start gap-2">
        <Popconfirm
            :title="submitted ? '撤回这份申请？' : '提交这份申请？'"
            :confirm-button-text="submitted ? '确认撤回' : '确认提交'"
            :cancel-button-text="submitted ? '保留申请' : '继续编辑'"
            @confirm="submitted = !submitted"
        >
            <Button type="button" variant="primary">{{ submitted ? '撤回申请' : '提交申请' }}</Button>
        </Popconfirm>
        <p role="status" class="text-sm font-bold text-brutal-muted-foreground">{{ submitted ? '已提交' : '编辑中' }}</p>
    </div>
</template>
