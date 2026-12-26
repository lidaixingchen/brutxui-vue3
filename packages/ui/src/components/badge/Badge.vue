<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { X } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { badgeVariants } from './badge-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useLocale } from '@/composables/useLocale'
import { Button } from '@/components/button'

type BadgeVariantProps = VariantProps<typeof badgeVariants>

// 关闭按钮图标尺寸显式映射表（保持现有视觉：sm/default 共用 12px，lg 用 16px）
const closeIconSizeMap: Record<NonNullable<BadgeVariantProps['size']>, IconSize> = {
    sm: 'sm',
    default: 'sm',
    lg: 'md',
}

interface BadgeProps {
    variant?: NonNullable<BadgeVariantProps['variant']>
    size?: NonNullable<BadgeVariantProps['size']>
    closable?: boolean
    dot?: boolean
    pulse?: boolean
    class?: string
}

const props = withDefaults(defineProps<BadgeProps>(), {
    variant: 'default',
    size: 'default',
    closable: false,
    dot: false,
    pulse: false,
    class: undefined,
})

const emit = defineEmits<{ close: [] }>()

const { t } = useLocale()
const labelId = useId()
const closeActionId = `${labelId}-close`
const badgeRef = ref<HTMLSpanElement | null>(null)
let activatedClose: HTMLButtonElement | undefined

const classes = computed(() =>
    cn(badgeVariants({ variant: props.variant, size: props.size }), props.class)
)

const dotClasses = computed(() =>
    cn(
        'shrink-0 rounded-full bg-current',
        props.size === 'sm' ? 'h-1.5 w-1.5 me-1' : props.size === 'lg' ? 'h-2.5 w-2.5 me-2' : 'h-2 w-2 me-1.5',
        props.pulse && 'animate-brutal-badge-pulse'
    )
)

const showDot = computed(() => props.dot || props.pulse)

function handleCloseClick(event: MouseEvent) {
    event.stopPropagation()
    activatedClose = event.currentTarget as HTMLButtonElement
    emit('close')
}

onBeforeUnmount(() => {
    const badge = badgeRef.value
    const button = activatedClose
    if (!badge) return
    const owner = badge.ownerDocument
    const wasFocused = owner.activeElement === button
    badge.inert = true
    if (!button || !wasFocused) return

    const group = button.parentElement?.parentElement
    const candidates = Array.from(group?.querySelectorAll<HTMLElement>(
        ':scope > span > [data-badge-close], :scope > button:not(:disabled), :scope > [role="button"][tabindex="0"]'
    ) ?? [])
    const index = candidates.indexOf(button)
    if (index < 0) return
    const adjacent = [...candidates.slice(index + 1), ...candidates.slice(0, index).reverse()]
    nextTick(() => {
        if (owner.activeElement !== owner.body && owner.activeElement !== button) return
        const available = adjacent.filter(candidate => candidate.isConnected && !candidate.closest('[inert]'))
        const target = available.find(candidate => candidate.hasAttribute('data-badge-close')) ?? available[0]
        target?.focus()
    })
})

const closeIconClasses = computed(() =>
    cn(
        iconSizeVariants({ size: closeIconSizeMap[props.size] }),
        'stroke-[3]'
    )
)

const iconClasses = computed(() =>
    cn(
        'inline-flex shrink-0 items-center justify-center',
        props.size === 'sm' ? 'me-1' : props.size === 'lg' ? 'me-2' : 'me-1.5'
    )
)
</script>

<template>
    <span ref="badgeRef" :class="classes">
        <span v-if="showDot" :class="dotClasses" aria-hidden="true" />
        <span v-if="$slots.icon" :class="iconClasses">
            <slot name="icon" />
        </span>
        <span v-if="closable" :id="labelId"><slot /></span>
        <slot v-else />
        <Button
            v-if="closable"
            :id="closeActionId"
            type="button"
            variant="ghost"
            size="icon"
            class="size-6 -my-1 -me-1 shrink-0 gap-0 border-0 p-0 transition-opacity hover:bg-transparent hover:text-current hover:opacity-70"
            :aria-label="t('badge.close')"
            :aria-labelledby="`${closeActionId} ${labelId}`"
            data-badge-close
            @click="handleCloseClick"
        >
            <X :class="closeIconClasses" aria-hidden="true" />
        </Button>
    </span>
</template>
