<script setup lang="ts">
import { computed, shallowRef, toRef, useTemplateRef, watch } from 'vue'
import { autoUpdate, flip, hide, offset, shift, useFloating } from '@floating-ui/vue'
import { getMutationObserverCtor } from '@/lib/env'
import { floatingContentSideOffsets } from '@/lib/floating-content-variants'
import { useFloatingOverlay } from '@/lib/overlay-layer'
import { cn } from '@/lib/utils'
import { sliderTooltipVariants } from './slider-variants'

const props = defineProps<{
    id: string
    anchor: HTMLElement
    orientation: 'horizontal' | 'vertical'
    value: number
}>()

const tooltip = useTemplateRef<HTMLElement>('tooltip')
const nativeLayer = computed(() => props.anchor.closest('dialog[open], [popover]'))
const popoverAttrs = { popover: 'manual' } satisfies Pick<HTMLElement, 'popover'>
const fullscreen = shallowRef(props.anchor.ownerDocument.fullscreenElement)
const portalTarget = computed(() => {
    if (nativeLayer.value) return nativeLayer.value
    const { body, documentElement } = props.anchor.ownerDocument
    const root = fullscreen.value
    return root !== documentElement && root?.contains(props.anchor) ? root : body
})
const { ref: setLayer, style: layerStyle } = useFloatingOverlay('tooltip', {
    anchor: () => props.anchor,
})
watch(tooltip, element => {
    setLayer(element)
    // 原生弹层外的内容会被遮挡，弹层本身也可能通过 transform 和 overflow 裁剪后代。
    if (nativeLayer.value && element?.isConnected) element.showPopover?.()
}, { flush: 'sync' })

const gap = floatingContentSideOffsets.tooltip
const { floatingStyles, isPositioned, middlewareData } = useFloating(toRef(props, 'anchor'), tooltip, {
    strategy: 'fixed',
    placement: () => props.orientation === 'vertical' ? 'left' : 'top',
    middleware: [
        offset(gap),
        flip({ padding: gap, crossAxis: false, fallbackAxisSideDirection: 'start' }),
        shift({ padding: gap }),
        hide(),
    ],
    whileElementsMounted(anchor, label, update) {
        const stop = autoUpdate(anchor, label, update)
        const { ownerDocument } = anchor
        const syncFullscreen = () => {
            fullscreen.value = ownerDocument.fullscreenElement
        }
        ownerDocument.addEventListener('fullscreenchange', syncFullscreen)
        // 数值与阅读方向均可改变滑钮的行内定位，滚动恢复后布局观察通知可能延迟。
        const Observer = getMutationObserverCtor()
        const observer = Observer && new Observer(update)
        observer?.observe(anchor, { attributes: true, attributeFilter: ['style'] })
        return () => {
            observer?.disconnect()
            ownerDocument.removeEventListener('fullscreenchange', syncFullscreen)
            stop()
        }
    },
})

const classes = computed(() => cn(
    sliderTooltipVariants(),
    (!isPositioned.value || middlewareData.value.hide?.referenceHidden) && 'invisible',
))
</script>

<template>
    <Teleport :to="portalTarget">
        <span class="contents">
            <span
                :id="id"
                ref="tooltip"
                v-bind="nativeLayer ? popoverAttrs : {}"
                :class="classes"
                :style="[layerStyle, floatingStyles]"
                role="tooltip"
            >{{ value }}</span>
        </span>
    </Teleport>
</template>
