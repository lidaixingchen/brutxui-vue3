<script setup lang="ts">
import { computed, ref } from 'vue'
import { Play, RotateCcw } from '@lucide/vue'
import { Button, Countdown, Progress, Switch, formatCountdown } from 'brutx-ui-vue'
import DemoField from '@/theme/components/DemoField.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const MILLISECONDS_PER_SECOND = 1000
const EXPOSURE_MS = 5 * MILLISECONDS_PER_SECOND
const deadline = ref<number | null>(null)
const remaining = ref(EXPOSURE_MS)
const precise = ref(false)
const format = computed(() => precise.value ? 'mm:ss.SSS' : 'mm:ss')
const active = computed(() => deadline.value !== null && remaining.value > 0)
const complete = computed(() => remaining.value === 0)
const status = computed(() => {
    if (active.value) return text('曝光中', 'Exposing')
    return complete.value ? text('已完成', 'Complete') : text('准备就绪', 'Ready')
})

function toggleTimer() {
    deadline.value = active.value ? null : Date.now() + EXPOSURE_MS
    remaining.value = EXPOSURE_MS
}
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-lg space-y-5 wrap-anywhere">
        <div class="rounded-brutal border-3 border-brutal bg-brutal-bg shadow-brutal">
            <div
                class="flex flex-wrap items-center justify-between gap-2 border-b-3 border-brutal p-3 font-black"
                :class="complete ? 'bg-brutal-success text-brutal-success-foreground' : 'bg-brutal-accent text-brutal-accent-foreground'"
            >
                <span>{{ text('印版曝光', 'Screen exposure') }}</span>
                <span class="text-sm">{{ status }}</span>
            </div>
            <div class="grid min-w-0 grid-cols-1 gap-4 p-4">
                <Countdown
                    :value="deadline"
                    :placeholder="formatCountdown(EXPOSURE_MS, format)"
                    :format="format"
                    :title="text('剩余时间', 'Time left')"
                    size="lg"
                    @change="remaining = $event"
                    @finish="remaining = 0"
                />
                <Progress
                    pattern="segmented"
                    :aria-label="text('曝光进度', 'Exposure progress')"
                    :max="EXPOSURE_MS"
                    :model-value="EXPOSURE_MS - remaining"
                    :variant="complete ? 'success' : 'default'"
                />
            </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-4">
            <Button @click="toggleTimer">
                <RotateCcw v-if="active || complete" aria-hidden="true" />
                <Play v-else aria-hidden="true" />
                {{ active ? text('重置', 'Reset') : complete ? text('再来一次', 'Run again') : text('开始', 'Start') }}
            </Button>
            <DemoField v-slot="{ id }" inline :label="text('毫秒', 'Milliseconds')">
                <Switch :id="id" v-model="precise" size="sm" />
            </DemoField>
        </div>
    </div>
</template>
