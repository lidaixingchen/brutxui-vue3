<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue'
import { Button, TooltipContent, TooltipProvider } from 'brutx-ui-vue'
import { TooltipRoot as Tooltip, TooltipTrigger } from 'reka-ui'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const immediateDelay = 0
const defaultDelay = 400
const longDelay = 1500
const examples = computed(() => [
    { id: 'instant', delay: immediateDelay, variant: 'default', label: text('立即显示', 'Instant') },
    { id: 'default', delay: undefined, variant: 'secondary', label: text('默认延迟', 'Default') },
    { id: 'slow', delay: longDelay, variant: 'outline', label: text('长延迟', 'Slow') },
] as const)

type ExampleId = typeof examples.value[number]['id']
const active = ref<ExampleId>()
const buttons = useTemplateRef('buttons')

function setOpen(id: ExampleId, open: boolean) {
    if (open) active.value = id
    else if (active.value === id) active.value = undefined
}
</script>

<template>
    <div class="w-full min-w-0 space-y-4">
        <p class="text-center text-sm font-bold">
            {{ text('悬停对比延迟，聚焦立即显示。触屏可点按开关。', 'Hover to compare delays. Focus to show instantly, or tap to toggle.') }}
        </p>
        <div ref="buttons" class="flex flex-wrap items-center justify-center gap-4">
            <TooltipProvider v-for="item in examples" :key="item.id" :delay-duration="item.delay">
                <Tooltip
                    :open="active === item.id"
                    :disable-closing-trigger="active === item.id"
                    @update:open="setOpen(item.id, $event)"
                >
                    <TooltipTrigger as-child :reference="item.id === 'default' ? buttons ?? undefined : undefined">
                        <Button
                            :variant="item.variant"
                            :pressed="active === item.id"
                            @click="setOpen(item.id, active !== item.id)"
                        >
                            {{ item.label }}
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent :side="item.id === 'slow' ? 'bottom' : 'top'">
                        {{ text('悬停延迟', 'Hover delay') }} {{ item.delay ?? defaultDelay }} ms
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        </div>
    </div>
</template>
