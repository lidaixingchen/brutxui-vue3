<script setup lang="ts">
import { computed, toRef } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { Check, Copy, X } from '@lucide/vue'
import { useClipboard, DEFAULT_COPIED_DURATION } from '@/composables/useClipboard'
import { useLocale } from '@/composables/useLocale'
import { cn } from '@/lib/utils'
import { copyToClipboardVariants } from './copy-to-clipboard-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'

type CopyToClipboardVariantProps = VariantProps<typeof copyToClipboardVariants>

interface CopyToClipboardProps {
    text: string
    duration?: number
    variant?: NonNullable<CopyToClipboardVariantProps['variant']>
    size?: NonNullable<CopyToClipboardVariantProps['size']>
    class?: string
    iconSize?: IconSize
}

const props = withDefaults(defineProps<CopyToClipboardProps>(), {
    duration: DEFAULT_COPIED_DURATION,
    variant: 'default',
    size: 'default',
    class: undefined,
    iconSize: 'md',
})

const { t } = useLocale()
const { copy, copied, isSupported, state } = useClipboard({ duration: toRef(props, 'duration') })
const failed = computed(() => state.value === 'failed')

async function handleCopy() {
    if (isSupported.value) await copy(props.text)
}

const classes = computed(() =>
    cn(
        copyToClipboardVariants({
            variant: props.variant,
            size: props.size,
            state: state.value,
        }),
        props.class
    )
)

// 视觉隐藏的 live region：让屏幕阅读器在按钮未聚焦时也能感知复制成功/失败状态变化
const statusAnnouncement = computed(() => {
    if (failed.value) return t('copyToClipboard.copyFailed')
    if (copied.value) return t('copyToClipboard.copied')
    return ''
})

const iconClasses = computed(() =>
    cn(iconSizeVariants({ size: props.iconSize }), 'stroke-[3]')
)
</script>

<template>
    <button
        type="button"
        :disabled="!isSupported"
        :class="classes"
        @click="handleCopy"
    >
        <slot :copied="copied" :failed="failed">
            <template v-if="failed">
                <X :class="iconClasses" />
                <span>{{ t('copyToClipboard.copyFailed') }}</span>
            </template>
            <template v-else-if="copied">
                <Check :class="iconClasses" />
                <span>{{ t('copyToClipboard.copied') }}</span>
            </template>
            <template v-else>
                <Copy :class="iconClasses" />
                <span>{{ t('copyToClipboard.copy') }}</span>
            </template>
        </slot>
    </button>
    <span class="sr-only" role="status">{{ statusAnnouncement }}</span>
</template>
