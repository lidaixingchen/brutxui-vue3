<script setup lang="ts">
import { computed, onBeforeUnmount, onBeforeUpdate, ref, useId } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { X } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { restoreRemovalFocus } from '@/lib/removal-focus'
import { optionalSlotElement } from '@/lib/slot-utils'
import { badgeVariants } from './badge-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useLocale } from '@/composables/useLocale'
import { Button } from '@/components/button'

type BadgeVariantProps = VariantProps<typeof badgeVariants>

const closeIconSizeMap: Record<NonNullable<BadgeVariantProps['size']>, IconSize> = {
    sm: 'sm',
    default: 'sm',
    lg: 'md',
}

interface BadgeProps {
    variant?: NonNullable<BadgeVariantProps['variant']>
    size?: NonNullable<BadgeVariantProps['size']>
    closable?: boolean
    /** 关闭按钮的完整无障碍名称，适合仅含图标的徽标。 */
    closeAriaLabel?: string
    dot?: boolean
    pulse?: boolean
    class?: string
}

const props = withDefaults(defineProps<BadgeProps>(), {
    variant: 'default',
    size: 'default',
    closable: false,
    closeAriaLabel: undefined,
    dot: false,
    pulse: false,
    class: undefined,
})

const emit = defineEmits<{ close: [] }>()

const { t } = useLocale()
const IconElement = optionalSlotElement('span')
const customCloseLabel = computed(() => props.closeAriaLabel?.trim())
const labelId = useId()
const closeActionId = `${labelId}-close`
const badgeRef = ref<HTMLSpanElement | null>(null)
const CLOSE_ATTRIBUTE = 'data-badge-close'
const CLOSE_SELECTOR = `[${CLOSE_ATTRIBUTE}]`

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
    emit('close')
}

function moveCloseFocus() {
    const badge = badgeRef.value
    const parent = badge?.parentElement
    if (!badge || !parent || badge.ownerDocument.activeElement?.id !== closeActionId) return

    // 列表项或独立包裹层内的徽标与同级条目共享删除顺序。
    const list = parent.parentElement
    const wrapped = (parent.matches('li, [role="listitem"]') && parent.childElementCount === 1)
        || (parent.childElementCount === 1 && list && Array.from(list.children).some(sibling =>
            sibling !== parent && sibling.querySelector(`:scope > :only-child > ${CLOSE_SELECTOR}`)))
    const group = wrapped && list ? list : parent
    restoreRemovalFocus({
        item: badge,
        group,
        selector: CLOSE_SELECTOR,
        fallback: stops => stops.find(stop => stop.parentElement === group)?.focus(),
    })
}

onBeforeUpdate(moveCloseFocus)

onBeforeUnmount(() => {
    moveCloseFocus()
    if (badgeRef.value) badgeRef.value.inert = true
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
        <IconElement v-if="$slots.icon" :class="iconClasses">
            <slot name="icon" />
        </IconElement>
        <span v-if="closable" :id="labelId"><slot /></span>
        <slot v-else />
        <Button
            v-if="closable"
            :id="closeActionId"
            type="button"
            variant="ghost"
            size="icon"
            class="size-6 -my-1 -me-1 ms-1 shrink-0 gap-0 border-0 p-0 text-inherit hover:bg-brutal-fg hover:text-brutal-bg focus-visible:bg-brutal-fg focus-visible:text-brutal-bg"
            :aria-label="customCloseLabel || t('badge.close')"
            :aria-labelledby="customCloseLabel ? undefined : `${closeActionId} ${labelId}`"
            v-bind="{ [CLOSE_ATTRIBUTE]: '' }"
            @click="handleCloseClick"
        >
            <X :class="closeIconClasses" aria-hidden="true" />
        </Button>
    </span>
</template>
