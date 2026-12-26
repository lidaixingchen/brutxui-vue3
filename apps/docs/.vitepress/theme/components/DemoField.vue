<script setup lang="ts">
import { useId } from 'vue'
import { Label } from 'brutx-ui-vue'

defineProps<{ label: string }>()
const id = useId()
</script>

<template>
    <div class="flex min-w-0 flex-col gap-2">
        <Label :for="id" size="sm">{{ label }}</Label>
        <slot :id="id" />
    </div>
</template>
