<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import { InfiniteScroll, Button } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const INITIAL_LIMIT = 10
const LOAD_COUNT = 5
const MAX_LIMIT = 25
const DELAY_MS = 1000

const { isEn } = useI18n()
const loadedCount = ref(INITIAL_LIMIT)
const hasMore = computed(() => loadedCount.value < MAX_LIMIT)
const viewport = useTemplateRef('viewport')
const infiniteScrollRef = useTemplateRef('infiniteScroll')
let loadTimer: ReturnType<typeof setTimeout> | undefined

function loadMore() {
    loadTimer = setTimeout(async () => {
        loadedCount.value = Math.min(MAX_LIMIT, loadedCount.value + LOAD_COUNT)
        await nextTick()
        infiniteScrollRef.value?.resetLoading()
    }, DELAY_MS)
}

async function handleReset() {
    clearTimeout(loadTimer)
    loadedCount.value = INITIAL_LIMIT
    viewport.value?.scrollTo({ top: 0, behavior: 'instant' })
    await nextTick()
    infiniteScrollRef.value?.resetLoading()
}

onBeforeUnmount(() => clearTimeout(loadTimer))
</script>

<template>
    <div class="space-y-4 w-full max-w-sm">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <span role="status" class="text-sm font-bold text-brutal-fg">
                {{ isEn ? 'Loaded' : '已加载' }} {{ loadedCount }} / {{ MAX_LIMIT }}
            </span>
            <Button size="sm" variant="outline" @click="handleReset">{{ isEn ? 'Reset' : '重置数据' }}</Button>
        </div>

        <div
            ref="viewport"
            tabindex="0"
            role="region"
            :aria-label="isEn ? 'Scroll to load more items' : '滚动加载更多数据'"
            class="h-64 overflow-y-auto border-3 border-brutal rounded-brutal bg-brutal-muted/5 focus-visible:ring-2 focus-visible:ring-brutal-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brutal-bg focus-visible:outline-hidden"
        >
            <InfiniteScroll
                ref="infiniteScroll"
                :immediate="false"
                :disabled="!hasMore"
                @load="loadMore"
            >
                <div
                    v-for="index in loadedCount"
                    :key="index"
                    class="p-3 border-b-2 border-brutal text-sm font-medium text-brutal-fg bg-brutal-bg"
                >
                    {{ isEn ? 'Item' : '数据项' }} {{ index }}
                </div>

                <div v-if="!hasMore" class="p-4 text-center text-xs font-bold text-brutal-muted-foreground bg-brutal-bg">
                    {{ isEn ? 'All items loaded' : '已加载全部数据' }}
                </div>
            </InfiniteScroll>
        </div>
    </div>
</template>
