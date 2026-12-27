<script setup lang="ts">
import { computed, ref } from 'vue'
import { Badge, Button, Counter, Switch } from 'brutx-ui-vue'
import { Play, RotateCcw, Square } from '@lucide/vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const START_COUNT = 8600
const TARGET_COUNT = 12800
const PRINT_DURATION_MS = 3200
const counter = ref<InstanceType<typeof Counter>>()
const grouped = ref(true)
const target = computed(() => TARGET_COUNT.toLocaleString(text('zh-CN', 'en-US'), { useGrouping: grouped.value }))
const phase = ref<'ready' | 'running' | 'stopped' | 'done'>('ready')
const running = computed(() => phase.value === 'running')
const status = computed(() => ({
    ready: text('待开始', 'Ready'),
    running: text('印刷中', 'Printing'),
    stopped: text('已停止', 'Stopped'),
    done: text('已印完', 'Complete'),
})[phase.value])

function togglePlayback() {
    if (running.value) {
        counter.value?.stop()
        phase.value = 'stopped'
    } else {
        phase.value = 'running'
        counter.value?.play()
    }
}
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-lg space-y-5 wrap-anywhere">
        <div class="space-y-4 rounded-brutal border-3 border-brutal bg-brutal-bg p-4 shadow-brutal">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-black">{{ text('海报印量', 'Posters printed') }}</p>
                <Badge size="sm" :variant="phase === 'done' ? 'success' : 'accent'">{{ status }}</Badge>
            </div>
            <Counter
                ref="counter"
                :from="START_COUNT"
                :to="TARGET_COUNT"
                :auto-start="false"
                :separator="grouped ? ',' : ''"
                :duration="PRINT_DURATION_MS"
                size="xl"
                easing="linear"
                @complete="phase = 'done'"
            />
            <p class="border-t-2 border-dashed border-brutal pt-3 text-sm font-bold">
                {{ text('目标', 'Target') }} · {{ target }}
            </p>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-4">
            <Button @click="togglePlayback">
                <Square v-if="running" aria-hidden="true" />
                <Play v-else-if="phase === 'ready'" aria-hidden="true" />
                <RotateCcw v-else aria-hidden="true" />
                {{ running ? text('停止', 'Stop') : phase === 'ready' ? text('开始', 'Start') : text('重播', 'Replay') }}
            </Button>
            <DemoField v-slot="{ id }" inline :label="text('千位分组', 'Group digits')">
                <Switch :id="id" v-model="grouped" size="sm" />
            </DemoField>
        </div>
    </div>
</template>
