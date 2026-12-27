<script setup lang="ts">
import { ref } from 'vue'
import { Button, Image } from 'brutx-ui-vue'
import { useDemoGallery } from '@/theme/lib/demo-gallery'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const { prints, gallery } = useDemoGallery()
const unavailableImage = 'data:image/png;base64,'
const showFallback = ref(false)
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-3xl space-y-7 wrap-anywhere">
        <div class="space-y-3">
            <h3 class="text-sm font-black">{{ text('多图预览', 'Gallery preview') }}</h3>
            <div class="grid grid-cols-3 gap-3">
                <div
                    v-for="print in gallery"
                    :key="print.src"
                    class="relative aspect-3/2 min-w-0 first:col-span-2 first:row-span-2 first:aspect-auto"
                >
                    <Image
                        :src="print.src"
                        :alt="print.alt"
                        :preview-src-list="gallery"
                        preview
                        class="absolute inset-0 block"
                    />
                </div>
            </div>
            <p class="text-sm font-medium text-brutal-muted-foreground">
                {{ text('任选一张打开画廊。放大后可拖动或按 Shift 加方向键查看细节，点按倍率回到原位。', 'Open any print. After zooming in, drag or use Shift and the arrow keys to pan. Select the zoom percentage to reset.') }}
            </p>
        </div>
        <div class="grid grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))] gap-6">
            <div class="min-w-0 space-y-3">
                <h3 class="text-sm font-black">{{ text('完整显示', 'Fit inside the frame') }}</h3>
                <Image :src="prints.tram.src" :alt="prints.tram.alt" fit="contain" class="block aspect-video h-auto" />
            </div>
            <div class="min-w-0 space-y-3">
                <h3 class="text-sm font-black">{{ text('单图预览', 'Single preview') }}</h3>
                <Image :src="prints.camp.src" :alt="prints.camp.alt" preview class="block aspect-video h-auto" />
            </div>
            <div class="min-w-0 space-y-3">
                <h3 class="text-sm font-black">{{ text('懒加载', 'Lazy loading') }}</h3>
                <Image :src="prints.lighthouse.src" :alt="prints.lighthouse.alt" loading="lazy" class="block aspect-3/2 h-auto" />
                <p class="text-sm font-medium text-brutal-muted-foreground">
                    {{ text('按原图的 3∶2 比例预留空间。', 'The frame reserves the original 3∶2 aspect ratio.') }}
                </p>
            </div>
            <div class="min-w-0 space-y-3">
                <h3 class="text-sm font-black">{{ text('备用图', 'Fallback image') }}</h3>
                <Image
                    :src="showFallback ? unavailableImage : prints.tram.src"
                    :fallback="prints.lighthouse.src"
                    :alt="showFallback ? prints.lighthouse.alt : prints.tram.alt"
                    class="block aspect-3/2 h-auto"
                />
                <Button type="button" variant="outline" size="sm" @click="showFallback = !showFallback">
                    {{ showFallback ? text('恢复主图', 'Restore image') : text('模拟加载失败', 'Simulate a failed load') }}
                </Button>
            </div>
        </div>
    </div>
</template>
