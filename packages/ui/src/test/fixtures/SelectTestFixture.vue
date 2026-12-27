<script setup lang="ts">
import { ref } from 'vue'
import Select from '@/components/select/Select.vue'

const selectedValue = ref<string | undefined>('')
const options = [
    { label: 'Apple', value: 'apple' },
    { label: 'Banana (Disabled)', value: 'banana', disabled: true },
    { label: 'Cherry', value: 'cherry' },
]

defineExpose({
    selectedValue,
})
</script>

<template>
    <div class="p-8">
        <Select
            id="test-select"
            v-model="selectedValue"
            :options="options"
            placeholder="Choose a fruit"
        />
    </div>
</template>
