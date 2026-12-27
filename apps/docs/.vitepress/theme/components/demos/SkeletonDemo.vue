<script setup lang="ts">
import { Skeleton, SkeletonAvatar, SkeletonText, SkeletonCard, SkeletonTable } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
</script>

<template>
    <div class="w-full min-w-0 max-w-lg space-y-8">
        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('变体', 'Variants') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <Skeleton variant="default" class="h-12 w-32" />
                <Skeleton variant="primary" class="h-12 w-32" />
                <Skeleton variant="secondary" class="h-12 w-32" />
                <Skeleton variant="accent" class="h-12 w-32" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('头像尺寸', 'Avatar sizes') }}</p>
            <div class="flex flex-wrap items-end gap-3">
                <div class="flex flex-col items-center gap-2">
                    <SkeletonAvatar size="sm" />
                    <span class="text-xs font-bold">sm</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <SkeletonAvatar size="default" />
                    <span class="text-xs font-bold">default</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <SkeletonAvatar size="lg" />
                    <span class="text-xs font-bold">lg</span>
                </div>
                <div class="flex flex-col items-center gap-2">
                    <SkeletonAvatar size="xl" />
                    <span class="text-xs font-bold">xl</span>
                </div>
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('骨架文本', 'Text') }}</p>
            <div class="flex items-center gap-4">
                <SkeletonAvatar />
                <div class="flex-1">
                    <SkeletonText :lines="2" last-line-width="40%" />
                </div>
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('骨架卡片', 'Card') }}</p>
            <div class="max-w-sm">
                <SkeletonCard />
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('骨架表格', 'Table') }}</p>
            <div class="max-w-lg">
                <SkeletonTable :rows="4" :columns="4" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('基础尺寸', 'Sizes') }}</p>
            <div class="space-y-2">
                <Skeleton size="sm" width="200px" class="max-w-full" />
                <Skeleton size="default" width="200px" class="max-w-full" />
                <Skeleton size="lg" width="200px" class="max-w-full" />
                <Skeleton size="xl" width="200px" class="max-w-full" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('形状', 'Shapes') }}</p>
            <div class="flex items-center gap-4">
                <Skeleton shape="rect" size="lg" width="80px" />
                <Skeleton shape="circle" size="lg" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('自定义宽度', 'Custom widths') }}</p>
            <div class="space-y-2 w-full">
                <Skeleton width="100%" />
                <Skeleton width="75%" />
                <Skeleton width="50%" />
            </div>
        </div>

        <div class="space-y-2">
            <p class="font-black text-sm">{{ text('加载质感效果（effect）', 'Animation effects') }}</p>
            <div class="space-y-2 w-full">
                <Skeleton effect="scanlines" width="240px" class="max-w-full" />
                <Skeleton effect="ascii" size="xl" width="240px" class="max-w-full" />
            </div>
        </div>
    </div>
</template>