<script setup lang="ts">
import { Button, Popconfirm } from 'brutx-ui-vue'

function handleDelete() {
    alert('Account deletion confirmed!')
}
</script>

<template>
    <Popconfirm
        title="This action cannot be undone."
        confirm-button-text="Confirm"
        confirm-button-type="destructive"
        :cancelable="false"
        @confirm="handleDelete"
    >
        <Button variant="danger">Delete Account</Button>
    </Popconfirm>
</template>
