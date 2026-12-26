<script setup lang="ts">
import { ref, useId } from 'vue'
import { Slider } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()

const value = ref([60])
const rangeMax = 200
const rangeStep = 10
const rangedValue = ref([rangeStep * 2])
const disabledValue = ref([50])
const variantValue = ref([50])
const verticalValue = ref([50])
const marksValue = ref([50])
const tooltipValue = ref([50])

const basicLabelId = useId()
const rangeLabelId = useId()
const variantLabelId = useId()
const disabledLabelId = useId()
const verticalLabelId = useId()
const marksLabelId = useId()
const tooltipLabelId = useId()
</script>

<template>
    <div class="flex w-full min-w-0 max-w-sm flex-col gap-8 wrap-anywhere">
        <div class="space-y-2">
            <p :id="basicLabelId" class="text-sm font-bold">{{ text('基础用法', 'Basic slider') }}</p>
            <Slider v-model="value" :aria-labelledby="basicLabelId" />
            <p class="text-sm font-bold text-brutal-muted-foreground">
                {{ text('当前值', 'Value') }} {{ value[0] }}
            </p>
        </div>

        <div class="space-y-2">
            <p :id="rangeLabelId" class="text-sm font-bold">{{ text('自定义范围', 'Custom range') }} (0–{{ rangeMax }}, {{ text('步长', 'step') }} {{ rangeStep }})</p>
            <Slider v-model="rangedValue" :max="rangeMax" :step="rangeStep" :aria-labelledby="rangeLabelId" />
            <p class="text-sm font-bold text-brutal-muted-foreground">
                {{ text('当前值', 'Value') }} {{ rangedValue[0] }}
            </p>
        </div>

        <div class="space-y-2">
            <p :id="variantLabelId" class="text-sm font-bold">{{ text('主要主题色', 'Primary color') }}</p>
            <Slider v-model="variantValue" variant="primary" :aria-labelledby="variantLabelId" />
            <p class="text-sm font-bold text-brutal-muted-foreground">
                {{ text('当前值', 'Value') }} {{ variantValue[0] }}
            </p>
        </div>

        <div class="space-y-2">
            <p :id="disabledLabelId" class="text-sm font-bold">{{ text('禁用状态', 'Disabled') }}</p>
            <Slider v-model="disabledValue" :aria-labelledby="disabledLabelId" disabled />
        </div>

        <div class="space-y-2">
            <p :id="verticalLabelId" class="text-sm font-bold tracking-wide">{{ text('垂直方向', 'Vertical') }}</p>
            <div class="h-48">
                <Slider v-model="verticalValue" orientation="vertical" :aria-labelledby="verticalLabelId" />
            </div>
            <p class="text-sm font-bold text-brutal-muted-foreground">
                {{ text('当前值', 'Value') }} {{ verticalValue[0] }}
            </p>
        </div>

        <div class="space-y-2">
            <p :id="marksLabelId" class="text-sm font-bold tracking-wide">{{ text('刻度标记', 'Tick marks') }}</p>
            <Slider v-model="marksValue" :marks="[0, 25, 50, 75, 100]" :aria-labelledby="marksLabelId" />
            <p class="text-sm font-bold text-brutal-muted-foreground">
                {{ text('当前值', 'Value') }} {{ marksValue[0] }}
            </p>
        </div>

        <div class="space-y-2">
            <p :id="tooltipLabelId" class="text-sm font-bold tracking-wide">{{ text('数值提示', 'Value tooltip') }}</p>
            <Slider v-model="tooltipValue" :aria-labelledby="tooltipLabelId" show-tooltip />
            <p class="text-sm font-bold text-brutal-muted-foreground">
                {{ text('当前值', 'Value') }} {{ tooltipValue[0] }}
            </p>
        </div>
    </div>
</template>
