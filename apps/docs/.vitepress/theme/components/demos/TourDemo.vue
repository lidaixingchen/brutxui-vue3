<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Button, Tour, type TourStep } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'
import { focusDemoTrigger } from '@/theme/lib/utils'

const { text } = useI18n()
const id = useId()
const tourOpen = ref(false)
const current = ref(0)
const areas = computed(() => [
    {
        id: `${id}-navigation`,
        label: text('导航', 'Navigation'),
        variant: 'primary',
        description: text('导览从导航区开始。选择“下一步”查看操作区。', 'Start here. Select Next for Actions.'),
        placement: 'bottom',
    },
    {
        id: `${id}-actions`,
        label: text('操作区', 'Actions'),
        variant: 'accent',
        description: text('选择“上一步”可回到导航区。', 'Select Previous to revisit Navigation.'),
        placement: 'right',
    },
    {
        id: `${id}-settings`,
        label: text('设置', 'Settings'),
        variant: 'default',
        description: text('选择“结束”关闭导览。点击任一区域可从该步重新开始。', 'Select Finish to end the tour.'),
        placement: 'left',
    },
] as const)
const steps = computed<TourStep[]>(() => areas.value.map(area => ({
    target: `#${area.id}`,
    title: area.label,
    description: area.description,
    placement: area.placement,
})))

function startTour(step: number) {
    current.value = step
    tourOpen.value = true
}
</script>

<template>
    <div class="space-y-6">
        <div class="flex flex-wrap gap-4 p-4 border-2 border-brutal rounded-brutal">
            <Button
                v-for="(area, index) in areas"
                :id="area.id"
                :key="area.id"
                :variant="area.variant"
                size="sm"
                aria-haspopup="dialog"
                class="scroll-mb-2"
                :aria-label="text(`从${area.label}开始导览`, `Start tour at ${area.label}`)"
                @click.capture="focusDemoTrigger"
                @click="startTour(index)"
            >
                {{ area.label }}
            </Button>
        </div>

        <div class="flex justify-center">
            <Button aria-haspopup="dialog" :aria-expanded="tourOpen" @click.capture="focusDemoTrigger" @click="startTour(0)">
                {{ text('开始导览', 'Start tour') }}
            </Button>
        </div>

        <Tour v-model:open="tourOpen" v-model:current="current" :steps="steps" />
    </div>
</template>
