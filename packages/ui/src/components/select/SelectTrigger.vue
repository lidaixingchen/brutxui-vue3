<script setup lang="ts">
import { computed, useId, type ButtonHTMLAttributes } from 'vue'
import { fieldDescriptionIds, type ElementLabelAttributes } from '@/lib/field-attributes'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { type VariantProps } from 'class-variance-authority'
import { injectSelectRootContext, SelectTrigger as SelectTriggerPrimitive, SelectIcon as SelectIconPrimitive } from 'reka-ui'
import { ChevronDown } from '@lucide/vue'
import SelectionControl from '../button/SelectionControl.vue'
import { selectionClearSlotClasses, selectionTriggerInsets } from '@/lib/clearable-trigger-variants'
import { cn } from '@/lib/utils'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { createSelectionKeyTarget } from '@/lib/selection-key-target'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { selectControlTriggerClasses, selectControlVariants, selectTriggerVariants } from './select-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useClearableSelection } from '@/composables/useClearableSelection'
import { useLocale } from '@/composables/useLocale'

type SelectTriggerVariantProps = VariantProps<typeof selectTriggerVariants>

interface SelectTriggerProps extends /* @vue-ignore */ Omit<ElementLabelAttributes, 'id'> {
    size?: NonNullable<SelectTriggerVariantProps['size']>
    variant?: NonNullable<SelectTriggerVariantProps['variant']>
    errorMessage?: string
    disabled?: boolean
    id?: string
    title?: string
    ariaLabelledby?: string
    ariaLabel?: string
    ariaDescribedby?: string
    /** 是否可清除 */
    clearable?: boolean
    /** 当前选中的值 */
    modelValue?: unknown
    class?: string
    iconClass?: string
}

const props = withDefaults(defineProps<SelectTriggerProps>(), {
    size: 'default',
    variant: 'default',
    errorMessage: undefined,
    disabled: false,
    id: undefined,
    title: undefined,
    ariaLabelledby: undefined,
    ariaLabel: undefined,
    ariaDescribedby: undefined,
    clearable: false,
    modelValue: undefined,
    class: undefined,
    iconClass: undefined,
})

const { t } = useLocale()
const resolvedTitle = computed(() => props.ariaLabelledby?.trim() || props.ariaLabel?.trim()
    ? undefined
    : props.title ?? t('select.placeholder')
)

const emit = defineEmits<{
    clear: []
}>()

const SIZE_TO_ICON: Record<NonNullable<SelectTriggerVariantProps['size']>, IconSize> = {
    sm: 'sm',
    default: 'md',
    lg: 'lg',
}

const rootContext = injectSelectRootContext(null)
const TriggerButton = createSelectionKeyTarget('button', event => canHandleSelectionKey(event, 'trigger'))
const { showClear, handleClear } = useClearableSelection({
    modelValue: () => props.modelValue,
    clearable: () => props.clearable && !rootContext?.required?.value,
    disabled: () => props.disabled || !!rootContext?.disabled?.value,
    emptyValue: undefined,
    onClear: () => emit('clear'),
    focusTrigger: () => rootContext?.triggerElement.value?.focus({ preventScroll: true }),
})

const controlClasses = computed(() => showClear.value
    ? selectControlVariants({ open: rootContext?.open.value ?? false })
    : undefined
)

const classes = computed(() =>
    cn(
        selectTriggerVariants({ size: props.size, variant: props.variant }),
        showClear.value && selectControlTriggerClasses,
        selectionTriggerInsets,
        props.class,
    )
)

const iconClasses = computed(() =>
    cn(
        iconSizeVariants({ size: SIZE_TO_ICON[props.size] }),
        'stroke-[3]',
        'shrink-0',
        props.iconClass,
    )
)

const errorMessageClasses = computed(() => cn('text-sm mt-1', brutalDestructiveTextClasses))

function handleKeyDown(event: KeyboardEvent) {
    if (showClear.value && event.target === event.currentTarget && (event.key === 'Backspace' || event.key === 'Delete')) {
        handleClear(event)
    }
}

const fieldId = useId()
const errorId = computed(() => props.variant === 'error' && props.errorMessage
    ? `${props.id || fieldId}-error`
    : undefined
)
const triggerAttrs = computed(() => ({
    id: props.id,
    title: resolvedTitle.value,
    'data-select-trigger': '',
    'data-select-mover': showClear.value ? undefined : '',
    'aria-labelledby': props.ariaLabelledby?.trim() || undefined,
    'aria-label': props.ariaLabelledby?.trim() ? undefined : props.ariaLabel?.trim() || undefined,
    'aria-invalid': errorId.value ? 'true' : undefined,
    'aria-describedby': fieldDescriptionIds(errorId.value, props.ariaDescribedby),
    'aria-haspopup': 'listbox',
    onKeydown: handleKeyDown,
}) satisfies NativeElementAttributes<ButtonHTMLAttributes>)
</script>

<template>
    <div class="w-full" :dir="rootContext?.dir?.value">
        <SelectionControl
            :class="controlClasses"
            :show-clear="showClear"
            :clear-label="t('select.clear')"
            @clear="handleClear"
        >
            <SelectTriggerPrimitive
                :as="TriggerButton"
                v-bind="triggerAttrs"
                :class="classes"
                :disabled="disabled"
            >
                <slot />
                <span v-if="showClear" v-bind="{ 'data-clear-slot': '' }" :class="selectionClearSlotClasses" aria-hidden="true" />
                <SelectIconPrimitive as-child>
                    <ChevronDown :class="iconClasses" />
                </SelectIconPrimitive>
            </SelectTriggerPrimitive>
        </SelectionControl>
        <p
            v-if="errorId"
            :id="errorId"
            :class="errorMessageClasses"
            role="alert"
        >
            {{ errorMessage }}
        </p>
    </div>
</template>
