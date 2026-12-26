<script setup lang="ts">
import CopyButton from './CopyButton.vue'

defineProps<{
    text: string
    copyLabel: string
}>()
</script>

<template>
    <div class="flex items-start gap-2 border-2 border-brutal bg-[var(--vp-code-block-bg)] p-2 text-[var(--vp-code-block-color)] shadow-brutal-sm">
        <pre class="min-w-0 flex-1 self-center font-mono text-sm whitespace-pre-wrap wrap-anywhere"><code>{{ text }}</code></pre>
        <CopyButton :key="text" :text="text" :label="copyLabel" class="size-9 shrink-0" />
    </div>
</template>
