<script setup lang="ts">
import { Popconfirm, Button } from 'brutx-ui-vue'

function handleConfirm() {
    alert('Operation confirmed!')
}

function handleCancel() {
    console.log('Cancelled!')
}
</script>

<template>
    <Popconfirm
        title="Are you sure you want to delete this item?"
        confirm-button-text="Confirm"
        cancel-button-text="Cancel"
        @confirm="handleConfirm"
        @cancel="handleCancel"
    >
        <Button variant="danger">Delete</Button>
    </Popconfirm>
</template>
