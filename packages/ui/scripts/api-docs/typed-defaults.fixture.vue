<script setup lang="ts">
withDefaults(defineProps<{
    callback?: () => number
    options?: { count: number }
    union?: (() => number) | { count: number }
}>(), {
    callback: () => 7,
    options() { return { count: 3 } },
    union: () => ({ count: 11 }),
})
</script>

<template><span /></template>
