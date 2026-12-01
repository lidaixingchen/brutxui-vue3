<script setup lang="ts">
import { Button, Popconfirm } from 'brutx-ui-vue'

function handleSubmit() {
    alert('已确认提交！')
}
</script>

<template>
    <Popconfirm
        title="提交此表单？"
        confirm-button-text="是，提交"
        cancel-button-text="不，返回"
        confirm-button-type="primary"
        @confirm="handleSubmit"
    >
        <Button variant="outline">提交</Button>
    </Popconfirm>
</template>
