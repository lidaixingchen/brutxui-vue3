<script setup lang="ts">
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useDemoWidths } from '@/theme/lib/demo-widths'
import { Countdown } from 'brutx-ui-vue'

const MILLISECONDS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const MINUTES_PER_HOUR = 60
const HOURS_PER_DAY = 24
const HALF_HOUR_IN_MINUTES = 30
const COUNTDOWN_DURATION_MS = (HOURS_PER_DAY * MINUTES_PER_HOUR + HALF_HOUR_IN_MINUTES)
    * SECONDS_PER_MINUTE
    * MILLISECONDS_PER_SECOND

const targetTime = ref<number | null>(null)
const { availableWidth, unitWidth: compactWidth } = useDemoWidths(
    useTemplateRef('availableWidthProbe'),
    useTemplateRef('compactWidthProbe'),
)
const precisionSize = computed(() => availableWidth.value < compactWidth.value ? 'sm' : 'default')

onMounted(() => {
    targetTime.value = Date.now() + COUNTDOWN_DURATION_MS
})
</script>

<template>
    <div class="relative w-full space-y-6">
        <span
            ref="availableWidthProbe"
            class="pointer-events-none absolute inset-x-0 invisible block overflow-hidden"
            aria-hidden="true"
        >
            <span ref="compactWidthProbe" class="block w-2xs" />
        </span>
        <div
            class="grid w-full gap-4"
            style="grid-template-columns: repeat(auto-fit, minmax(min(100%, var(--container-2xs)), 1fr))"
        >
            <Countdown
                title="发版倒计时"
                :value="targetTime"
                variant="card"
                size="lg"
            />
            <Countdown
                title="精准计时"
                :value="targetTime"
                format="HH:mm:ss.SSS"
                variant="card"
                :size="precisionSize"
            />
        </div>
    </div>
</template>
