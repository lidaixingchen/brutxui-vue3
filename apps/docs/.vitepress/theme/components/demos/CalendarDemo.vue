<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ComponentProps } from 'brutx-ui-vue'
import { Calendar } from 'brutx-ui-vue/calendar'
import { useI18n } from '@/theme/lib/i18n'

type CalendarValue = ComponentProps<typeof Calendar>['modelValue']

const { lang, text } = useI18n()
const selectedDate = ref<CalendarValue>(null)
const rangeDate = ref<CalendarValue>(null)
const events = computed(() => [
    { date: new Date(), title: text('设计评审', 'Design review') },
])
</script>

<template>
    <div class="w-full min-w-0 space-y-8 wrap-anywhere">
        <section class="grid min-w-0 grid-cols-1 justify-items-center gap-2">
            <h3 class="w-full text-sm font-black">{{ text('日程标记', 'Event markers') }}</h3>
            <Calendar :locale="lang" :events="events" />
            <p class="text-xs font-bold">{{ text('今天的日程', 'Today') }} · {{ events[0].title }}</p>
        </section>

        <section class="grid min-w-0 grid-cols-1 justify-items-center gap-2">
            <h3 class="w-full text-sm font-black">{{ text('选择日期', 'Single date') }}</h3>
            <Calendar v-model="selectedDate" :locale="lang" />
            <p role="status" class="text-xs font-bold">
                {{ selectedDate instanceof Date ? selectedDate.toLocaleDateString(lang) : text('未选择日期', 'No date selected') }}
            </p>
        </section>

        <section class="grid min-w-0 grid-cols-1 justify-items-center gap-2">
            <h3 class="w-full text-sm font-black">{{ text('选择日期范围', 'Date range') }}</h3>
            <Calendar v-model="rangeDate" :locale="lang" is-range />
            <p role="status" class="text-xs font-bold">
                <template v-if="Array.isArray(rangeDate) && rangeDate.length === 2">
                    {{ rangeDate[0].toLocaleDateString(lang) }} — {{ rangeDate[1].toLocaleDateString(lang) }}
                </template>
                <template v-else>{{ text('先选择开始日期，再选择结束日期。', 'Choose a start date, then an end date.') }}</template>
            </p>
        </section>

        <section class="grid min-w-0 grid-cols-1 justify-items-center gap-2">
            <h3 class="w-full text-sm font-black">{{ text('禁用状态', 'Disabled') }}</h3>
            <Calendar :locale="lang" disabled />
        </section>
    </div>
</template>
