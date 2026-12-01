<script setup lang="ts">
import { Popconfirm, Button } from 'brutx-ui-vue'

function handleConfirm() {
    alert('操作已确认！')
}

function handleCancel() {
    console.log('已取消!')
}
</script>

<template>
    <Popconfirm
        title="确定要删除此项吗？"
        @confirm="handleConfirm"
        @cancel="handleCancel"
    >
        <Button variant="danger">删除</Button>
    </Popconfirm>
</template>
