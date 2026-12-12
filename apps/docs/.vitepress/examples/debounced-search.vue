<script setup lang="ts">
import { ref } from 'vue'
import { Button, Input, useDebounce } from 'brutx-ui-vue'

const props = defineProps<{ delayMs: number }>()
const emit = defineEmits<{ search: [query: string] }>()
const query = ref('')
const { debounced, cancel } = useDebounce((text: string) => emit('search', text), props.delayMs)

function updateQuery(value: string) {
    query.value = value
    debounced(value.trim())
}

function searchNow() {
    cancel()
    emit('search', query.value.trim())
}
</script>

<template>
    <Input :model-value="query" ariaLabel="Search" @update:model-value="updateQuery" />
    <Button v-on="{ click: searchNow }">Search</Button>
</template>
