<script setup lang="ts">
import { ref } from 'vue'
import { Button, ImageCard } from 'brutx-ui-vue'
import { useDemoGallery } from '@/theme/lib/demo-gallery'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const { prints } = useDemoGallery()
const showCaption = ref(true)
const showError = ref(false)
const unavailableImage = 'data:image/png;base64,'
</script>

<template>
    <div class="@container mx-auto w-full min-w-0 max-w-3xl space-y-7 wrap-anywhere">
        <div class="grid gap-x-6 gap-y-4 @lg:grid-cols-2">
            <div class="grid min-w-0 items-start gap-4 @lg:row-span-3 @lg:grid-rows-subgrid">
                <h3 class="text-sm font-black">{{ text('标题与描述', 'Title and description') }}</h3>
                <ImageCard
                    :src="showError ? unavailableImage : prints.tram.src"
                    :alt="prints.tram.alt"
                    :title="prints.tram.title"
                    :description="text('沿坡道往下，终点是港口。', 'The last stop is the harbour.')"
                />
                <Button type="button" variant="outline" size="sm" class="justify-self-start" @click="showError = !showError">
                    {{ showError ? text('恢复图片', 'Restore image') : text('模拟加载失败', 'Simulate a failed load') }}
                </Button>
            </div>
            <div class="grid min-w-0 items-start gap-4 @lg:row-span-3 @lg:grid-rows-subgrid">
                <h3 class="text-sm font-black">{{ text('自定义图注', 'Custom caption') }}</h3>
                <ImageCard :src="prints.camp.src" :alt="prints.camp.alt" accent="accent">
                    <template v-if="showCaption" #default>
                        <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-sm font-bold">
                            <span>{{ prints.camp.title }}</span>
                            <span>{{ text('夜景系列', 'Night series') }}</span>
                        </div>
                    </template>
                </ImageCard>
                <Button type="button" variant="outline" size="sm" class="justify-self-start" @click="showCaption = !showCaption">
                    {{ showCaption ? text('隐藏图注', 'Hide caption') : text('显示图注', 'Show caption') }}
                </Button>
            </div>
        </div>

        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('画框比例与底栏配色', 'Frame ratios and caption colours') }}</h3>
            <div class="grid items-start gap-5 @lg:grid-cols-3">
                <ImageCard :src="prints.lighthouse.src" :alt="prints.lighthouse.alt" aspect="4/3" accent="primary" title="4∶3" />
                <ImageCard :src="prints.lighthouse.src" :alt="prints.lighthouse.alt" aspect="video" accent="secondary" title="16∶9" />
                <ImageCard :src="prints.lighthouse.src" :alt="prints.lighthouse.alt" aspect="square" accent="success" title="1∶1" />
            </div>
        </div>
    </div>
</template>
