<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Button, Switch, TypewriterText } from 'brutx-ui-vue'
import { Pause, Play, RotateCcw } from '@lucide/vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const paused = ref(false)
const finished = ref(false)
const cursor = ref(true)
const run = ref(0)
const pace = ref<'slow' | 'regular' | 'fast'>('regular')
const speed = { slow: 260, regular: 125, fast: 55 }
const speeds = computed(() => [
    { value: 'slow', label: text('慢', 'Slow') },
    { value: 'regular', label: text('中', 'Medium') },
    { value: 'fast', label: text('快', 'Fast') },
] as const)
const headline = computed(() => text('趁油墨未干，给明天寄一张明信片。', 'Send a postcard to tomorrow while the ink is still wet.'))
function replay() {
    run.value++
    paused.value = false
    finished.value = false
}
watch(pace, replay)
function toggle() {
    if (finished.value) replay()
    else paused.value = !paused.value
}
</script>

<template>
    <div class="@container mx-auto grid w-full min-w-0 max-w-lg grid-cols-1 gap-5 wrap-anywhere">
        <div class="min-w-0 rounded-brutal border-3 border-brutal bg-brutal-accent text-brutal-accent-foreground shadow-brutal">
            <div class="border-b-3 border-brutal bg-brutal-bg px-4 py-2 font-mono text-sm font-bold uppercase tracking-wider text-brutal-fg">
                {{ text('今日短笺', 'Daily note') }}
            </div>
            <div class="p-4">
                <TypewriterText
                    :key="run" :text="headline" :speed="speed[pace]" :paused="paused" :cursor="cursor"
                    size="2xl" weight="black" class="leading-tight tracking-tight @max-xs:text-lg" @complete="finished = true"
                />
            </div>
        </div>
        <div class="grid min-w-0 grid-cols-1 gap-4 motion-reduce:hidden">
            <DemoChoices v-model="pace" :label="text('速度', 'Speed')" :options="speeds" />
            <div class="flex min-w-0 flex-wrap items-center justify-between gap-4">
                <Button @click="toggle">
                    <component :is="finished ? RotateCcw : paused ? Play : Pause" class="size-4" aria-hidden="true" />
                    {{ finished ? text('重播', 'Replay') : paused ? text('继续', 'Resume') : text('暂停', 'Pause') }}
                </Button>
                <DemoField v-slot="{ id }" inline :label="text('光标', 'Cursor')">
                    <Switch :id="id" v-model="cursor" />
                </DemoField>
            </div>
        </div>
        <p class="hidden font-bold motion-reduce:block">{{ text('已按系统偏好直接显示全文。', 'Reduced motion is on. The full note appears immediately.') }}</p>
    </div>
</template>
