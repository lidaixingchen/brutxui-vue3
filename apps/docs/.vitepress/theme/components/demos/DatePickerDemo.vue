<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Button } from 'brutx-ui-vue'
import {
    type DateRange,
    DatePicker,
    DatePickerRange,
    DateTimePicker,
    TimePicker,
    WeekPicker,
    MonthPicker,
    YearPicker,
} from 'brutx-ui-vue/date-picker'
import { useI18n } from '@/theme/lib/i18n'

const { lang, text } = useI18n()
const id = useId()
const DAYS_PER_WEEK = 7

const date = ref<Date | null>(null)
const dateRange = ref<DateRange | null>(null)
const dateTime = ref<Date | null>(null)
const time = ref<Date | null>(null)
const week = ref<Date | null>(null)
const month = ref<Date | null>(null)
const year = ref<Date | null>(null)

const programmableDate = ref<Date | null>(null)
const pickerRef = ref<InstanceType<typeof DatePicker> | null>(null)

const shortcuts = computed(() => [
    { label: text('今天', 'Today'), value: () => new Date() },
    {
        label: text('一周后', 'In a week'),
        value: () => {
            const nextWeek = new Date()
            nextWeek.setDate(nextWeek.getDate() + DAYS_PER_WEEK)
            return nextWeek
        },
    },
])

function setPanelOpen(open: boolean) {
    if (pickerRef.value) pickerRef.value.open = open
}
</script>

<template>
    <div class="w-full min-w-0 space-y-6">
        <div class="space-y-2">
            <p :id="`${id}-date`" class="text-sm font-bold tracking-wide">{{ text('单日选择', 'Single date') }}</p>
            <div class="flex flex-wrap items-center gap-3">
                <DatePicker v-model="date" :aria-labelledby="`${id}-date`" :shortcuts="shortcuts" clearable />
                <span class="text-xs font-bold text-brutal-muted-foreground" role="status">
                    {{ date ? date.toLocaleDateString(lang) : text('未选择', 'No date selected') }}
                </span>
            </div>
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide text-balance">{{ text('日期范围', 'Date range') }}</p>
            <DatePickerRange v-model="dateRange" />
        </div>

        <div class="space-y-2">
            <p :id="`${id}-datetime`" class="text-sm font-bold tracking-wide">{{ text('日期和时间', 'Date and time') }}</p>
            <DateTimePicker v-model="dateTime" :aria-labelledby="`${id}-datetime`" show-seconds />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('时间', 'Time') }}</p>
            <TimePicker v-model="time" show-seconds />
        </div>

        <div class="space-y-2">
            <p class="text-sm font-bold tracking-wide">{{ text('按周选择', 'Week') }}</p>
            <WeekPicker v-model="week" :week-starts-on="1" />
        </div>

        <div class="flex flex-wrap gap-6">
            <div class="min-w-0 flex-auto space-y-2">
                <p class="text-sm font-bold tracking-wide">{{ text('按月选择', 'Month picker') }}</p>
                <MonthPicker v-model="month" :placeholder="text('选择月份', 'Month')" />
            </div>
            <div class="min-w-0 flex-auto space-y-2">
                <p class="text-sm font-bold tracking-wide">{{ text('按年选择', 'Year picker') }}</p>
                <YearPicker v-model="year" />
            </div>
        </div>

        <div class="@container space-y-2">
            <p :id="`${id}-external`" class="text-sm font-bold tracking-wide">{{ text('外部控制的日期', 'Date with external controls') }}</p>
            <p class="text-xs leading-relaxed text-brutal-muted-foreground">
                {{ text('用', 'Use') }}
                <span class="font-mono font-black">pickerRef.open</span>
                {{ text('从选择器外打开或关闭日历。', 'to open or close the calendar from outside the picker.') }}
            </p>
            <div class="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <DatePicker
                    ref="pickerRef"
                    v-model="programmableDate"
                    :aria-labelledby="`${id}-external`"
                    :placeholder="text('日期', 'Date')"
                    clearable
                    class="h-full gap-x-0.5 @xs:gap-x-1"
                />
                <div class="grid gap-2 @sm:grid-cols-2">
                    <Button variant="primary" size="sm" class="px-1 @xs:px-2" :disabled="pickerRef?.open" aria-haspopup="dialog" @click="setPanelOpen(true)">
                        {{ text('打开', 'Open') }}
                    </Button>
                    <Button variant="outline" size="sm" class="px-1 @xs:px-2" :disabled="!pickerRef?.open" @click="setPanelOpen(false)">
                        {{ text('关闭', 'Close') }}
                    </Button>
                </div>
            </div>
        </div>
    </div>
</template>
