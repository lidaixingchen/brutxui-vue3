<script setup lang="ts">
import { useId } from 'vue'
import { Label } from 'brutx-ui-vue'

defineProps<{ label: string, inline?: boolean }>()
const id = useId()
</script>

<template>
    <div class="flex min-w-0" :class="inline ? 'flex-row-reverse items-center justify-end gap-3' : 'flex-col gap-2'">
        <Label :for="id" size="sm">{{ label }}</Label>
        <slot :id="id" />
    </div>
</template>
