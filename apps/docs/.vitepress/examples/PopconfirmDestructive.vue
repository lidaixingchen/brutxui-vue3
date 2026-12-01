<script setup lang="ts">
import { Button, Popconfirm } from 'brutx-ui-vue'

function handleDelete() {
    alert('已确认删除账户！')
}
</script>

<template>
    <Popconfirm
        title="此操作不可撤销。"
        confirm-button-type="destructive"
        :cancelable="false"
        @confirm="handleDelete"
    >
        <Button variant="danger">删除账户</Button>
    </Popconfirm>
</template>
