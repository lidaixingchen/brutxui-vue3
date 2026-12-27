<script setup lang="ts">
import { computed, shallowRef, watch, type HTMLAttributes } from 'vue'
import type { TooltipContentProps as RekaTooltipContentProps } from 'reka-ui'
import { TooltipPortal, TooltipContent as TooltipContentPrimitive, useForwardProps, injectTooltipProviderContext, injectTooltipRootContext } from 'reka-ui'
import { cn } from '@/lib/utils'
import { getMutationObserverCtor } from '@/lib/env'
import { floatingContentSideOffsets } from '@/lib/floating-content-variants'
import { tooltipContentVariants } from './tooltip-variants'
import { useFloatingOverlay } from '@/lib/overlay-layer'

defineOptions({ inheritAttrs: false })

type ContentAttributes = Omit<HTMLAttributes, 'class'> &
    Pick<InstanceType<typeof TooltipContentPrimitive>['$props'], 'onEscapeKeyDown' | 'onPointerDownOutside'>

interface TooltipContentProps extends RekaTooltipContentProps, /* @vue-ignore */ ContentAttributes {
    class?: string
    to?: string | HTMLElement
}

const props = withDefaults(defineProps<TooltipContentProps>(), {
    avoidCollisions: undefined,
    class: undefined,
    to: undefined,
})

const delegatedProps = computed(() => {
    const { class: _class, to: _to, ariaLabel: _ariaLabel, sideOffset: _sideOffset, collisionPadding: _collisionPadding, ...delegated } = props
    return delegated
})

const forwarded = useForwardProps(delegatedProps)
const tooltipProvider = injectTooltipProviderContext(null)
const positioningProps = computed(() => {
    const providerPosition = tooltipProvider?.content.value
    const fallback = floatingContentSideOffsets.tooltip
    // 保持定位属性始终存在，使原语的属性转发可跟踪后续更新。
    return {
        side: props.side ?? providerPosition?.side,
        avoidCollisions: props.avoidCollisions ?? providerPosition?.avoidCollisions ?? true,
        sideOffset: props.sideOffset ?? providerPosition?.sideOffset ?? fallback,
        collisionPadding: props.collisionPadding ?? providerPosition?.collisionPadding ?? fallback,
    }
})
const tooltipContext = injectTooltipRootContext()
const { style: overlayLayerStyle, ref: floatingLayerRef, side: resolvedSide, element } = useFloatingOverlay('tooltip', {
    anchor: () => tooltipContext.trigger.value,
    open: tooltipContext.open,
    position: () => positioningProps.value,
})

// 原语收到空字符串会回读整个面板，其中包含上一轮用于 aria-describedby 的隐藏描述。
const emptyDescription = ' '
const description = shallowRef(emptyDescription)
watch(() => tooltipContext.open.value && !props.ariaLabel ? element.value : null, (panel, _, onCleanup) => {
    if (!panel) return
    const sync = () => {
        const nodes = panel.ownerDocument.createTreeWalker(panel, NodeFilter.SHOW_TEXT)
        let text = ''
        for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
            if (!node.parentElement?.closest('[aria-hidden="true"], [hidden]')) text += node.textContent
        }
        description.value = text.trim() || emptyDescription
    }
    sync()
    const Observer = getMutationObserverCtor()
    if (!Observer) return
    const observer = new Observer(sync)
    observer.observe(panel, {
        childList: true, characterData: true, subtree: true, attributeFilter: ['aria-hidden', 'hidden'],
    })
    onCleanup(() => observer.disconnect())
}, { flush: 'post', immediate: true })

const classes = computed(() =>
    cn(tooltipContentVariants(), props.class)
)
</script>

<template>
    <TooltipPortal :to="to">
        <TooltipContentPrimitive
            :ref="floatingLayerRef"
            v-bind="{ ...forwarded, ...positioningProps, ...$attrs, ariaLabel: props.ariaLabel || description }"
            :side="resolvedSide"
            :class="classes"
            :style="[overlayLayerStyle, $attrs.style]"
        >
            <slot />
        </TooltipContentPrimitive>
    </TooltipPortal>
</template>
