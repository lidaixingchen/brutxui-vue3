<script setup lang="ts">
import { computed, nextTick, useId, type DeepReadonly } from 'vue'
import { useLocale } from '@/composables/useLocale'
import { useSelectionOpen } from '@/composables/useSelectionOpen'
import { formatDate } from '@/lib/date'
import { hasDataTableFilterValue, isSameDataTableFilterOption } from '@/lib/data-table-utils'
import type { DataTableColumn, DataTableFilterState, DataTableFilterValue } from '@/types/data-table'
import Input from '../input/Input.vue'
import Button from '../button/Button.vue'
import Checkbox from '../checkbox/Checkbox.vue'
import { SelectRoot, SelectValue } from 'reka-ui'
import SelectTrigger from '../select/SelectTrigger.vue'
import SelectContent from '../select/SelectContent.vue'
import SelectItem from '../select/SelectItem.vue'
import { Filter } from '@lucide/vue'
import Popover from '../popover/Popover.vue'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import PopoverContent from '../popover/PopoverContent.vue'

const props = defineProps<{
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    column: DataTableColumn<any>
    filterState: DeepReadonly<DataTableFilterState>
    headerLabel: string
    loading?: boolean
}>()

const emit = defineEmits<{
    'update:filterState': [state: DataTableFilterState]
}>()

const { t } = useLocale()
const { open } = useSelectionOpen({ disabled: () => props.loading })
const titleId = useId()
const activeId = useId()
const filterTitle = computed(() => t('dataTable.filterTitle', { label: props.headerLabel }))

type ColumnFilterUpdate = DataTableFilterValue | ((current: DeepReadonly<DataTableFilterValue>) => DataTableFilterValue)

interface PendingFilterValue {
    columns: DeepReadonly<DataTableFilterState['columns']>
    columnId: string
    sourceValue: DeepReadonly<DataTableFilterValue>
    value: DataTableFilterValue
}

const filterValue = computed(() => props.filterState.columns?.[props.column.id])
const applied = computed(() => hasDataTableFilterValue(filterValue.value, props.column.filterType))
let pending: PendingFilterValue | undefined

function updateFilterValue(update: ColumnFilterUpdate) {
    const { columns } = props.filterState
    const columnId = props.column.id
    const sourceValue = columns?.[columnId]
    const previous = pending?.columns === columns && pending?.columnId === columnId && pending.sourceValue === sourceValue
        ? pending.value
        : sourceValue
    const next = typeof update === 'function' ? update(previous) : update
    const value = next ?? null

    // 受控父组件在下一次渲染交回 props，同一批编辑使用最近发出的列值。
    const change = { columns, columnId, sourceValue, value }
    pending = change
    emit('update:filterState', { columns: { [columnId]: value } })
    void nextTick(() => {
        if (pending === change) pending = undefined
    })
}

const textVal = computed<string>({
    get() {
        const v = filterValue.value
        // 仅对标量（string/number）归一化：数组/date-range 对象等非标量显示无意义，
        // 回退为空字符串避免输出 '[object Object]' 之类的占位
        return v === undefined || v === null || (typeof v !== 'string' && typeof v !== 'number') ? '' : String(v)
    },
    set(val) {
        updateFilterValue(val === '' ? null : val)
    }
})

const SELECT_ALL_KEY = 'all'

// 选项键保留原始值的类型，并与“全部”使用独立的键。
function getSelectOptionKey(value: string | number): string {
    return `${typeof value}:${value}`
}

const selectOptions = computed(() => (props.column.filterOptions ?? []).map(option => ({
    ...option,
    key: getSelectOptionKey(option.value),
})))

const selectKey = computed(() => {
    const value = filterValue.value
    if (value === undefined || value === null || (Array.isArray(value) && !value.length)) {
        return SELECT_ALL_KEY
    }
    return typeof value === 'number' || typeof value === 'string' ? getSelectOptionKey(value) : ''
})

function handleSelectChange(key: string) {
    if (key === SELECT_ALL_KEY) {
        resetColumnFilter()
        return
    }
    const option = selectOptions.value.find(option => option.key === key)
    if (option) updateFilterValue(option.value)
}

function isMultiSelectChecked(value: string | number): boolean {
    const values = filterValue.value
    return Array.isArray(values) && values.some((option) => isSameDataTableFilterOption(option, value))
}

function toggleMultiSelectOption(value: string | number) {
    updateFilterValue((current) => {
        const values: readonly (string | number)[] = Array.isArray(current) ? current : []
        const next = values.some((option) => isSameDataTableFilterOption(option, value))
            ? values.filter((option) => !isSameDataTableFilterOption(option, value))
            : [...values, value]
        return next.length ? next : null
    })
}

type DateRange = Readonly<Extract<DataTableFilterValue, { start: unknown }>>

function isDateRange(value: DeepReadonly<DataTableFilterValue>): value is DateRange {
    return value !== null && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)
}

const dateRange = computed(() => isDateRange(filterValue.value) ? filterValue.value : undefined)

function formatDateInput(value: DateRange['start'] | undefined): string {
    return value instanceof Date ? formatDate(value, 'YYYY-MM-DD') : value ?? ''
}

function handleDateRangeChange(bound: 'start' | 'end', val: string) {
    updateFilterValue((current) => {
        const range = isDateRange(current) ? current : undefined
        return { start: range?.start ?? null, end: range?.end ?? null, [bound]: val || null }
    })
}

function resetColumnFilter() {
    updateFilterValue(null)
}
</script>

<template>
    <Popover v-model:open="open">
        <PopoverTrigger as-child>
            <!-- 紧凑控件保留细指示 ring-1，与 lib/utils FOCUS_RING_CLASSES 语义一致但不并入常量 -->
            <Button
                :variant="applied ? 'primary' : 'default'"
                size="icon"
                class="h-6 w-6 p-0 border-3 shadow-none focus-visible:ring-1 focus-visible:ring-brutal-ring focus-visible:ring-offset-2 focus-visible:ring-offset-brutal-bg focus-visible:outline-hidden"
                :aria-label="filterTitle"
                :aria-describedby="applied ? activeId : undefined"
                :disabled="loading"
                @click.stop
            >
                <Filter class="h-3 w-3" :class="{ 'fill-current': applied }" aria-hidden="true" />
                <span v-if="applied" :id="activeId" class="sr-only">{{ t('dataTable.filterApplied') }}</span>
            </Button>
        </PopoverTrigger>
        <PopoverContent :aria-labelledby="titleId" class="w-64 p-3 bg-brutal-bg border-3 border-brutal shadow-brutal flex flex-col gap-2 z-popover">
            <div :id="titleId" class="font-bold text-xs text-brutal-fg mb-1">
                {{ filterTitle }}
            </div>
            
            <!-- Text Match -->
            <template v-if="column.filterType === 'text'">
                <Input
                    v-model="textVal"
                    size="sm"
                    :aria-label="filterTitle"
                    :placeholder="t('dataTable.filterSearchPlaceholder')"
                    clearable
                />
            </template>
            
            <!-- Select -->
            <template v-else-if="column.filterType === 'select'">
                <SelectRoot
                    :model-value="selectKey"
                    @update:model-value="handleSelectChange"
                >
                    <SelectTrigger size="sm" class="w-full" :aria-label="filterTitle">
                        <SelectValue :placeholder="t('dataTable.filterAll')" />
                    </SelectTrigger>
                    <SelectContent class="z-dropdown">
                        <SelectItem :value="SELECT_ALL_KEY">{{ t('dataTable.filterAll') }}</SelectItem>
                        <SelectItem
                            v-for="opt in selectOptions"
                            :key="opt.key"
                            :value="opt.key"
                        >
                            {{ opt.label }}
                        </SelectItem>
                    </SelectContent>
                </SelectRoot>
            </template>
            
            <!-- Multi-Select -->
            <template v-else-if="column.filterType === 'multi-select'">
                <div class="flex flex-col gap-1.5 max-h-40 overflow-y-auto border border-brutal p-1.5 bg-brutal-muted/20">
                    <label
                        v-for="opt in selectOptions"
                        :key="opt.key"
                        class="flex items-center gap-2 cursor-pointer text-xs"
                    >
                        <Checkbox
                            :checked="isMultiSelectChecked(opt.value)"
                            size="sm"
                            @update:checked="toggleMultiSelectOption(opt.value)"
                        />
                        <span>{{ opt.label }}</span>
                    </label>
                </div>
            </template>
            
            <!-- Date Range -->
            <template v-else-if="column.filterType === 'date-range'">
                <div class="flex flex-col gap-2">
                    <Input
                        :model-value="formatDateInput(dateRange?.start)"
                        type="date"
                        size="sm"
                        :aria-label="t('dataTable.filterStartDate')"
                        :placeholder="t('dataTable.filterStartDate')"
                        @update:model-value="val => handleDateRangeChange('start', val)"
                    />
                    <span class="text-xs text-center text-brutal-fg/50">{{ t('dataTable.filterTo') }}</span>
                    <Input
                        :model-value="formatDateInput(dateRange?.end)"
                        type="date"
                        size="sm"
                        :aria-label="t('dataTable.filterEndDate')"
                        :placeholder="t('dataTable.filterEndDate')"
                        @update:model-value="val => handleDateRangeChange('end', val)"
                    />
                </div>
            </template>
            
            <div class="flex items-center justify-between border-t border-brutal pt-2 mt-1">
                <Button
                    variant="default"
                    size="sm"
                    class="min-h-7 px-2 py-0.5 text-xs border-3 shadow-none"
                    @click="resetColumnFilter"
                >
                    {{ t('dataTable.filterReset') }}
                </Button>
            </div>
        </PopoverContent>
    </Popover>
</template>
