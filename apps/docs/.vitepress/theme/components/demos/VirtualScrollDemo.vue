<script setup lang="ts">
import { ref, useId } from 'vue'
import { VirtualScroll, Button } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { isEn } = useI18n()
const basicHeading = useId()
const stripedHeading = useId()
const borderedHeading = useId()
const jumpHeading = useId()

interface Item {
    id: number
    name: string
}

const items = ref<Item[]>(
    Array.from({ length: 5000 }, (_, i) => ({
        id: i,
        name: `${isEn.value ? 'Item' : '项目'} ${i + 1}`,
    }))
)

const stripedItems = ref<Item[]>(
    Array.from({ length: 2000 }, (_, i) => ({
        id: i,
        name: `${isEn.value ? 'Striped item' : '条纹项目'} ${i + 1}`,
    }))
)

const borderedItems = ref<Item[]>(
    Array.from({ length: 1000 }, (_, i) => ({
        id: i,
        name: `${isEn.value ? 'Bordered row' : '带边框行'} ${i + 1}`,
    }))
)

const scrollRef = ref<{ scrollToIndex: (index: number) => void } | null>(null)

const jumpItems = ref<Item[]>(
    Array.from({ length: 3000 }, (_, i) => ({
        id: i,
        name: `${isEn.value ? 'Entry' : '条目'} ${i + 1}`,
    }))
)

function jumpToStart() {
    scrollRef.value?.scrollToIndex(0)
}

function jumpToMiddle() {
    scrollRef.value?.scrollToIndex(Math.floor(jumpItems.value.length / 2))
}

function jumpToEnd() {
    scrollRef.value?.scrollToIndex(jumpItems.value.length - 1)
}
</script>

<template>
    <div class="space-y-8 w-full min-w-0 wrap-anywhere">
        <div>
            <h3 :id="basicHeading" class="text-sm font-black mb-3">
                {{ isEn ? `Basic list (${items.length} items)` : `基础用法（${items.length} 条数据）` }}
            </h3>
            <VirtualScroll :aria-labelledby="basicHeading" :items="items" dynamic-height :item-height="48" size="sm">
                <template #default="{ item, index }">
                    <div class="flex flex-wrap items-center justify-between gap-1 px-3 py-2 text-sm">
                        <span class="font-bold">{{ item.name }}</span>
                        <span class="text-brutal-muted-foreground">#{{ index + 1 }}</span>
                    </div>
                </template>
            </VirtualScroll>
        </div>

        <div>
            <h3 :id="stripedHeading" class="text-sm font-black mb-3">{{ isEn ? 'Striped list' : '斑马纹列表（striped）' }}</h3>
            <VirtualScroll :aria-labelledby="stripedHeading" :items="stripedItems" dynamic-height :item-height="44" variant="striped" size="sm">
                <template #default="{ item }">
                    <div class="px-4 py-3 text-sm font-bold">{{ item.name }}</div>
                </template>
            </VirtualScroll>
        </div>

        <div>
            <h3 :id="borderedHeading" class="text-sm font-black mb-3">{{ isEn ? 'Bordered list' : '带边框列表（bordered）' }}</h3>
            <VirtualScroll :aria-labelledby="borderedHeading" :items="borderedItems" dynamic-height :item-height="48" variant="bordered" size="sm">
                <template #default="{ item, index }">
                    <div class="flex items-center gap-2 px-3 py-2 text-sm">
                        <span class="inline-flex h-6 min-w-6 shrink-0 items-center justify-center border-2 border-brutal bg-brutal-accent text-brutal-accent-foreground text-xs font-black">
                            {{ index + 1 }}
                        </span>
                        <span class="font-bold">{{ item.name }}</span>
                    </div>
                </template>
            </VirtualScroll>
        </div>

        <div>
            <h3 :id="jumpHeading" class="text-sm font-black mb-2">{{ isEn ? 'Jump to an index' : '滚动到指定索引（scrollToIndex）' }}</h3>
            <div class="flex flex-wrap gap-2 mb-3">
                <Button variant="outline" size="sm" @click="jumpToStart">{{ isEn ? 'Start' : '跳到开头' }}</Button>
                <Button variant="outline" size="sm" @click="jumpToMiddle">{{ isEn ? 'Middle' : '跳到中间' }}</Button>
                <Button variant="outline" size="sm" @click="jumpToEnd">{{ isEn ? 'End' : '跳到末尾' }}</Button>
            </div>
            <VirtualScroll ref="scrollRef" :aria-labelledby="jumpHeading" :items="jumpItems" dynamic-height :item-height="40" size="sm">
                <template #default="{ item, index }">
                    <div class="px-4 py-2 text-sm font-bold">{{ item.name }} · #{{ index + 1 }}</div>
                </template>
            </VirtualScroll>
        </div>
    </div>
</template>
