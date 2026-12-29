<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { injectPopoverRootContext } from 'reka-ui'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { getResizeObserverCtor, observeViewportResize } from '@/lib/env'
import { useSelectionPanelName } from '@/lib/selection-panel-name'
import PopoverContent from '../popover/PopoverContent.vue'
import { focusCalendarGrid, focusCalendarPanel, revealCalendarFocus } from '../calendar/calendar-focus'
import { datePickerContentVariants } from './date-picker-variants'

// 日期需要表头和多行日期，时间面板还需要时间栏和操作区。
const MIN_HEIGHT_REM = {
    grid: 12,
    calendar: 14,
    datetime: 20,
} as const

const props = withDefaults(defineProps<{
    fallbackLabel: string
    kind?: keyof typeof MIN_HEIGHT_REM
}>(), {
    kind: 'calendar',
})

const context = injectPopoverRootContext()
const panelName = useSelectionPanelName(context.triggerElement, context.open, () => props.fallbackLabel)
const prioritizePanel = ref(false)
const contentAttrs = computed(() => ({
    ...panelName.value,
    'data-slot': 'date-picker-content',
    'data-brutx-calendar-compact': prioritizePanel.value || undefined,
} satisfies NativeElementAttributes))
const classes = computed(() => datePickerContentVariants({ withCalendar: props.kind !== 'grid' }))

watch([context.open, context.triggerElement], ([open, trigger], _, onCleanup) => {
    const view = trigger?.ownerDocument.defaultView
    if (!open || !trigger || !view) return
    const measure = () => {
        const doc = trigger.ownerDocument
        const rem = Number.parseFloat(view.getComputedStyle(doc.documentElement).fontSize)
        const height = view.visualViewport?.height ?? view.innerHeight
        // 单侧空间不足时允许面板覆盖触发器，浮层原语负责在视口内选边和避让。
        prioritizePanel.value = (height - trigger.offsetHeight) / 2 < MIN_HEIGHT_REM[props.kind] * rem
        const active = doc.activeElement
        if (active instanceof HTMLElement && doc.getElementById(context.contentId)?.contains(active)) {
            revealCalendarFocus(active)
        }
    }
    measure()
    const stopResize = observeViewportResize(trigger, measure)
    const ResizeObserver = getResizeObserverCtor()
    const observer = ResizeObserver && new ResizeObserver(measure)
    observer?.observe(trigger)
    onCleanup(() => {
        stopResize()
        observer?.disconnect()
    })
}, { flush: 'post' })

function focusPanel(event: Event) {
    if (props.kind === 'grid') focusCalendarGrid(event)
    else focusCalendarPanel(event)
}
</script>

<template>
    <PopoverContent
        v-bind="contentAttrs"
        :class="classes"
        align="start"
        :prioritize-position="prioritizePanel"
        @open-auto-focus="focusPanel"
    >
        <slot />
    </PopoverContent>
</template>
