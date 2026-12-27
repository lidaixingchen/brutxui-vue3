<script setup lang="ts">
import { computed } from 'vue'
import { RadioGroupRoot } from 'reka-ui'
import { NativeFormFields, nativeFormId } from '@/lib/native-form-fields'
import { cn } from '@/lib/utils'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import type { FormControlAttributes } from '@/lib/field-attributes'
import { focusNativeFormControl, isRekaProxyFocus } from '@/lib/native-form-focus'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'

interface RadioGroupProps extends /* @vue-ignore */ FormControlAttributes {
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

let pendingArrow: KeyboardEvent | undefined

function trackNavigation(event: KeyboardEvent) {
    pendingArrow = event.key.startsWith('Arrow') && canHandleSelectionKey(event)
        && event.target instanceof HTMLElement && event.target.closest('[role="radiogroup"]') === event.currentTarget
        ? event
        : undefined
}

function clearNavigation() {
    pendingArrow = undefined
}

// 原语在聚焦后的任务中检查方向键。提前松键时，只激活已移动到且尚未收到点击的选项。
function finishNavigation(event: KeyboardEvent) {
    const start = pendingArrow
    clearNavigation()
    const option = event.target
    if (!start?.defaultPrevented || start.key !== event.key || start.target === option) return
    if (!(option instanceof HTMLElement) || !option.matches('[role="radio"]:focus')) return
    if (option.closest('[role="radiogroup"]') === event.currentTarget) option.click()
}

function onProxyFocus(event: FocusEvent) {
    if (!isRekaProxyFocus(event)) return
    const root = event.currentTarget
    const option = root.querySelector<HTMLElement>('[role="radio"]:not(:disabled):not([data-disabled])')
    focusNativeFormControl(event.target, option ?? root)
}

const groupAttrs = computed(() => ({
    'aria-label': props.ariaLabel,
    onFocusCapture: onProxyFocus,
    onKeydownCapture: trackNavigation,
    onClickCapture: clearNavigation,
    onKeyup: finishNavigation,
} satisfies NativeElementAttributes))
</script>

<template>
    <RadioGroupRoot
        v-slot="{ modelValue: selection }"
        :model-value="modelValue"
        :required="required"
        :disabled="disabled"
        :orientation="orientation"
        v-bind="groupAttrs"
        :class="classes"
        @update:model-value="(val) => { if (typeof val === 'string') emit('update:modelValue', val) }"
    >
        <slot />
        <NativeFormFields
            v-if="name"
            :name="name"
            :value="selection"
            :form="nativeFormId($attrs.form)"
            :required="required"
            :disabled="disabled"
        />
    </RadioGroupRoot>
</template>
