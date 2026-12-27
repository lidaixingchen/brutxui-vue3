<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { GlitchText, Input } from 'brutx-ui-vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const hintId = useId()
const sample = computed(() => text('信号中断', 'SIGNAL LOST'))
const headline = ref('')
const direction = ref<'horizontal' | 'vertical' | 'both'>('both')
const speed = ref<'slow' | 'medium' | 'fast'>('medium')
const directions = computed(() => [
    { value: 'horizontal', label: text('水平', 'Horizontal') },
    { value: 'vertical', label: text('垂直', 'Vertical') },
    { value: 'both', label: text('双向', 'Both') },
] as const)
const speeds = computed(() => [
    { value: 'slow', label: text('慢', 'Slow') },
    { value: 'medium', label: text('中', 'Medium') },
    { value: 'fast', label: text('快', 'Fast') },
] as const)
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-lg grid-cols-1 gap-5 wrap-anywhere">
        <div class="rounded-brutal border-3 border-brutal bg-brutal-bg text-brutal-fg shadow-brutal">
            <div class="grid h-5 grid-cols-5 overflow-hidden rounded-t-brutal border-b-3 border-brutal" aria-hidden="true">
                <span class="bg-brutal-accent" />
                <span class="bg-brutal-secondary" />
                <span class="bg-brutal-primary" />
                <span class="bg-brutal-info" />
                <span class="bg-brutal-fg" />
            </div>
            <div class="@container flex min-h-36 items-center justify-center p-4 text-center">
                <GlitchText
                    trigger="click" :direction="direction" :speed="speed" :text="headline.trim() || sample"
                    :aria-describedby="hintId" class="text-xl leading-snug @xs:text-3xl"
                />
            </div>
            <p :id="hintId" class="border-t-3 border-brutal px-3 py-2 text-sm font-bold">
                <span class="motion-reduce:hidden forced-colors:hidden">{{ text('点按标题开启或停止重影。', 'Press the headline to start or stop the effect.') }}</span>
                <span class="hidden motion-reduce:inline forced-colors:inline">{{ text('系统已隐藏动画。点按标题查看选中状态。', 'Motion is hidden. Press the headline to toggle its selection.') }}</span>
            </p>
        </div>
        <DemoField v-slot="{ id }" :label="text('标题', 'Headline')">
            <Input :id="id" v-model="headline" :placeholder="sample" />
        </DemoField>
        <DemoChoices v-model="direction" :label="text('方向', 'Direction')" :options="directions" />
        <DemoChoices v-model="speed" :label="text('速度', 'Speed')" :options="speeds" />
    </div>
</template>
