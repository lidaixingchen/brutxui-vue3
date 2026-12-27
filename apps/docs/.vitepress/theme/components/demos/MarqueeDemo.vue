<script setup lang="ts">
import { computed, ref } from 'vue'
import { BrutalShape, Button, Marquee } from 'brutx-ui-vue'
import { Pause, Play } from '@lucide/vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const paused = ref(false)
const direction = ref<'left' | 'right'>('left')
const variant = ref<'primary' | 'accent' | 'muted' | 'default'>('accent')
const size = ref<'sm' | 'default' | 'lg'>('default')
const LOOP_SECONDS = 14
const headlines = computed(() => [
    text('周末印刷市集', 'Print Fair'),
    text('手工海报', 'Art Prints'),
    text('独立刊物', 'DIY Zines'),
    text('免费入场', 'Free Entry'),
])
const directions = computed(() => [
    { value: 'left', label: text('向左', 'Left') },
    { value: 'right', label: text('向右', 'Right') },
] as const)
const colors = computed(() => [
    { value: 'accent', label: text('强调色', 'Accent') },
    { value: 'primary', label: text('主色', 'Primary') },
    { value: 'muted', label: text('柔和', 'Muted') },
    { value: 'default', label: text('默认', 'Default') },
] as const)
const sizes = computed(() => [
    { value: 'sm', label: text('小', 'Small') },
    { value: 'default', label: text('中', 'Medium') },
    { value: 'lg', label: text('大', 'Large') },
] as const)
</script>

<template>
    <div class="@container grid w-full min-w-0 grid-cols-1 gap-5 wrap-anywhere">
        <Marquee :speed="LOOP_SECONDS" :direction="direction" :paused="paused" :variant="variant" :size="size" pause-on-hover>
            <span v-for="item in headlines" :key="item" class="inline-flex min-w-0 items-center gap-3 motion-reduce:text-center motion-reduce:text-balance @max-xs:motion-reduce:tracking-normal @max-xs:motion-reduce:normal-case">
                <BrutalShape class="@max-xs:motion-reduce:hidden" name="star-8" size="1em" color="currentColor" stroke="currentColor" />
                <span>{{ item }}</span>
            </span>
        </Marquee>
        <p class="hidden font-bold motion-reduce:block">{{ text('已按系统偏好静态显示全部内容。', 'Reduced motion is on. Scrolling is paused.') }}</p>
        <div class="flex min-w-0 flex-wrap items-center justify-between gap-4 motion-reduce:hidden">
            <Button variant="outline" @click="paused = !paused">
                <component :is="paused ? Play : Pause" aria-hidden="true" class="size-4" />
                {{ paused ? text('继续滚动', 'Resume scrolling') : text('暂停滚动', 'Pause scrolling') }}
            </Button>
            <DemoChoices v-model="direction" :label="text('方向', 'Direction')" :options="directions" />
        </div>
        <DemoChoices v-model="variant" :label="text('配色', 'Color')" :options="colors" />
        <DemoChoices v-model="size" :label="text('字号', 'Size')" :options="sizes" />
    </div>
</template>
