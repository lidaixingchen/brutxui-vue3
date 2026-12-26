<script setup lang="ts">
import { cloneVNode, Comment, computed, defineComponent, Fragment, h, ref, useTemplateRef, watch, type ComponentPublicInstance, type HTMLAttributes, type VNode } from 'vue'
import type { PopoverContentProps as RekaPopoverContentProps } from 'reka-ui'
import {
    PopoverPortal as PopoverPortalPrimitive,
    PopoverContent as PopoverContentPrimitive,
    Primitive,
    injectPopoverRootContext,
} from 'reka-ui'
import { cn } from '@/lib/utils'
import { getMutationObserverCtor, requestAnimationFrame, scrollIntoView } from '@/lib/env'
import { floatingContentSideOffsets } from '@/lib/floating-content-variants'
import { popoverContentVariants } from './popover-variants'
import { useFloatingOverlay } from '@/lib/overlay-layer'

defineOptions({ inheritAttrs: false })

// 透传属性和监听器保留在 $attrs 中，交由面板原语处理。
type ContentAttributes = Omit<HTMLAttributes & InstanceType<typeof PopoverContentPrimitive>['$props'],
    'class' | 'disableOutsidePointerEvents'>

interface PopoverContentProps extends /* @vue-ignore */ ContentAttributes {
    as?: RekaPopoverContentProps['as']
    asChild?: boolean
    align?: 'center' | 'start' | 'end'
    side?: RekaPopoverContentProps['side']
    avoidCollisions?: boolean
    sideFlip?: boolean
    prioritizePosition?: boolean
    sideOffset?: number
    collisionPadding?: RekaPopoverContentProps['collisionPadding']
    class?: string
}

const props = withDefaults(defineProps<PopoverContentProps>(), {
    as: 'div',
    align: 'center',
    side: undefined,
    avoidCollisions: true,
    sideFlip: true,
    prioritizePosition: false,
    sideOffset: floatingContentSideOffsets.popover,
    collisionPadding: floatingContentSideOffsets.popover,
    class: undefined,
})

const rootContext = injectPopoverRootContext()
const triggerId = ref<string>()
const contentId = ref<string>()

watch([rootContext.triggerElement, rootContext.open], ([element, open], _, onCleanup) => {
    triggerId.value = undefined
    if (!element) return

    let assignedTarget: string | undefined
    const releaseTarget = () => {
        if (assignedTarget && element.getAttribute('aria-controls') === assignedTarget) {
            element.removeAttribute('aria-controls')
        }
        assignedTarget = undefined
    }
    const syncTrigger = () => {
        // 插槽可以显式清除继承的 ID。此时用原语的稳定 ID 补齐引用。
        if (!element.id && rootContext.triggerId) element.id = rootContext.triggerId
        triggerId.value = element.id || undefined

        // 组合框等控件可以直接指向面板内的列表，仅同步由弹层管理的目标。
        const target = element.getAttribute('aria-controls')
        if (target && target !== rootContext.contentId && target !== assignedTarget) {
            assignedTarget = undefined
            return
        }
        const id = open ? contentId.value : undefined
        if (!id) {
            releaseTarget()
        } else if (target !== id) {
            element.setAttribute('aria-controls', id)
            assignedTarget = id
        }
    }

    const stop = watch(contentId, syncTrigger, { immediate: true, flush: 'post' })
    const Observer = getMutationObserverCtor()
    const observer = Observer ? new Observer((records) => {
        if (rootContext.triggerElement.value !== element) return
        if (element.isConnected) {
            if (records.some(record => record.target === element)) syncTrigger()
            return
        }
        // Reka 的插槽可以在触发器实例存续期间替换同一 ID 的按钮。
        const replacement = records.flatMap(record => Array.from(record.addedNodes)).find((node): node is HTMLElement =>
            node instanceof HTMLElement && node.id === element.id
            && node.getAttribute('aria-haspopup') === 'dialog' && node.getAttribute('aria-expanded') === 'true'
        )
        if (replacement) rootContext.triggerElement.value = replacement
    }) : undefined
    observer?.observe(element, { attributeFilter: ['id', 'aria-controls'] })
    if (open && element.parentNode) observer?.observe(element.parentNode, { childList: true })
    onCleanup(() => {
        stop()
        observer?.disconnect()
        releaseTarget()
    })
}, { immediate: true, flush: 'post' })

const contentRef = useTemplateRef<ComponentPublicInstance>('content')
const hasContentLabel = ref(false)

// FocusScope 的定位外框不能接收焦点。等待原语完成首项聚焦，再按面板的实际高度决定阅读起点。
function handleOpenAutoFocus(event: Event) {
    const root = event.target as HTMLElement
    const previous = root.ownerDocument.activeElement
    requestAnimationFrame(() => {
        const panel = contentRef.value?.$el
        if (event.defaultPrevented || !rootContext.open.value || !(panel instanceof HTMLElement) || !root.contains(panel)) return
        const active = panel.ownerDocument.activeElement
        if (active === previous || (active && panel.contains(active) && clippedByPanel(panel, active))) {
            panel.focus({ preventScroll: true })
        }
    })
}

function clippedByPanel(panel: HTMLElement, item: Element) {
    if (panel === item || panel.scrollHeight <= panel.clientHeight) return false
    const top = panel.getBoundingClientRect().top + panel.clientTop
    const bounds = item.getBoundingClientRect()
    return bounds.top < top || bounds.bottom > top + panel.clientHeight
}

// 首尾循环时原语保留滚动位置，需在定位完成后显示当前键盘焦点。
function revealFocus(event: FocusEvent) {
    const panel = event.currentTarget as HTMLElement
    const item = event.target as Element
    if (item === panel || !item.matches(':focus-visible')) return
    requestAnimationFrame(() => {
        if (panel.ownerDocument.activeElement === item && clippedByPanel(panel, item)) {
            scrollIntoView(item, { block: 'nearest', inline: 'nearest', behavior: 'instant' })
        }
    })
}

watch(contentRef, (component, _, onCleanup) => {
    hasContentLabel.value = false
    contentId.value = undefined
    if (!component) return

    let observedRoot: Node | undefined
    const Observer = getMutationObserverCtor()
    const syncLabel = () => {
        const root = component.$el as Node
        const element = root instanceof HTMLElement ? root : undefined
        if (element && !element.id && rootContext.contentId) element.id = rootContext.contentId
        contentId.value = element?.id || undefined
        hasContentLabel.value = Boolean(element?.getAttribute('aria-label')?.trim())
        if (observedRoot === root) return

        observedRoot = root
        observer?.disconnect()
        if (element) observer?.observe(element, { attributeFilter: ['id', 'aria-label'] })
        if (root?.parentNode) observer?.observe(root.parentNode, { childList: true })
    }
    const observer = Observer ? new Observer(syncLabel) : undefined
    syncLabel()
    onCleanup(() => observer?.disconnect())
}, { flush: 'post' })

function flattenSlot(nodes: VNode[]): VNode[] {
    return nodes.flatMap(node => node.type === Fragment ? flattenSlot(node.children as VNode[]) : [node])
}

const ContentElement = defineComponent({
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
        return () => {
            const primitiveProps = { ...attrs, as: props.as, asChild: props.asChild }
            if (!props.asChild) return h(Primitive, primitiveProps, slots)

            const nodes = flattenSlot(slots.default?.() ?? [])
            const index = nodes.findIndex(node => node.type !== Comment)
            const node = nodes[index]
            if (node?.props && 'aria-labelledby' in node.props && !node.props['aria-labelledby']) {
                const cloned = cloneVNode(node)
                cloned.props = { ...node.props }
                delete cloned.props['aria-labelledby']
                nodes[index] = cloned
            }
            return h(Primitive, primitiveProps, { default: () => nodes })
        }
    },
})

const { style: overlayLayerStyle, ref: floatingLayerRef, side: resolvedSide } = useFloatingOverlay('popover', {
    anchor: () => rootContext.triggerElement.value,
    open: rootContext.open,
    position: () => props,
})

const classes = computed(() =>
    cn(popoverContentVariants(), props.class)
)
</script>

<template>
    <PopoverPortalPrimitive>
        <PopoverContentPrimitive
            :ref="floatingLayerRef"
            v-bind="$attrs"
            as-child
            :align="align"
            :side="resolvedSide"
            :avoid-collisions="avoidCollisions"
            :side-flip="sideFlip"
            :prioritize-position="prioritizePosition"
            :side-offset="sideOffset"
            :collision-padding="collisionPadding"
            :class="classes"
            :style="[overlayLayerStyle, $attrs.style]"
            @open-auto-focus="handleOpenAutoFocus"
            @focusin="revealFocus"
        >
            <ContentElement
                :id="$attrs.id ?? rootContext.contentId"
                ref="content"
                :aria-labelledby="$attrs['aria-labelledby'] ?? (hasContentLabel ? undefined : triggerId)"
            >
                <slot />
            </ContentElement>
        </PopoverContentPrimitive>
    </PopoverPortalPrimitive>
</template>
