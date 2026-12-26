<script setup lang="ts">
import { ref, useId } from 'vue'
import { Rate } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const groupId = useId()
const ratings = ref([
    { label: text('基础评分', 'Basic rating'), value: 3 },
    { label: text('商品评分', 'Product rating'), value: 3 },
    { label: text('允许半星', 'Half stars'), value: 2.5, allowHalf: true },
    { label: text('十分制', 'Ten-point scale'), value: 6, max: 10 },
    { label: text('只读评分', 'Read-only rating'), value: 4, readonly: true, allowHalf: true },
])
const icons = ref([
    { name: 'heart', label: text('心形', 'Heart'), value: 4 },
    { name: 'lightning', label: text('闪电', 'Lightning'), value: 3 },
    { name: 'star-8', label: text('八角星', 'Eight-point star'), value: 5 },
])
const sizes = ref([
    { name: 'sm' as const, label: text('小号', 'Small'), value: 3 },
    { name: 'md' as const, label: text('标准', 'Medium'), value: 3 },
    { name: 'lg' as const, label: text('大号', 'Large'), value: 3 },
])
</script>

<template>
    <div class="flex w-full min-w-0 max-w-xl flex-col gap-8 wrap-anywhere">
        <div v-for="(rating, index) in ratings" :key="rating.label" class="space-y-2">
            <h3 :id="`${groupId}-rating-${index}`" class="text-lg font-bold">{{ rating.label }}</h3>
            <Rate
                v-model="rating.value"
                :aria-labelledby="`${groupId}-rating-${index}`"
                :max="rating.max"
                :allow-half="rating.allowHalf"
                :readonly="rating.readonly"
            />
            <p class="text-sm text-brutal-muted-foreground">
                {{ text('当前评分', 'Rating') }} {{ rating.value }}
            </p>
        </div>
        <div class="space-y-3">
            <h3 class="text-lg font-bold">{{ text('自定义图标', 'Custom icons') }}</h3>
            <div v-for="icon in icons" :key="icon.name" class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span :id="`${groupId}-icon-${icon.name}`" class="w-32 text-sm font-medium">{{ icon.label }}</span>
                <Rate v-model="icon.value" :icon="icon.name" :aria-labelledby="`${groupId}-icon-${icon.name}`" />
            </div>
        </div>
        <div class="space-y-3">
            <h3 class="text-lg font-bold">{{ text('尺寸', 'Sizes') }}</h3>
            <div v-for="size in sizes" :key="size.name" class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span :id="`${groupId}-size-${size.name}`" class="w-32 text-sm font-medium">{{ size.label }}</span>
                <Rate v-model="size.value" :size="size.name" :aria-labelledby="`${groupId}-size-${size.name}`" />
            </div>
        </div>
    </div>
</template>
