<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'
import { DialogDescription, DialogRoot, DialogTitle, DialogTrigger } from 'reka-ui'
import { Button } from 'brutx-ui-vue/button'

const hasOpened = ref(false)

function onOpenChange(open: boolean) {
    if (open) hasOpened.value = true
}

const DialogContent = defineAsyncComponent(() =>
    import('brutx-ui-vue/dialog').then(module => module.DialogContent),
)
</script>

<template>
    <DialogRoot @update:open="onOpenChange">
        <DialogTrigger as-child>
            <Button>Settings</Button>
        </DialogTrigger>
        <DialogContent v-if="hasOpened">
            <DialogTitle>Project settings</DialogTitle>
            <DialogDescription>Choose a project language.</DialogDescription>
        </DialogContent>
    </DialogRoot>
</template>
