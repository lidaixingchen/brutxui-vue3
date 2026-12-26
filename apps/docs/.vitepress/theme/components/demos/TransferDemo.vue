<script setup lang="ts">
import { computed, ref } from 'vue'
import { Transfer, type TransferDataItem } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const OPTION_COUNT = 15
const DISABLED_INTERVAL = 4
const data = computed(() => Array.from({ length: OPTION_COUNT }, (_, index): TransferDataItem => {
    const key = index + 1
    return {
        key,
        label: text(`备选项 ${key}`, `Option ${key}`),
        disabled: key % DISABLED_INTERVAL === 0,
    }
}))

const basic = ref<(string | number)[]>([1, 4])
const filtered = ref<(string | number)[]>([2])
const custom = ref<(string | number)[]>([])
</script>

<template>
    <div class="flex w-full min-w-0 max-w-4xl flex-col gap-8 wrap-anywhere">
        <div>
            <h3 class="mb-4 text-lg font-bold">{{ text('基础用法', 'Basic transfer') }}</h3>
            <Transfer v-model="basic" :data="data" />
        </div>

        <div>
            <h3 class="mb-4 text-lg font-bold">{{ text('搜索过滤', 'Search and filter') }}</h3>
            <Transfer v-model="filtered" :data="data" filterable />
        </div>

        <div>
            <h3 class="mb-4 text-lg font-bold">{{ text('自定义标题和按钮文字', 'Custom titles and buttons') }}</h3>
            <Transfer
                v-model="custom"
                :data="data"
                :titles="[text('可选择项', 'Available'), text('已选择项', 'Selected')]"
                :button-texts="[text('移回', 'Return'), text('添加', 'Add')]"
            />
        </div>
    </div>
</template>
