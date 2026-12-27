<script setup lang="ts">
import { computed, mergeProps, ref, useTemplateRef, watch } from 'vue'
import type { HTMLAttributes } from 'vue'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import {
    SelectPortal as SelectPortalPrimitive,
    SelectContent as SelectContentPrimitive,
    SelectViewport as SelectViewportPrimitive,
    injectSelectRootContext,
} from 'reka-ui'
import { cn } from '@/lib/utils'
import { useSelectionPanelName } from '@/lib/selection-panel-name'
import { useLocale } from '@/composables/useLocale'
import { getMutationObserverCtor, getResizeObserverCtor } from '@/lib/env'
import SelectScrollUpButton from './SelectScrollUpButton.vue'
import SelectScrollDownButton from './SelectScrollDownButton.vue'
import {
    selectContentVariants,
    selectContentPositionVariants,
    selectViewportPositionVariants,
} from './select-variants'
import { enabledOptionSelector, optionViewportGap } from '@/lib/option-viewport'
import { createSelectNavigation } from './select-navigation'
import { observePointerPosition } from '@/lib/pointer-position'
import { handleOptionLeave, handleOptionMove, handleScrollButtonMove } from './select-pointer'
import { useFloatingOverlay } from '@/lib/overlay-layer'

defineOptions({ inheritAttrs: false })

interface SelectContentProps extends /* @vue-ignore */ Pick<HTMLAttributes,
    'aria-label' | 'aria-labelledby' | 'aria-describedby' | 'onKeydown' | 'onWheel'
> {
    position?: 'popper' | 'item-aligned'
    class?: string
}

const props = withDefaults(defineProps<SelectContentProps>(), {
    position: 'popper',
    class: undefined,
})

const { t } = useLocale()
const rootContext = injectSelectRootContext()
const viewportRef = useTemplateRef('viewport')
const scrollRange = ref<number>()
const downButtonKey = ref(Symbol())
const browsingOnly = ref(false)
const showScrollButtons = computed(() => !browsingOnly.value && scrollRange.value !== 0)
const openedWithoutOptions = ref(false)
let checkInitialOpen = rootContext.open.value
const contentPosition = computed(() => openedWithoutOptions.value ? 'popper' : props.position)
const { style: overlayLayerStyle, ref: floatingLayerRef } = useFloatingOverlay('dropdown', {
    anchor: () => rootContext.triggerElement.value,
    open: rootContext.open,
    itemAligned: () => contentPosition.value === 'item-aligned',
})

const panelName = useSelectionPanelName(rootContext.triggerElement, rootContext.open, () => t('select.placeholder'))

function listboxName(attrs: Record<string, unknown>) {
    if (!rootContext.open.value || attrs['aria-label'] || attrs['aria-labelledby']) return
    return panelName.value
}

function getViewport() {
    return viewportRef.value?.$el as HTMLElement | undefined
}

watch(() => rootContext.triggerElement.value?.ownerDocument, (doc, _, onCleanup) => {
    if (doc) onCleanup(observePointerPosition(doc))
}, { immediate: true })

watch(rootContext.open, (open) => {
    checkInitialOpen = false
    if (open) {
        // 选项对齐需要可用选项作为坐标基准。空列表这一轮以触发器定位。
        openedWithoutOptions.value = props.position === 'item-aligned'
            && !getViewport()?.querySelector(enabledOptionSelector)
    }
}, { flush: 'sync' })

function handleCloseAutoFocus(event: Event) {
    if (rootContext.open.value) event.preventDefault()
}

const { handleWheel, handleOptionNavigation, revealOption } = createSelectNavigation(getViewport, () => rootContext.open.value)

watch([rootContext.open, viewportRef], ([open, viewportPrimitive], _, onCleanup) => {
    const Observer = getMutationObserverCtor()
    const viewport = viewportPrimitive?.$el as HTMLElement | undefined
    if (!open || !viewport?.isConnected || !Observer) return
    const listbox = viewport.closest<HTMLElement>('[role="listbox"]')
    if (!listbox) return

    if (checkInitialOpen) {
        checkInitialOpen = false
        if (props.position === 'item-aligned' && !viewport.querySelector(enabledOptionSelector)) {
            openedWithoutOptions.value = true
            return
        }
    }

    const doc = viewport.ownerDocument
    function getFocusedOption(element: Element | null) {
        const option = element?.closest<HTMLElement>(enabledOptionSelector)
        return option && viewport?.contains(option) ? option : undefined
    }

    let focusedOption = getFocusedOption(doc.activeElement)
    function trackFocus() {
        focusedOption = getFocusedOption(doc.activeElement)
    }

    function releaseBlurredOption(event: FocusEvent) {
        const option = focusedOption
        if (!option || event.relatedTarget || !option.contains(event.target as Node)) return
        queueMicrotask(() => {
            if (focusedOption === option && getFocusedOption(option) && !option.contains(doc.activeElement)) {
                focusedOption = undefined
            }
        })
    }

    // 原语仅在定位与滚动时测量箭头。内容或面板尺寸变化后按完整可用高度重新判断。
    const view = viewport.ownerDocument.defaultView
    let measureFrame: number | undefined
    let endJumpHeight: number | undefined
    const measureScrollRange = () => {
        if (!view || measureFrame !== undefined) return
        measureFrame = view.requestAnimationFrame(() => {
            measureFrame = undefined
            if (!viewport.isConnected) return
            const arrows = Array.from(listbox.querySelectorAll<HTMLElement>('[data-select-scroll]'))
            // 直接滚到底端时，扣除新出现的上箭头占用的空间，保持末项可见。
            const up = arrows.find(arrow => arrow.dataset.selectScroll === 'up')
            if (up && endJumpHeight === viewport.scrollHeight
                && Math.ceil(viewport.scrollTop) + viewport.clientHeight + up.offsetHeight >= endJumpHeight) {
                viewport.scrollTop = endJumpHeight
            }
            endJumpHeight = undefined
            const fullHeight = arrows.reduce((height, arrow) => height + arrow.offsetHeight, viewport.clientHeight)
            const range = Math.max(0, viewport.scrollHeight - fullHeight)
            if (range === scrollRange.value) return
            scrollRange.value = range
            // 仅在下边界变化使箭头显隐失效时重新挂载，保留悬停期间的连续滚动。
            const canScrollDown = Math.ceil(viewport.scrollTop) < viewport.scrollHeight - viewport.clientHeight
            const hasDownButton = arrows.some(arrow => arrow.dataset.selectScroll === 'down')
            if (range && canScrollDown !== hasDownButton) downButtonKey.value = Symbol()
        })
    }
    const handleViewportScroll = (event: Event) => {
        if (event.target !== viewport) return
        // 选项紧贴视区边缘时保留按键起点。出现间隔后由列表接管导航，避免箭头挂载拉回旧行。
        if (focusedOption?.contains(doc.activeElement) && optionViewportGap(viewport, focusedOption) > 0) {
            listbox.focus({ preventScroll: true })
        }
        const top = viewport.scrollTop
        if (top > 0 && Math.ceil(top) >= viewport.scrollHeight - viewport.clientHeight
            && !listbox.querySelector('[data-select-scroll="up"]')) {
            endJumpHeight = viewport.scrollHeight
            measureScrollRange()
        }
    }
    const Resize = getResizeObserverCtor()
    const resize = Resize && new Resize(() => {
        measureScrollRange()
        // 两端箭头可能分帧出现，按最终视区校正已经获得焦点的行。
        if (focusedOption) revealOption(viewport, focusedOption)
    })
    resize?.observe(viewport)

    browsingOnly.value = !viewport.querySelector(enabledOptionSelector)
    if (browsingOnly.value && (doc.activeElement === doc.body || doc.activeElement === rootContext.triggerElement.value)) {
        listbox.focus({ preventScroll: true })
    }
    const observer = new Observer((records) => {
        if (!rootContext.open.value || !viewport.isConnected) return
        if (records.some(record => record.type !== 'attributes')) measureScrollRange()
        const firstOption = viewport.querySelector<HTMLElement>(enabledOptionSelector)
        const wasEmpty = browsingOnly.value
        browsingOnly.value = !firstOption

        const active = doc.activeElement
        const waitingForOptions = wasEmpty && (active === rootContext.triggerElement.value || active === listbox || active === viewport)
        const lostFocusedOption = focusedOption && !getFocusedOption(focusedOption)
            && (active === doc.body || focusedOption.contains(active))
        if (!firstOption) {
            if (lostFocusedOption) listbox.focus({ preventScroll: true })
            return
        }
        if (!waitingForOptions && !lostFocusedOption) return
        const target = viewport.querySelector<HTMLElement>(`${enabledOptionSelector}[aria-selected="true"]`) ?? firstOption
        target.focus()
    })
    doc.addEventListener('focusin', trackFocus, true)
    viewport.addEventListener('focusout', releaseBlurredOption)
    viewport.addEventListener('scroll', handleViewportScroll, true)
    observer.observe(viewport, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-disabled', 'aria-disabled'],
    })
    onCleanup(() => {
        observer.disconnect()
        resize?.disconnect()
        if (measureFrame !== undefined) view?.cancelAnimationFrame(measureFrame)
        scrollRange.value = undefined
        browsingOnly.value = false
        doc.removeEventListener('focusin', trackFocus, true)
        viewport.removeEventListener('focusout', releaseBlurredOption)
        viewport.removeEventListener('scroll', handleViewportScroll, true)
    })
}, { flush: 'post' })

const contentClasses = computed(() =>
    cn(
        selectContentVariants(),
        selectContentPositionVariants({ position: contentPosition.value }),
        contentPosition.value === 'popper' &&
            'data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1',
        props.class
    )
)

const viewportClasses = computed(() =>
    cn(
        'p-1',
        // 滚动箭头依赖可用选项计算步长，纯浏览时由视区提供滚动条。
        browsingOnly.value && 'scrollbar-brutal [scrollbar-width:auto]! [&::-webkit-scrollbar]:block!',
        selectViewportPositionVariants({ position: contentPosition.value }),
        contentPosition.value === 'popper' &&
            'h-[var(--reka-select-trigger-height,auto)] w-full'
    )
)

// 为标准选项和纵向留白保留 12 个间距单位，上下两端的滚动箭头均分剩余高度。
const scrollButtonClass = 'h-6 max-h-[calc((var(--reka-select-content-available-height)-var(--spacing)*12)/2)] overflow-hidden py-0'

const contentListeners = {
    onKeydown: handleOptionNavigation,
    onWheelPassive: handleWheel,
} satisfies NativeElementAttributes

const viewportAttrs = computed(() => ({
    role: scrollRange.value ? 'group' : 'presentation',
    tabindex: scrollRange.value ? 0 : undefined,
    onPointermoveCapture: handleOptionMove,
    onPointerleaveCapture: handleOptionLeave,
}) satisfies NativeElementAttributes)

function scrollButtonAttrs(direction: 'up' | 'down') {
    return {
        'data-select-scroll': direction,
        onPointermoveCapture: handleScrollButtonMove,
    } satisfies NativeElementAttributes
}
</script>

<template>
    <SelectPortalPrimitive>
        <SelectContentPrimitive
            :key="contentPosition"
            :ref="floatingLayerRef"
            v-bind="mergeProps({ ...listboxName($attrs), ...$attrs }, contentListeners)"
            :class="contentClasses"
            :position="contentPosition"
            :style="[overlayLayerStyle, $attrs.style]"
            @close-auto-focus="handleCloseAutoFocus"
        >
            <SelectScrollUpButton
                v-if="showScrollButtons"
                v-bind="scrollButtonAttrs('up')"
                :class="scrollButtonClass"
            />
            <SelectViewportPrimitive
                ref="viewport"
                v-bind="viewportAttrs"
                :class="viewportClasses"
            >
                <slot />
            </SelectViewportPrimitive>
            <SelectScrollDownButton
                v-if="showScrollButtons"
                :key="downButtonKey"
                v-bind="scrollButtonAttrs('down')"
                :class="scrollButtonClass"
            />
        </SelectContentPrimitive>
    </SelectPortalPrimitive>
</template>
