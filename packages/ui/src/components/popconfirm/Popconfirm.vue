<script setup lang="ts">
import { computed, useId, type Component } from 'vue'
import { TriangleAlert } from '@lucide/vue'
import { requestAnimationFrame, scrollIntoView } from '@/lib/env'
import { getTabStops } from '@/lib/tab-stops'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { Popover, PopoverTrigger, PopoverContent } from '@/components/popover'
import { Button } from '@/components/button'

interface PopconfirmProps {
    /** 确认框标题 */
    title: string
    /** 确认按钮文字 */
    confirmButtonText?: string
    /** 取消按钮文字 */
    cancelButtonText?: string
    /** 确认按钮类型 */
    confirmButtonType?: 'primary' | 'destructive'
    /** 自定义图标 */
    icon?: Component
    /** 是否显示取消按钮 */
    cancelable?: boolean
    class?: string
}

const props = withDefaults(defineProps<PopconfirmProps>(), {
    confirmButtonText: undefined,
    cancelButtonText: undefined,
    confirmButtonType: 'primary',
    icon: undefined,
    cancelable: true,
    class: undefined,
})

const emit = defineEmits<{
    confirm: []
    cancel: []
}>()

const { t } = useLocale()
const isOpen = defineModel<boolean>('open', { default: false })

const uid = useId()
const titleId = `popconfirm-title-${uid}`
const descId = `popconfirm-desc-${uid}`

const contentClasses = computed(() => cn(
    'max-w-[var(--reka-popover-content-available-width,100vw)] scroll-py-2 max-sm:p-3',
    FOCUS_RING_CLASSES,
    props.class
))

function handleOpenAutoFocus(event: Event) {
    const root = event.target
    if (!(root instanceof HTMLElement)) return
    const selector = '[role="alertdialog"]'
    const panel = root.matches(selector) ? root : root.querySelector<HTMLElement>(selector)
    if (!panel) return
    const onlyDestructive = !props.cancelable && props.confirmButtonType === 'destructive'
    if (onlyDestructive || panel.scrollHeight > panel.clientHeight) {
        event.preventDefault()
        panel.focus({ preventScroll: true })
        return
    }

    // 定位完成后才有可用高度。初始按钮若落到滚动区下方，先让用户从标题开始阅读。
    requestAnimationFrame(() => {
        const active = panel.ownerDocument.activeElement
        if (!active || active !== panel.querySelector('button')) return
        if (active.getBoundingClientRect().bottom > panel.getBoundingClientRect().bottom) {
            panel.focus({ preventScroll: true })
        }
    })
}

function handleTab(event: KeyboardEvent) {
    if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return
    const panel = event.currentTarget as HTMLElement
    if (!event.defaultPrevented) {
        const stops = getTabStops(panel)
        const current = stops.indexOf(event.target as HTMLElement)
        const next = event.shiftKey ? stops[current - 1] ?? stops.at(-1) : stops[current + 1] ?? stops[0]
        if (!next) return
        event.preventDefault()
        next.focus({ preventScroll: true })
    }

    // FocusScope 在首尾循环时已移动焦点，并保留了原滚动位置。
    const active = panel.ownerDocument.activeElement
    if (active && active !== panel && panel.contains(active) && panel.scrollHeight > panel.clientHeight) {
        scrollIntoView(active, { block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
}

function handleConfirm() {
    isOpen.value = false
    emit('confirm')
}

function handleCancel() {
    isOpen.value = false
    emit('cancel')
}
</script>

<template>
    <Popover v-model:open="isOpen">
        <PopoverTrigger as-child>
            <slot />
        </PopoverTrigger>
        <PopoverContent
            as-child
            :class="contentClasses"
            :aria-labelledby="titleId"
            :aria-describedby="$slots.description ? descId : undefined"
            @open-auto-focus="handleOpenAutoFocus"
        >
            <div role="alertdialog" @keydown.tab="handleTab">
                <div class="flex items-start gap-3">
                    <div class="shrink-0">
                        <slot name="icon">
                            <span aria-hidden="true" class="inline-flex items-center justify-center rounded-brutal bg-brutal-status-warning p-1 text-brutal-status-warning-foreground">
                                <component :is="icon || TriangleAlert" class="h-5 w-5" />
                            </span>
                        </slot>
                    </div>
                    <p :id="titleId" class="min-w-0 flex-1 self-center wrap-anywhere font-black text-brutal-fg">
                        {{ title }}
                    </p>
                </div>
                <div v-if="$slots.description" :id="descId" class="mt-2">
                    <slot name="description" />
                </div>
                <div class="mt-3 flex min-w-0 flex-wrap justify-end gap-2">
                    <Button
                        v-if="cancelable"
                        variant="outline"
                        size="sm"
                        @click="handleCancel"
                    >
                        {{ cancelButtonText || t('popconfirm.cancel') }}
                    </Button>
                    <Button
                        :variant="confirmButtonType === 'destructive' ? 'danger' : 'primary'"
                        size="sm"
                        @click="handleConfirm"
                    >
                        {{ confirmButtonText || t('popconfirm.confirm') }}
                    </Button>
                </div>
            </div>
        </PopoverContent>
    </Popover>
</template>
