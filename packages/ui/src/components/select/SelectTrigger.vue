<script setup lang="ts">
import { computed } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { injectSelectRootContext, SelectTrigger as SelectTriggerPrimitive, SelectIcon as SelectIconPrimitive } from 'reka-ui'
import { ChevronDown } from '@lucide/vue'
import SelectionClearButton from '../button/SelectionClearButton.vue'
import { cn } from '@/lib/utils'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { selectControlTriggerClasses, selectControlVariants, selectTriggerVariants } from './select-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useClearableSelection } from '@/composables/useClearableSelection'
import { useLocale } from '@/composables/useLocale'

type SelectTriggerVariantProps = VariantProps<typeof selectTriggerVariants>

interface SelectTriggerProps {
    size?: NonNullable<SelectTriggerVariantProps['size']>
    variant?: NonNullable<SelectTriggerVariantProps['variant']>
    errorMessage?: string
    disabled?: boolean
    id?: string
    title?: string
    ariaLabelledby?: string
    ariaLabel?: string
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
    : 'w-full'
)

const classes = computed(() =>
    cn(
        selectTriggerVariants({ size: props.size, variant: props.variant }),
        showClear.value && selectControlTriggerClasses,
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
</script>

<template>
    <div class="w-full" :dir="rootContext?.dir?.value">
        <div :class="controlClasses" :data-select-mover="showClear ? '' : undefined">
            <SelectTriggerPrimitive
                :id="id"
                :title="resolvedTitle"
                :class="classes"
                data-select-trigger
                :data-select-mover="showClear ? undefined : ''"
                :disabled="disabled"
                :aria-labelledby="ariaLabelledby?.trim() || undefined"
                :aria-label="ariaLabelledby?.trim() ? undefined : ariaLabel?.trim() || undefined"
                :aria-invalid="variant === 'error' && !!errorMessage ? 'true' : undefined"
                :aria-describedby="variant === 'error' && errorMessage && id ? `${id}-error` : undefined"
                aria-haspopup="listbox"
                @keydown="handleKeyDown"
            >
                <slot />
                <span v-if="showClear" data-clear-slot class="ms-auto size-6 shrink-0" aria-hidden="true" />
                <SelectIconPrimitive as-child>
                    <ChevronDown :class="iconClasses" />
                </SelectIconPrimitive>
            </SelectTriggerPrimitive>
            <SelectionClearButton
                v-if="showClear"
                data-select-clear
                class="shrink-0"
                :aria-label="t('select.clear')"
                @click="handleClear"
            />
        </div>
        <p
            v-if="variant === 'error' && errorMessage"
            :id="id ? `${id}-error` : undefined"
            :class="errorMessageClasses"
            role="alert"
        >
            {{ errorMessage }}
        </p>
    </div>
</template>

<style scoped>
@layer components {
    [data-select-mover] {
        --tw-translate-x: 0px;
        --tw-translate-y: 0px;
    }
}

[data-select-mover] {
    --select-trigger-offset-x: var(--tw-translate-x, 0px);
    --select-trigger-offset-y: var(--tw-translate-y, 0px);
}

/* 独立按钮对齐触发器预留的位置，跟随自定义宽度、图标和排版方向。 */
[data-clear-slot] {
    display: none;
}

@supports (anchor-scope: --select-clear) and (left: anchor(left)) {
    [data-select-mover] {
        anchor-scope: --select-clear;
    }

    [data-clear-slot] {
        display: block;
        anchor-name: --select-clear;
    }

    [data-select-clear] {
        position: absolute;
        position-anchor: --select-clear;
        left: anchor(left);
        top: anchor(top);
    }
}

/* 命中层抵消表面位移，使指针可在原始按钮区域触发选择。 */
[data-select-trigger]::before {
    position: absolute;
    z-index: -1;
    inset: calc(-1 * var(--brutal-border-width, 3px));
    border-radius: inherit;
    forced-color-adjust: none;
    content: '';
    translate: calc(-1 * var(--select-trigger-offset-x)) calc(-1 * var(--select-trigger-offset-y));
    transition: inherit;
}
</style>
