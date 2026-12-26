<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import {
    SelectPortal as SelectPortalPrimitive,
    SelectContent as SelectContentPrimitive,
    SelectViewport as SelectViewportPrimitive,
    injectSelectRootContext,
} from 'reka-ui'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { getComputedStyle, getMutationObserverCtor, getResizeObserverCtor } from '@/lib/env'
import SelectScrollUpButton from './SelectScrollUpButton.vue'
import SelectScrollDownButton from './SelectScrollDownButton.vue'
import {
    selectContentVariants,
    selectContentPositionVariants,
    selectViewportPositionVariants,
} from './select-variants'
import { handleOptionLeave, handleOptionMove, handleScrollButtonMove, observeSelectPointer } from './select-pointer'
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

const { t } = useLocale()
const rootContext = injectSelectRootContext()
const viewportRef = useTemplateRef('viewport')
const enabledOptionSelector = '[role="option"]:not([data-disabled], [aria-disabled="true"])'
const scrollRange = ref<number>()
const openedWithoutOptions = ref(false)
let checkInitialOpen = rootContext.open.value
const contentPosition = computed(() => openedWithoutOptions.value ? 'popper' : props.position)
const { style: overlayLayerStyle, ref: floatingLayerRef } = useFloatingOverlay('dropdown', {
    anchor: () => rootContext.triggerElement.value,
    open: rootContext.open,
    itemAligned: () => contentPosition.value === 'item-aligned',
})

// 列表通过 Portal 离开表单。用触发器的名称来源标识列表，保留调用方直接指定的名称。
function listboxName(attrs: Record<string, unknown>) {
    if (!rootContext.open.value || attrs['aria-label'] || attrs['aria-labelledby']) return
    const trigger = rootContext.triggerElement.value as HTMLButtonElement | undefined
    const labelledby = trigger?.getAttribute('aria-labelledby')
    if (labelledby) return { 'aria-labelledby': labelledby }
    const explicit = trigger?.getAttribute('aria-label')
    if (explicit) return { 'aria-label': explicit }
    const label = trigger?.labels?.[0]
    if (label?.id) return { 'aria-labelledby': label.id }
    return { 'aria-label': label?.textContent?.trim() || trigger?.title || t('select.placeholder') }
}

function getViewport() {
    return viewportRef.value?.$el as HTMLElement | undefined
}

watch(() => rootContext.triggerElement.value?.ownerDocument, (doc, _, onCleanup) => {
    if (doc) onCleanup(observeSelectPointer(doc))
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

function handleWheel(event: WheelEvent) {
    if (event.defaultPrevented || !event.deltaY || event.ctrlKey || event.shiftKey || event.metaKey) return
    const viewport = getViewport()
    if (!viewport || !viewport.contains(event.target as Node)) return
    const active = viewport.ownerDocument.activeElement
    if (!active?.matches(enabledOptionSelector) || !viewport.contains(active)) return
    const canScroll = event.deltaY < 0
        ? viewport.scrollTop > 0
        : viewport.scrollTop + viewport.clientHeight < viewport.scrollHeight

    // 滚动箭头可能在 scroll 事件前挂载并拉回焦点行，先把焦点交给列表。
    if (canScroll) viewport.closest<HTMLElement>('[role="listbox"]')?.focus({ preventScroll: true })
}

function handleOptionNavigation(event: KeyboardEvent) {
    const { key, target } = event
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) return
    const viewport = getViewport()
    if (!(target instanceof HTMLElement) || !viewport) return
    const onList = target === viewport.closest('[role="listbox"]')
    if (!onList && !(target.matches(enabledOptionSelector) && viewport.contains(target))) return

    // 原语会在定时器中移动焦点。当前按键内完成导航，保证紧随其后的确认键落在新选项上。
    event.stopImmediatePropagation()
    if (event.defaultPrevented || event.isComposing) return
    event.preventDefault()
    const options = Array.from(viewport.querySelectorAll<HTMLElement>(enabledOptionSelector))
    if (key === 'ArrowUp' || key === 'End') options.reverse()
    const jump = key === 'Home' || key === 'End'
    let start = jump ? 0 : options.indexOf(target) + 1
    if (onList && !jump) {
        const bounds = viewport.getBoundingClientRect()
        start = options.findIndex(option => {
            const row = option.getBoundingClientRect()
            return key === 'ArrowDown' ? row.top >= bounds.top : row.bottom <= bounds.bottom
        })
        if (start < 0) start = options.length - 1
    }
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
    const measureScrollRange = () => {
        if (!view || measureFrame !== undefined) return
        measureFrame = view.requestAnimationFrame(() => {
            measureFrame = undefined
            if (!viewport.isConnected) return
            const arrows = listbox.querySelectorAll<HTMLElement>('[data-select-scroll]')
            const fullHeight = Array.from(arrows).reduce((height, arrow) => height + arrow.offsetHeight, viewport.clientHeight)
            scrollRange.value = Math.max(0, viewport.scrollHeight - fullHeight)
        })
    }
    const Resize = getResizeObserverCtor()
    const resize = Resize && new Resize(() => {
        measureScrollRange()
        // 两端箭头可能分帧出现，按最终视区校正已经获得焦点的行。
        if (focusedOption) revealOption(viewport, focusedOption)
    })
    resize?.observe(viewport)

    let hadOptions = Boolean(viewport.querySelector(enabledOptionSelector))
    if (!hadOptions && (doc.activeElement === doc.body || doc.activeElement === rootContext.triggerElement.value)) {
        listbox.focus({ preventScroll: true })
    }
    const observer = new Observer((records) => {
        if (!rootContext.open.value || !viewport.isConnected) return
        if (records.some(record => record.type !== 'attributes')) measureScrollRange()
        const firstOption = viewport.querySelector<HTMLElement>(enabledOptionSelector)
        const wasEmpty = !hadOptions
        hadOptions = Boolean(firstOption)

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
            v-bind="{ ...listboxName($attrs), ...$attrs }"
            :class="contentClasses"
            :position="contentPosition"
            :style="[overlayLayerStyle, $attrs.style]"
            @close-auto-focus="handleCloseAutoFocus"
            @keydown="handleOptionNavigation"
            @wheel.passive="handleWheel"
        >
            <SelectScrollUpButton
                v-if="scrollRange !== 0"
                data-select-scroll="up"
                :class="scrollButtonClass"
                @pointermove.capture="handleScrollButtonMove"
            />
            <SelectViewportPrimitive
                ref="viewport"
                :class="viewportClasses"
                @pointermove.capture="handleOptionMove"
                @pointerleave.capture="handleOptionLeave"
            >
                <slot />
            </SelectViewportPrimitive>
            <SelectScrollDownButton
                v-if="scrollRange !== 0"
                :key="scrollRange"
                data-select-scroll="down"
                :class="scrollButtonClass"
                @pointermove.capture="handleScrollButtonMove"
            />
        </SelectContentPrimitive>
    </SelectPortalPrimitive>
</template>
