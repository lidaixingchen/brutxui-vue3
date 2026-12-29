<script setup lang="ts">
import { computed, ref, type ComputedRef } from 'vue'
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import { useChartDemoLocale, type ChartDemoItem } from '@/theme/lib/sketchy-chart-demo'

const { language, text } = useChartDemoLocale()
const currency: ComputedRef<Intl.NumberFormat> = computed((): Intl.NumberFormat =>
    new Intl.NumberFormat(language.value, { style: 'currency', currency: 'CNY' }))
const changes: ComputedRef<ChartDemoItem[]> = computed((): ChartDemoItem[] => [
    { label: text('一月', 'January'), value: -1200 },
    { label: text('二月', 'February'), value: 0 },
    { label: text('三月', 'March'), value: 3200.5 },
])
const donations: ComputedRef<ChartDemoItem[]> = computed((): ChartDemoItem[] => [
    { label: text('教育', 'Education'), value: 1200 },
    { label: text('环境', 'Environment'), value: 600 },
    { label: text('其他', 'Other'), value: 0 },
])
function formatCurrency(value: number): string { return currency.value.format(value) }
const type = ref<'bar' | 'pie'>('bar')
const options = computed(() => [
    { value: 'bar', label: text('净收入', 'Income') },
    { value: 'pie', label: text('捐款', 'Donations') },
] as const)
</script>

<template>
    <div class="w-full min-w-0 space-y-4" v-bind="{ 'data-chart-demo': 'formatting' }">
        <DemoChoices v-model="type" :label="text('报表', 'Report')" :options="options" />
        <SketchyChart
            :title="type === 'bar' ? text('月度净收入', 'Monthly net income') : text('捐款用途', 'Donation allocation')"
            :description="text('人民币元', 'CNY')"
            :type="type" :data="type === 'bar' ? changes : donations" :value-formatter="formatCurrency"
        >
            <template #tooltip="{ label, formattedValue, formattedPercentage }">
                <p class="font-bold">{{ label }}</p>
                <p v-if="type === 'bar'">{{ text('净收入', 'Net income') }} · {{ formattedValue }}</p>
                <p v-else>{{ formattedValue }} · {{ formattedPercentage }}</p>
            </template>
        </SketchyChart>
    </div>
</template>
