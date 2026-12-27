<script setup lang="ts">
import { computed, ref } from 'vue'
import { Button, Carousel, CarouselItem, Image } from 'brutx-ui-vue'
import { useDemoGallery } from '@/theme/lib/demo-gallery'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const { gallery } = useDemoGallery()
const carousel = ref<InstanceType<typeof Carousel>>()
const current = computed(() => carousel.value?.selectedIndex ?? 0)
const viewingTimeMs = 6000
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-xl space-y-3 wrap-anywhere">
        <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 class="text-lg font-black tracking-tight">{{ gallery[current]?.title }}</h3>
            <span class="border-3 border-brutal bg-brutal-accent px-2 font-mono text-sm font-black text-brutal-accent-foreground tabular-nums">
                <bdi dir="ltr">{{ current + 1 }} / {{ gallery.length }}</bdi>
            </span>
        </div>
        <Carousel
            ref="carousel"
            :aria-label="text('旅行海报', 'Travel posters')"
            loop
            autoplay
            :autoplay-delay="viewingTimeMs"
            :autoplay-indicator="{ type: 'progress', pauseOnHover: true }"
            :thumbnails="{ show: true }"
            :parallax="{ enabled: true }"
        >
            <CarouselItem v-for="print in gallery" :key="print.src">
                <Image :src="print.src" :alt="print.alt" class="block aspect-3/2 h-auto rounded-none border-0 shadow-none" />
            </CarouselItem>
            <template #thumbnail="{ index, scrollTo }">
                <Button
                    v-for="(print, i) in gallery"
                    :key="print.src"
                    type="button"
                    :variant="index === i ? 'accent' : 'outline'"
                    :aria-current="index === i ? 'true' : undefined"
                    :aria-label="print.title"
                    :title="print.title"
                    class="h-auto min-w-0 flex-1 p-1"
                    @click="scrollTo(i)"
                >
                    <img :src="print.src" alt="" draggable="false" class="block aspect-3/2 w-full min-w-0 object-cover">
                </Button>
            </template>
        </Carousel>
        <p class="text-sm font-medium text-brutal-muted-foreground">
            {{ text('左右滑动海报，或选择缩略图。开启减少动态效果后，海报只会手动切换。', 'Swipe or choose a thumbnail. With reduced motion, the poster changes only when you choose.') }}
        </p>
    </div>
</template>
