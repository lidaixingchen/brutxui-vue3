<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Label, RadioGroup, RadioGroupItem, Statistic } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const reportId = useId()
const periods = computed(() => ({
    current: { label: text('本周', 'This week'), sales: '61328.80', posters: 1468, returns: '1.45' },
    previous: { label: text('上周', 'Last week'), sales: '52800.50', posters: 1286, returns: '2.76' },
}))
const period = ref<keyof typeof periods.value>('current')
const current = computed(() => period.value === 'current')
const report = computed(() => periods.value[period.value])
const MONEY_PRECISION = 2
</script>

<template>
    <div class="mx-auto w-full min-w-0 max-w-2xl space-y-4 wrap-anywhere">
        <div class="flex flex-wrap items-center justify-between gap-3">
            <p :id="reportId" class="font-black">{{ text('印刷周报', 'Weekly print report') }}</p>
            <RadioGroup v-model="period" orientation="horizontal" :aria-labelledby="reportId" class="flex flex-wrap gap-x-4 gap-y-2">
                <div v-for="(item, value) in periods" :key="value" class="flex items-center gap-1">
                    <RadioGroupItem :id="`${reportId}-${value}`" :value="value" />
                    <Label :for="`${reportId}-${value}`">{{ item.label }}</Label>
                </div>
            </RadioGroup>
        </div>
        <div class="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,var(--container-3xs)),1fr))] gap-4" aria-live="polite" aria-atomic="true">
            <Statistic
                class="col-span-full"
                variant="subtle"
                size="lg"
                :title="text('实收金额', 'Net sales')"
                :value="report.sales"
                prefix="¥"
                :precision="MONEY_PRECISION"
                :trend="current ? 'up' : undefined"
            />
            <Statistic
                variant="card"
                :title="text('海报印量', 'Posters')"
                :value="report.posters"
                :trend="current ? 'up' : undefined"
            />
            <Statistic
                variant="card"
                :title="text('退货率', 'Return rate')"
                :value="report.returns"
                suffix="%"
                :trend="current ? 'down' : undefined"
            />
        </div>
        <p class="text-sm font-medium text-brutal-muted-foreground">
            {{ current ? text('箭头表示与上周相比的变化方向。', 'Arrows show changes since last week.') : text('上周的数据用作比较基准。', 'Last week is the baseline for comparison.') }}
        </p>
    </div>
</template>
