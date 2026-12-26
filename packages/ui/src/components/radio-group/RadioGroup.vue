<script setup lang="ts">
import { computed } from 'vue'
import { RadioGroupRoot } from 'reka-ui'
import { NativeFormFields } from '@/lib/native-form-fields'
import { cn } from '@/lib/utils'
import { focusNativeFormControl, isRekaProxyFocus } from '@/lib/native-form-focus'

interface RadioGroupProps {
    modelValue?: string
    name?: string
    required?: boolean
    disabled?: boolean
    orientation?: 'horizontal' | 'vertical'
    class?: string
    /** 无障碍标签 */
    ariaLabel?: string
}

const props = defineProps<RadioGroupProps>()
const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const classes = computed(() => cn(
    'flex gap-2',
    props.orientation === 'horizontal'
        ? 'flex-row flex-wrap items-center'
        : 'flex-col',
    props.class,
))
function onProxyFocus(event: FocusEvent) {
    if (!isRekaProxyFocus(event)) return
    const root = event.currentTarget
    const option = root.querySelector<HTMLElement>('[role="radio"]:not(:disabled):not([data-disabled])')
    focusNativeFormControl(event.target, option ?? root)
}
</script>

<template>
    <RadioGroupRoot
        v-slot="{ modelValue: selection }"
        :model-value="modelValue"
        :required="required"
        :disabled="disabled"
        :orientation="orientation"
        :aria-label="ariaLabel"
        :class="classes"
        @focus.capture="onProxyFocus"
        @update:model-value="(val) => { if (typeof val === 'string') emit('update:modelValue', val) }"
    >
        <slot />
        <NativeFormFields
            v-if="name"
            :name="name"
            :value="selection"
            :form="$attrs.form"
            :required="required"
            :disabled="disabled"
        />
    </RadioGroupRoot>
</template>
