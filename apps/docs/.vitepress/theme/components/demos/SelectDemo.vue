<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { Label, Select } from 'brutx-ui-vue'
import { useI18n } from '@/theme/lib/i18n'

const { text } = useI18n()
const id = useId()
const fruit = ref<string>()
const options = computed(() => [
    { label: text('苹果', 'Apple'), value: 'apple' },
    { label: text('香蕉', 'Banana'), value: 'banana' },
    { label: text('樱桃（售罄）', 'Cherry (sold out)'), value: 'cherry', disabled: true },
    { label: text('葡萄', 'Grape'), value: 'grape' },
])
</script>

<template>
    <div class="grid w-full min-w-0 max-w-sm gap-2">
        <Label :for="id">{{ text('水果', 'Fruit') }}</Label>
        <Select
            :id="id"
            v-model="fruit"
            :placeholder="text('请选择水果', 'Choose a fruit')"
            :options="options"
            clearable
        />
    </div>
</template>
