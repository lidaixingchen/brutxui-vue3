<script setup lang="ts">
import { computed } from 'vue'
import { Check, AlertTriangle, Info, X, FolderOpen } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'

interface ResultProps {
    status?: 'success' | 'warning' | 'info' | 'error' | 'empty'
    title?: string
    subTitle?: string
    variant?: 'plain' | 'card'
    iconSize?: IconSize
    titleAs?: 'h2' | 'h3'
    class?: string
}

const props = withDefaults(defineProps<ResultProps>(), {
    status: 'info',
    title: undefined,
    subTitle: undefined,
    variant: 'card',
    iconSize: undefined,
    titleAs: 'h2',
    class: undefined,
})

const statusConfig = {
    success: {
        icon: Check,
        colorClass: 'bg-brutal-status-success text-brutal-status-success-foreground',
    },
    warning: {
        icon: AlertTriangle,
        colorClass: 'bg-brutal-status-warning text-brutal-status-warning-foreground',
    },
    info: {
        icon: Info,
        colorClass: 'bg-brutal-status-info text-brutal-status-info-foreground',
    },
    error: {
        icon: X,
        colorClass: 'bg-brutal-status-error text-brutal-status-error-foreground',
    },
    empty: {
        icon: FolderOpen,
        colorClass: 'bg-brutal-accent text-brutal-accent-foreground',
    },
}

const activeConfig = computed(() => statusConfig[props.status] || statusConfig.info)
const rootClasses = computed(() =>
    cn(
        'flex min-w-0 flex-col items-center justify-center text-center',
        props.variant === 'card'
            ? 'px-4 py-[clamp(--spacing(4),50%_-_--spacing(28),--spacing(8))] border-3 border-brutal bg-brutal-bg shadow-brutal-lg'
            : 'p-0',
        props.class
    )
)
const iconClasses = computed(() => cn(props.iconSize ? iconSizeVariants({ size: props.iconSize }) : 'w-10 h-10', 'absolute max-h-full max-w-full stroke-[3]'))
const iconBoxClasses = computed(() =>
    cn(
        'relative flex aspect-square w-16 max-w-full items-center justify-center rounded-none border-3 border-brutal shadow-brutal',
        activeConfig.value.colorClass
    )
)
</script>

<template>
    <div :class="rootClasses" role="status">
        <div class="mb-6 min-w-0 max-w-full select-none last:mb-0" aria-hidden="true">
            <slot name="icon">
                <div
                    :class="iconBoxClasses"
                >
                    <component 
                        :is="activeConfig.icon" 
                        :class="iconClasses"
                    />
                </div>
            </slot>
        </div>

        <component
            :is="titleAs"
            v-if="title !== undefined || $slots.title" 
            class="w-full min-w-0 max-w-full whitespace-normal wrap-anywhere text-balance text-2xl font-black text-brutal-fg mb-2 uppercase tracking-wide last:mb-0"
        >
            <slot name="title">
                {{ title }}
            </slot>
        </component>

        <p 
            v-if="subTitle !== undefined || $slots.subTitle" 
            class="w-full min-w-0 max-w-md whitespace-normal wrap-anywhere text-sm font-bold text-brutal-muted-foreground mb-6 leading-relaxed last:mb-0"
        >
            <slot name="subTitle">
                {{ subTitle }}
            </slot>
        </p>

        <div 
            v-if="$slots.extra" 
            class="mt-2 flex w-full flex-wrap items-center justify-center gap-3"
        >
            <slot name="extra" />
        </div>
    </div>
</template>
