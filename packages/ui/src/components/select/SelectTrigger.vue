<script setup lang="ts">
import { computed } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { SelectTrigger as SelectTriggerPrimitive, SelectIcon as SelectIconPrimitive } from 'reka-ui'
import { ChevronDown, X } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { selectTriggerVariants } from './select-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useClearable } from '@/composables/useClearable'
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

// 使用 useClearable composable
const { showClear, handleClear: handleClearEvent, onMouseEnter, onMouseLeave, onFocus, onBlur } = useClearable({
    modelValue: () => props.modelValue,
    clearable: () => props.clearable,
    disabled: () => props.disabled,
    onClear: () => {
        emit('clear')
    },
})

const classes = computed(() =>
    cn(selectTriggerVariants({ size: props.size, variant: props.variant }), props.class)
)

const iconClasses = computed(() =>
    cn(
        iconSizeVariants({ size: SIZE_TO_ICON[props.size] }),
        'stroke-[3]',
        props.iconClass,
    )
)

const clearIconClasses = computed(() =>
    cn(iconSizeVariants({ size: 'sm' }), 'stroke-[3]')
)

const errorMessageClasses = computed(() => cn('text-sm mt-1', brutalDestructiveTextClasses))

const hasValue = computed(() => {
    const value = props.modelValue
    if (value === null || value === undefined || value === '') return false
    if (Array.isArray(value)) return value.length > 0
    return true
})

function handleClear(e: Event) {
    handleClearEvent(e)
}

function handleKeyDown(e: KeyboardEvent) {
    const isClearableEnabled = props.clearable && !props.disabled && hasValue.value
    const target = e.target as HTMLElement | null
    const isSelf = !target || target === e.currentTarget
    if (isClearableEnabled && isSelf && (e.key === 'Backspace' || e.key === 'Delete')) {
        e.preventDefault()
        handleClear(e)
    }
}
</script>

<template>
    <div
        class="w-full"
        @mouseenter="onMouseEnter"
        @mouseleave="onMouseLeave"
        @focusin="onFocus"
        @focusout="onBlur"
    >
        <SelectTriggerPrimitive
            :id="id"
            :title="resolvedTitle"
            :class="classes"
            data-select-trigger
            :disabled="disabled"
            :aria-labelledby="ariaLabelledby?.trim() || undefined"
            :aria-label="ariaLabelledby?.trim() ? undefined : ariaLabel?.trim() || undefined"
            :aria-invalid="variant === 'error' && !!errorMessage ? 'true' : undefined"
            :aria-describedby="variant === 'error' && errorMessage && id ? `${id}-error` : undefined"
            aria-haspopup="listbox"
            @keydown="handleKeyDown"
        >
            <slot />
            <SelectIconPrimitive as-child>
                <div class="flex items-center gap-1">
                    <!-- 清除按钮 -->
                    <span
                        v-if="showClear"
                        role="button"
                        class="p-0.5 hover:bg-brutal-muted rounded-brutal transition-colors"
                        tabindex="-1"
                        aria-hidden="true"
                        @pointerdown.stop
                        @pointerup.stop
                        @mousedown.prevent
                        @click.stop="handleClear"
                    >
                        <X :class="clearIconClasses" />
                    </span>
                    <ChevronDown v-else :class="iconClasses" />
                </div>
            </SelectIconPrimitive>
        </SelectTriggerPrimitive>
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
    [data-select-trigger] {
        --tw-translate-x: 0px;
        --tw-translate-y: 0px;
    }
}

[data-select-trigger] {
    --select-trigger-offset-x: var(--tw-translate-x, 0px);
    --select-trigger-offset-y: var(--tw-translate-y, 0px);
}

/* 命中层抵消表面的动画位移，使指针可在原始按钮区域触发选择。 */
[data-select-trigger]::before {
    position: absolute;
    z-index: -1;
    inset: calc(-1 * var(--brutal-border-width, 3px));
    border-radius: inherit;
    forced-color-adjust: none;
    content: '';
    translate: calc(-1 * var(--select-trigger-offset-x)) calc(-1 * var(--select-trigger-offset-y));
    transition-property: translate;
    transition-duration: inherit;
    transition-timing-function: inherit;
    transition-delay: inherit;
}

@media (prefers-reduced-motion: reduce) {
    [data-select-trigger]::before {
        transition: none;
    }
}
</style>
