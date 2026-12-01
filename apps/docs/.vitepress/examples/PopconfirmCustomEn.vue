<script setup lang="ts">
import { Button, Popconfirm } from 'brutx-ui-vue'

function handleSubmit() {
    alert('Submission confirmed!')
}
</script>

<template>
    <Popconfirm
        title="Submit this form?"
        confirm-button-text="Yes, submit"
        cancel-button-text="No, go back"
        confirm-button-type="primary"
        @confirm="handleSubmit"
    >
        <Button variant="outline">Submit</Button>
    </Popconfirm>
</template>
