<script setup lang="ts" generic="Value extends string">
import { useId } from 'vue'
import { Label, RadioGroup, RadioGroupItem } from 'brutx-ui-vue'

defineProps<{
    label: string
    options: readonly { value: Value, label: string }[]
}>()
const selected = defineModel<Value>({ required: true })
const groupId = useId()
</script>

<template>
    <div class="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-2 wrap-anywhere">
        <p :id="groupId" class="font-black">{{ label }}</p>
        <RadioGroup v-model="selected" orientation="horizontal" :aria-labelledby="groupId" class="flex min-w-0 flex-wrap gap-x-4 gap-y-2">
            <div v-for="option in options" :key="option.value" class="flex min-w-0 items-center gap-1">
                <RadioGroupItem :id="`${groupId}-${option.value}`" :value="option.value" />
                <Label :for="`${groupId}-${option.value}`">{{ option.label }}</Label>
            </div>
        </RadioGroup>
    </div>
</template>
