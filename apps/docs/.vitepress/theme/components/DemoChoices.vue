<script setup lang="ts" generic="Value extends string">
import { useId } from 'vue'
import { Label, RadioGroup, RadioGroupItem } from 'brutx-ui-vue'
import type { DemoChoice } from '@/theme/lib/demo-choices'

const props = defineProps<{
    label: string
    options: readonly DemoChoice<Value>[]
    labelPlacement?: 'inline' | 'above' | 'hidden'
}>()
const selected = defineModel<Value>({ required: true })
const groupId = useId()

function select(value: string) {
    const option = props.options.find(item => item.value === value)
    if (option) selected.value = option.value
}
</script>

<template>
    <div
        class="min-w-0 wrap-anywhere"
        :class="labelPlacement === 'above' ? 'space-y-1' : 'flex flex-wrap items-center gap-x-5 gap-y-2'"
    >
        <p
            :id="groupId"
            :class="{
                'sr-only': labelPlacement === 'hidden',
                'text-sm font-bold': labelPlacement === 'above',
                'font-black': !labelPlacement || labelPlacement === 'inline',
            }"
        >
            {{ label }}
        </p>
        <RadioGroup
            :model-value="selected"
            orientation="horizontal"
            :aria-labelledby="groupId"
            :class="labelPlacement === 'above' ? 'min-w-0 gap-x-3' : 'min-w-0 gap-x-4'"
            @update:model-value="select"
        >
            <div v-for="option in options" :key="option.value" class="flex min-w-0 items-center gap-1">
                <RadioGroupItem :id="`${groupId}-${option.value}`" :value="option.value" />
                <Label :for="`${groupId}-${option.value}`">{{ option.label }}</Label>
            </div>
        </RadioGroup>
    </div>
</template>
