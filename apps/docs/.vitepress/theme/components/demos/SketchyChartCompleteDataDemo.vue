<script setup lang="ts">
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'
import { Switch } from 'brutx-ui-vue/switch'
import DemoField from '@/theme/components/DemoField.vue'
import { useChartDemoLocale, type ChartDemoItem } from '@/theme/lib/sketchy-chart-demo'

const { text } = useChartDemoLocale()
const CATEGORY_COUNT: number = 31
const DAILY_CHANGES: readonly number[] = [12, -8, 0, 16, -4, 9, 3]
const isStatic: Ref<boolean> = ref(false)
const data: ComputedRef<ChartDemoItem[]> = computed((): ChartDemoItem[] =>
    Array.from({ length: CATEGORY_COUNT }, (_: unknown, index: number): ChartDemoItem => ({
        label: text(`第 ${index + 1} 天`, `Day ${index + 1}`),
        value: DAILY_CHANGES[index % DAILY_CHANGES.length]!,
    })))
</script>

<template>
    <div class="w-full space-y-4" v-bind="{ 'data-chart-demo': 'complete' }">
        <DemoField v-slot="{ id }" inline :label="text('静态图形', 'Static chart')">
            <Switch :id="id" v-model="isStatic" />
        </DemoField>
        <SketchyChart
            :title="text('31 天净变化', 'Net change over 31 days')"
            :description="text('交易笔数', 'Transactions')"
            type="bar" :data="data" :interactive="!isStatic"
        />
    </div>
</template>
