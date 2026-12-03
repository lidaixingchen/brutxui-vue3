<script setup lang="ts" generic="T extends object">
const { callback = () => 9, rows = [2] } = defineProps<{ callback?: () => number; rows?: number[]; item: T }>()
const model = defineModel<() => number>({ default: () => 10 })
</script>

<template><span>{{ callback() }} {{ rows[0] }} {{ model?.() }}</span></template>
