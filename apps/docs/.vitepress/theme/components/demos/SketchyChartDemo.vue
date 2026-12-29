<script setup lang="ts">
import { computed, ref, type ComputedRef } from 'vue'
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'
import DemoChoices from '@/theme/components/DemoChoices.vue'
import { useChartDemoLocale, type ChartDemoItem } from '@/theme/lib/sketchy-chart-demo'

const { text } = useChartDemoLocale()
const lineData: ComputedRef<ChartDemoItem[]> = computed((): ChartDemoItem[] => [
    { label: text('一月', 'January'), value: 30 },
    { label: text('二月', 'February'), value: -15 },
    { label: text('三月', 'March'), value: 45 },
    { label: text('四月', 'April'), value: 80 },
    { label: text('五月', 'May'), value: 0 },
    { label: text('六月', 'June'), value: 90 },
])

const barData: ComputedRef<ChartDemoItem[]> = computed((): ChartDemoItem[] => [
    { label: text('北区', 'North'), value: 18 },
    { label: text('南区', 'South'), value: -12 },
    { label: text('东区', 'East'), value: 0 },
    { label: text('西区', 'West'), value: 9 },
])

const pieData: ComputedRef<ChartDemoItem[]> = computed((): ChartDemoItem[] => [
    { label: text('桌面端', 'Desktop'), value: 45 },
    { label: text('移动端', 'Mobile'), value: 35 },
    { label: text('平板', 'Tablet'), value: 15 },
    { label: text('其他', 'Other'), value: 5 },
])

const type = ref<'line' | 'bar' | 'pie'>('line')
const options = computed(() => [
    { value: 'line', label: text('折线图', 'Line') },
    { value: 'bar', label: text('柱状图', 'Bar') },
    { value: 'pie', label: text('饼图', 'Pie') },
] as const)
const chart = computed(() => ({
    line: { title: text('月度净变化', 'Monthly change'), description: text('万元', 'CNY 10,000'), data: lineData.value },
    bar: { title: text('各区订单净变化', 'Orders by region'), description: text('笔', 'Orders'), data: barData.value },
    pie: { title: text('设备访问占比', 'Device share'), description: text('访问次数', 'Visits'), data: pieData.value },
})[type.value])
</script>

<template>
    <div class="w-full min-w-0 space-y-4" v-bind="{ 'data-chart-demo': 'types' }">
        <DemoChoices v-model="type" :label="text('图表类型', 'Chart type')" :options="options" />
        <SketchyChart v-bind="chart" :type="type" />
    </div>
</template>
