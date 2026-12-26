<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import {
    SelectPortal as SelectPortalPrimitive,
    SelectContent as SelectContentPrimitive,
    SelectViewport as SelectViewportPrimitive,
    injectSelectRootContext,
} from 'reka-ui'
import { cn } from '@/lib/utils'
import { getComputedStyle, getMutationObserverCtor } from '@/lib/env'
import SelectScrollUpButton from './SelectScrollUpButton.vue'
import SelectScrollDownButton from './SelectScrollDownButton.vue'
import {
    selectContentVariants,
    selectContentPositionVariants,
    selectViewportPositionVariants,
} from './select-variants'
import { useFloatingOverlay } from '@/lib/overlay-layer'

defineOptions({ inheritAttrs: false })

interface SelectContentProps {
    position?: 'popper' | 'item-aligned'
    class?: string
}

const props = withDefaults(defineProps<SelectContentProps>(), {
    position: 'popper',
    class: undefined,
})

const rootContext = injectSelectRootContext()
const viewportRef = useTemplateRef('viewport')
const enabledOptionSelector = '[role="option"]:not([data-disabled], [aria-disabled="true"])'
const openedWithoutOptions = ref(false)
let checkInitialOpen = rootContext.open.value
const contentPosition = computed(() => openedWithoutOptions.value ? 'popper' : props.position)
const { style: overlayLayerStyle, ref: floatingLayerRef } = useFloatingOverlay('dropdown', {
    anchor: () => rootContext.triggerElement.value,
    open: rootContext.open,
    itemAligned: () => contentPosition.value === 'item-aligned',
})

function getViewport() {
    return viewportRef.value?.$el as HTMLElement | undefined
}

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

function revealOption(viewport: HTMLElement, option: HTMLElement) {
    if (!rootContext.open.value || option.ownerDocument.activeElement !== option) return
    const row = option.getBoundingClientRect()
    const bounds = viewport.getBoundingClientRect()
    const room = bounds.height - row.height
    if (room < 0 || (row.top >= bounds.top && row.bottom <= bounds.bottom)) return
    const style = getComputedStyle(viewport)
    if (!style) return
    // 留出列表边距，让到达首尾时对应的滚动箭头也能收起。
    if (row.top < bounds.top) {
        const padding = Number.parseFloat(style.paddingTop)
        viewport.scrollTop -= Math.ceil(bounds.top - row.top + Math.min(padding, room))
    } else if (row.bottom > bounds.bottom) {
        const padding = Number.parseFloat(style.paddingBottom)
        viewport.scrollTop += Math.ceil(row.bottom - bounds.bottom + Math.min(padding, room))
    }
}

function handleOptionNavigation(event: KeyboardEvent) {
    const { key, target } = event
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) return
    const viewport = getViewport()
    if (!(target instanceof HTMLElement) || !target.matches(enabledOptionSelector) || !viewport?.contains(target)) return

    // 原语会在定时器中移动焦点。当前按键内完成导航，保证紧随其后的确认键落在新选项上。
    event.stopImmediatePropagation()
    if (event.defaultPrevented || event.isComposing) return
    event.preventDefault()
    const options = Array.from(viewport.querySelectorAll<HTMLElement>(enabledOptionSelector))
    if (key === 'ArrowUp' || key === 'End') options.reverse()
    const start = key === 'Home' || key === 'End' ? 0 : options.indexOf(target) + 1
    for (const option of options.slice(start)) {
        option.focus()
        if (option.ownerDocument.activeElement !== option) continue
        // 部分可见的行可能不会触发原生滚动。先露出整行，再按滚动箭头切换后的空间校正。
        revealOption(viewport, option)
        option.ownerDocument.defaultView?.requestAnimationFrame(() => revealOption(viewport, option))
        break
    }
}

watch([rootContext.open, viewportRef], ([open, viewportPrimitive], _, onCleanup) => {
    const Observer = getMutationObserverCtor()
    const viewport = viewportPrimitive?.$el as HTMLElement | undefined
    if (!open || !viewport?.isConnected || !Observer) return
    const listbox = viewport.closest('[role="listbox"]')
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

    let hadOptions = Boolean(viewport.querySelector(enabledOptionSelector))
    const observer = new Observer(() => {
        if (!rootContext.open.value || !viewport.isConnected) return
        const firstOption = viewport.querySelector<HTMLElement>(enabledOptionSelector)
        const wasEmpty = !hadOptions
        hadOptions = Boolean(firstOption)
        if (!firstOption) return

        const active = doc.activeElement
        const waitingForOptions = wasEmpty && (active === rootContext.triggerElement.value || active === listbox || active === viewport)
        const lostFocusedOption = focusedOption && !getFocusedOption(focusedOption)
            && (active === doc.body || focusedOption.contains(active))
        if (!waitingForOptions && !lostFocusedOption) return
        const target = viewport.querySelector<HTMLElement>(`${enabledOptionSelector}[aria-selected="true"]`) ?? firstOption
        target.focus()
    })
    doc.addEventListener('focusin', trackFocus, true)
    viewport.addEventListener('focusout', releaseBlurredOption)
    observer.observe(viewport, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-disabled', 'aria-disabled'],
    })
    onCleanup(() => {
        observer.disconnect()
        doc.removeEventListener('focusin', trackFocus, true)
        viewport.removeEventListener('focusout', releaseBlurredOption)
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
        selectViewportPositionVariants({ position: contentPosition.value }),
        contentPosition.value === 'popper' &&
            'h-[var(--reka-select-trigger-height,auto)] w-full'
    )
)

// 为标准选项和纵向留白保留 12 个间距单位，上下两端的滚动箭头均分剩余高度。
const scrollButtonClass = 'h-6 max-h-[calc((var(--reka-select-content-available-height)-var(--spacing)*12)/2)] overflow-hidden py-0'
</script>

<template>
    <SelectPortalPrimitive>
        <SelectContentPrimitive
            :key="contentPosition"
            :ref="floatingLayerRef"
            v-bind="$attrs"
            :class="contentClasses"
            :position="contentPosition"
            :style="[overlayLayerStyle, $attrs.style]"
            @close-auto-focus="handleCloseAutoFocus"
            @keydown="handleOptionNavigation"
        >
            <SelectScrollUpButton :class="scrollButtonClass" />
            <SelectViewportPrimitive ref="viewport" :class="viewportClasses">
                <slot />
            </SelectViewportPrimitive>
            <SelectScrollDownButton :class="scrollButtonClass" />
        </SelectContentPrimitive>
    </SelectPortalPrimitive>
</template>
