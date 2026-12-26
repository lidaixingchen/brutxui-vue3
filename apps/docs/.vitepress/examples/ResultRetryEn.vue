<script setup lang="ts">
import { ref } from 'vue'
import { Button, Result } from 'brutx-ui-vue'

const sent = ref(false)
</script>

<template>
    <Result
        :status="sent ? 'success' : 'error'"
        title-as="h3"
        :title="sent ? 'Sent' : 'Send failed'"
        :sub-title="sent ? 'The demo succeeded. Reset to try again.' : 'Simulated timeout. Try sending again.'"
    >
        <template #extra>
            <Button :variant="sent ? 'outline' : 'accent'" size="sm" @click="sent = !sent">
                {{ sent ? 'Reset' : 'Retry' }}
            </Button>
        </template>
    </Result>
</template>
