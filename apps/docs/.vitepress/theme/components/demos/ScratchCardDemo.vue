<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Button, Progress, ScratchCard } from 'brutx-ui-vue'
import { RotateCcw, Ticket } from '@lucide/vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const threshold = 35
const full = 100
const brush = ref<'fine' | 'wide'>('wide')
const radii = { fine: 12, wide: 30 }
const brushes = computed(() => [
    { value: 'fine', label: text('细', 'Fine') },
    { value: 'wide', label: text('粗', 'Wide') },
] as const)
const hint = useId()
const card = ref<InstanceType<typeof ScratchCard>>()
const progress = ref(0)
const revealed = computed(() => card.value?.isRevealed ?? false)
const percent = computed(() => revealed.value ? full : progress.value)
function reset() {
    card.value?.reset()
    progress.value = 0
}
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-md grid-cols-1 gap-4 wrap-anywhere">
        <p :id="hint" class="font-bold">
            {{ text(`刮开 ${threshold}% 即可揭晓，也可以直接点击下方按钮。`, `Scratch ${threshold}% to reveal the prize, or use the button below.`) }}
        </p>
        <ScratchCard
            ref="card" class="shadow-brutal" :aria-label="text('市集礼券', 'Market voucher')" :aria-describedby="hint"
            :percentage="threshold" :brush-radius="radii[brush]" @progress="progress = $event"
        >
            <div class="flex min-h-40 flex-col items-center justify-center gap-2 bg-brutal-accent p-4 text-center text-brutal-accent-foreground">
                <Ticket aria-hidden="true" class="size-9" />
                <p class="text-2xl font-black leading-tight">{{ text('海报兑换券', 'Free poster') }}</p>
                <p class="text-sm font-bold">{{ text('任选一张 A3 海报', 'Pick any A3 print') }}</p>
            </div>
        </ScratchCard>
        <div class="grid min-w-0 grid-cols-1 gap-2">
            <div class="flex flex-wrap items-center justify-between gap-2 font-bold">
                <p>{{ text('刮开面积', 'Revealed area') }}</p>
                <span class="font-mono tabular-nums">{{ percent }}%</span>
            </div>
            <Progress :model-value="percent" :aria-label="text('刮开面积', 'Revealed area')" size="sm" />
        </div>
        <DemoChoices v-model="brush" :label="text('笔刷', 'Brush')" :options="brushes" />
        <Button class="justify-self-start" @click="revealed ? reset() : card?.revealAll()">
            <component :is="revealed ? RotateCcw : Ticket" class="size-4" aria-hidden="true" />
            {{ revealed ? text('再刮一次', 'Try again') : text('直接揭晓', 'Reveal prize') }}
        </Button>
    </div>
</template>
