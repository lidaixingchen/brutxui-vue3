<script setup lang="ts">
import { computed, defineComponent, shallowRef, watch, type VNode } from 'vue'
import { Toggle as TogglePrimitive, useForwardExpose, VisuallyHidden } from 'reka-ui'
import { type VariantProps } from 'class-variance-authority'
import { Loader2 } from '@lucide/vue'
import { cn } from '@/lib/utils'
import type { ElementLabelAttributes } from '@/lib/field-attributes'
import { useNativeFormReset, vNativeFormValue } from '@/lib/native-form-reset'
import { toggleVariants } from './toggle-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'

defineOptions({ inheritAttrs: false })

type ToggleVariantProps = VariantProps<typeof toggleVariants>

interface ToggleProps extends /* @vue-ignore */ ElementLabelAttributes {
    modelValue?: boolean
    defaultValue?: boolean
    variant?: NonNullable<ToggleVariantProps['variant']>
    size?: NonNullable<ToggleVariantProps['size']>
    disabled?: boolean
    loading?: boolean
    class?: string
    /** 无障碍标签 */
    ariaLabel?: string
    /** 表单字段名；仅在按下且未禁用时提交。 */
    name?: string
    /** 要求此切换处于按下状态。 */
    required?: boolean
}

const props = withDefaults(defineProps<ToggleProps>(), {
    modelValue: undefined,
    defaultValue: false,
    variant: 'default',
    size: 'default',
    disabled: false,
    loading: false,
    class: undefined,
    ariaLabel: undefined,
    name: undefined,
    required: false,
})

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()

const validationShown = shallowRef(false)

function clearValidation() {
    validationShown.value = false
}

const { value: pressed, resetValue, updateValue, focusControl, bindFormReset } = useNativeFormReset(
    () => props.modelValue,
    props.defaultValue,
    clearValidation,
)

function onUserToggle(next: boolean) {
    updateValue(next)
    emit('update:modelValue', next)
}

const TOGGLE_SIZE_TO_ICON: Record<NonNullable<ToggleVariantProps['size']>, IconSize> = {
    sm: 'sm',
    default: 'md',
    lg: 'lg',
}

const isDisabled = computed(() => props.disabled || props.loading)
watch([pressed, () => props.required, isDisabled], clearValidation)

// 提交字段与按钮同级，独立使用时让按钮直接作为组件根节点。
const ToggleRoot = defineComponent((_, { slots }) => () => {
    const button = slots.default?.()[0]
    return slots.field ? [button, slots.field()] : button
})

const { forwardRef } = useForwardExpose()
let restoreButtonFocus = false

function rememberButtonFocus(vnode: VNode) {
    restoreButtonFocus = vnode.el instanceof HTMLElement && vnode.el.matches(':focus')
}

function bindRoot(vnode: VNode) {
    const button = vnode.el as HTMLElement
    forwardRef(button)
    bindFormReset(vnode)
    // 字段加入或移除时根节点会重建。仅接续按钮自身的焦点。
    const { ownerDocument } = button
    if (restoreButtonFocus && ownerDocument.activeElement === ownerDocument.body) {
        button.focus({ preventScroll: true })
    }
    restoreButtonFocus = false
}

function onNativeFocus(event: FocusEvent) {
    validationShown.value = (event.currentTarget as HTMLInputElement).validity.valueMissing
    focusControl(event)
}

const classes = computed(() =>
    cn(
        toggleVariants({ variant: props.variant, size: props.size }),
        props.loading && 'relative',
        isDisabled.value && 'pointer-events-none',
        validationShown.value && 'border-brutal-destructive',
        props.class,
    )
)

const loaderClasses = computed(() =>
    cn(
        iconSizeVariants({ size: TOGGLE_SIZE_TO_ICON[props.size] }),
        'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 animate-spin motion-reduce:animate-none'
    )
)
</script>

<template>
    <ToggleRoot>
        <template #default>
            <TogglePrimitive
                :model-value="pressed"
                :disabled="isDisabled"
                :name="undefined"
                :required="false"
                :class="classes"
                :aria-label="ariaLabel"
                :aria-busy="loading || undefined"
                v-bind="{ ...$attrs, 'aria-invalid': validationShown || $attrs['aria-invalid'] }"
                @update:model-value="onUserToggle"
                @vue:mounted="bindRoot"
                @vue:updated="bindFormReset"
                @vue:before-unmount="rememberButtonFocus"
            >
                <span v-if="loading" class="inline-flex items-center gap-2 opacity-0">
                    <slot />
                </span>
                <slot v-else />
                <Loader2 v-if="loading" :class="loaderClasses" aria-hidden="true" />
            </TogglePrimitive>
        </template>
        <template v-if="name || required" #field>
            <VisuallyHidden
                v-native-form-value="{ current: pressed, initial: resetValue }"
                as="input"
                feature="fully-hidden"
                type="checkbox"
                :form="$attrs.form"
                :name="name"
                :checked="pressed"
                value="true"
                :required="required"
                :disabled="isDisabled"
                aria-hidden="true"
                @focus="onNativeFocus"
            />
        </template>
    </ToggleRoot>
</template>
