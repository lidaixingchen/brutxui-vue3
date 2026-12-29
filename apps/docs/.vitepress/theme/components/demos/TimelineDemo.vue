<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Timeline, TimelineConnector, TimelineContent, TimelineDot, TimelineItem, TimelineSeparator } from 'brutx-ui-vue'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import { demoChoices } from '@/theme/lib/demo-choices'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const heading = useId()
const hint = useId()
const layouts = computed(() => ({
    vertical: text('纵排', 'Vertical'),
    alternate: text('交替', 'Alternate'),
    horizontal: text('横排', 'Horizontal'),
}))
const layoutOptions = computed(() => demoChoices(layouts.value))
const layout = ref<keyof typeof layouts.value>('alternate')
const horizontal = computed(() => layout.value === 'horizontal')
const events = computed(() => [
    { at: '09:00', title: text('收到原稿', 'Artwork received'), variant: 'default', shape: 'circle' },
    { at: '09:15', title: text('调好油墨', 'Inks mixed'), variant: 'secondary', shape: 'square' },
    { at: '09:30', title: text('套色偏移', 'Layers shifted'), variant: 'danger', shape: 'diamond' },
    { at: '09:40', title: text('重新对版', 'Screens realigned'), variant: 'primary', shape: 'square' },
    { at: '09:50', title: text('校样通过', 'Proof approved'), variant: 'accent', shape: 'circle' },
    { at: '10:00', title: text('正在印刷', 'Printing in progress'), variant: 'success', shape: 'circle' },
] as const)
const current = computed(() => events.value.at(-1))
</script>

<template>
    <div class="mx-auto grid w-full min-w-0 max-w-3xl grid-cols-1 gap-4 wrap-anywhere">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b-3 border-brutal pb-3">
            <h3 :id="heading" class="text-lg font-black">{{ text('海报印刷日志', 'Poster print log') }}</h3>
            <DemoChoices v-model="layout" :options="layoutOptions" :label="text('排列方式', 'Layout')" label-placement="hidden" />
        </div>
        <p :id="hint" class="text-sm font-bold" aria-live="polite">
            <template v-if="horizontal">{{ text('横向滑动，或按 Tab 进入列表后使用左右方向键。', 'Swipe sideways, or Tab to the list and use the left and right arrow keys.') }}</template>
            <template v-else-if="layout === 'alternate'">{{ text('宽栏两侧交替，窄栏自动排成一列。', 'Entries alternate on wide panels and stack in narrow ones.') }}</template>
            <template v-else>{{ text('从上到下按时间阅读，最后一项是当前进度。', 'Read from top to bottom. The last entry shows the current step.') }}</template>
        </p>
        <Timeline
            :aria-labelledby="heading"
            :aria-describedby="hint"
            :orientation="horizontal ? 'horizontal' : 'vertical'"
            :alternate="layout === 'alternate'"
        >
            <TimelineItem
                v-for="(event, index) in events"
                :key="event.at"
                :aria-current="event === current ? 'step' : undefined"
            >
                <TimelineSeparator>
                    <TimelineDot :variant="event.variant" :shape="event.shape" :led="event === current">
                        {{ index + 1 }}
                    </TimelineDot>
                    <TimelineConnector v-if="event !== current" />
                </TimelineSeparator>
                <TimelineContent :class="horizontal ? 'text-center' : undefined">
                    <time class="font-mono text-sm font-bold tabular-nums" :datetime="event.at">{{ event.at }}</time>
                    <p class="mt-1 text-balance text-base font-black">{{ event.title }}</p>
                </TimelineContent>
            </TimelineItem>
        </Timeline>
    </div>
</template>
