<script setup lang="ts">
import { Button, VirtualScroll } from 'brutx-ui-vue'

interface Item {
    id: number
    name: string
    detail?: string
}

const props = defineProps<{
    items: Item[]
    loading: boolean
    hasMore: boolean
    estimatedHeight: number
}>()
const emit = defineEmits<{ loadMore: [] }>()

function loadMore() {
    if (props.hasMore && !props.loading) emit('loadMore')
}
</script>

<template>
    <VirtualScroll
        :items="items"
        :item-key="item => item.id"
        :item-height="estimatedHeight"
        dynamic-height
        @scroll-end="loadMore"
    >
        <template #default="{ item }">
            <div>
                <p>{{ item.name }}</p>
                <p v-if="item.detail">{{ item.detail }}</p>
            </div>
        </template>
    </VirtualScroll>
    <Button v-if="hasMore" :disabled="loading" v-on="{ click: loadMore }">Load more</Button>
</template>
