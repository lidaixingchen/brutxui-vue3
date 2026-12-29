<script setup lang="ts">
import { computed, onBeforeUnmount, ref, type ComputedRef, type Ref } from 'vue'
import { SketchyChart } from 'brutx-ui-vue/sketchy-chart'
import { Button } from 'brutx-ui-vue/button'
import { useChartDemoLocale, type ChartDemoItem } from '@/theme/lib/sketchy-chart-demo'

type ChartType = 'line' | 'bar' | 'pie'
type Update = 'replace' | 'reorder' | 'type'
type Category = 'a' | 'b' | 'c'
interface SourceItem { category: Category; value: number }
const MILLISECONDS_PER_SECOND = 1000
const UPDATE_DELAY_SECONDS = 3
const UPDATE_DELAY_MS = UPDATE_DELAY_SECONDS * MILLISECONDS_PER_SECOND
const INITIAL_ITEMS: readonly SourceItem[] = [
    { category: 'a', value: 12 }, { category: 'b', value: 24 }, { category: 'c', value: 18 },
]
const REPLACEMENT_ITEMS: readonly SourceItem[] = [
    { category: 'a', value: 18 }, { category: 'b', value: 30 }, { category: 'c', value: 6 },
]
const NEXT_TYPE: Readonly<Record<ChartType, ChartType>> = { line: 'bar', bar: 'pie', pie: 'line' }
const { text } = useChartDemoLocale()
const items: Ref<SourceItem[]> = ref(INITIAL_ITEMS.map((item: SourceItem): SourceItem => ({ ...item })))
const type: Ref<ChartType> = ref('line')
const pending = ref<Update>()
const actions = computed(() => ({
    replace: text('替换数据', 'Replace'),
    reorder: text('倒序', 'Reverse'),
    type: text('切换类型', 'Change type'),
}))
let timer: ReturnType<typeof setTimeout> | undefined
const typeName: ComputedRef<string> = computed((): string => ({
    line: text('折线图', 'Line chart'), bar: text('柱状图', 'Bar chart'), pie: text('饼图', 'Pie chart'),
})[type.value])
const data: ComputedRef<ChartDemoItem[]> = computed((): ChartDemoItem[] => {
    const labels: Record<Category, string> = {
        a: text('类别甲', 'Category A'), b: text('类别乙', 'Category B'), c: text('类别丙', 'Category C'),
    }
    return items.value.map((item: SourceItem): ChartDemoItem => ({ label: labels[item.category], value: item.value }))
})
function cancelUpdate(): void {
    clearTimeout(timer)
    timer = undefined
    pending.value = undefined
}
function schedule(action: Update): void {
    cancelUpdate()
    pending.value = action
    timer = setTimeout(() => {
        if (action === 'replace') items.value = REPLACEMENT_ITEMS.map(item => ({ ...item }))
        if (action === 'reorder') items.value = [...items.value].reverse()
        if (action === 'type') type.value = NEXT_TYPE[type.value]
        timer = undefined
        pending.value = undefined
    }, UPDATE_DELAY_MS)
}
function reset(): void {
    cancelUpdate()
    items.value = INITIAL_ITEMS.map((item: SourceItem): SourceItem => ({ ...item }))
    type.value = 'line'
}
onBeforeUnmount(cancelUpdate)
</script>

<template>
    <div class="w-full space-y-4" v-bind="{ 'data-chart-demo': 'updates' }">
        <div class="flex flex-wrap gap-2">
            <Button
                v-for="(label, action) in actions" :key="action" type="button"
                :variant="pending === action ? 'primary' : 'outline'" @click="schedule(action)"
            >
                {{ label }}
            </Button>
            <Button type="button" variant="outline" @click="reset">{{ text('重置', 'Reset') }}</Button>
        </div>
        <p class="text-sm font-medium wrap-anywhere" role="status">
            <template v-if="pending">{{ actions[pending] }} · {{ text(`${UPDATE_DELAY_SECONDS} 秒后执行，可按 End 先读末项`, `In ${UPDATE_DELAY_SECONDS} seconds. Press End on the slider to read the last item.`) }}</template>
            <template v-else>{{ typeName }} · {{ text(`选择操作，${UPDATE_DELAY_SECONDS} 秒后更新`, `Choose an action to update in ${UPDATE_DELAY_SECONDS} seconds.`) }}</template>
        </p>
        <SketchyChart
            :title="text('分类统计', 'Category totals')"
            :description="text('交易笔数', 'Transactions')"
            :type="type" :data="data"
        />
    </div>
</template>
