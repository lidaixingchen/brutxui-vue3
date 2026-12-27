<script setup lang="ts" generic="T">
import { ref, computed, onBeforeUnmount, onUpdated, watch, useSlots, shallowRef, triggerRef } from 'vue'
import { getMutationObserverCtor, getResizeObserverCtor } from '@/lib/env'
import { hasTabStopWithin } from '@/lib/tab-stops'
import { revealKeyboardFocus } from '@/lib/focus-visibility'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { virtualScrollRootVariants, virtualScrollItemVariants } from './virtual-scroll-variants'
import type { VirtualScrollProps, VirtualScrollEmits, VirtualizerInstance } from './types'

type CompatibleVirtualizer = VirtualizerInstance & { measureElementCache?: ReadonlyMap<string | number, Element> }

const slots = useSlots()

const props = withDefaults(defineProps<VirtualScrollProps<T>>(), {
    itemHeight: 48,
    size: 'default',
    variant: 'default',
    overscan: 5,
    scrollEndThreshold: 50,
    class: undefined,
    dynamicHeight: false,
    role: 'list',
    itemRole: 'listitem',
})

const emit = defineEmits<VirtualScrollEmits>()

const { t } = useLocale()
const hasItemSemantics = computed(() => props.itemRole !== 'none' && props.itemRole !== 'presentation')
const unnamedRoles = new Set(['none', 'presentation', 'generic', 'rowgroup'])
const defaultLabel = computed(() => unnamedRoles.has(props.role) ? undefined : t('virtualScroll.label'))

const parentRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)
const hasOverflow = ref(false)
const rowGroupTabStop = ref(false)
const viewportTabIndex = computed(() => {
    if (!hasOverflow.value) return undefined
    if (props.role === 'list') return 0
    // 部分浏览器会自动为可滚动的表体添加停靠点。
    if (props.role === 'rowgroup') return rowGroupTabStop.value ? 0 : -1
    return undefined
})

const isAvailable = ref<boolean | null>(null)

const virtualizerRef = shallowRef<VirtualizerInstance | null>(null)
let pendingScrollIndex: number | undefined
let dynamicJump: { index: number, top: number, endEmitted: boolean } | undefined

const keyedItems = computed(() => {
    const itemKey = props.itemKey
    if (!itemKey) return undefined
    const keys = props.items.map((item, index) => itemKey(item, index))
    // 虚拟器通过取键函数的引用识别索引与键的对应关系变化。
    return { keys, getItemKey: (index: number) => keys[index] ?? index }
})

let cleanup: (() => void) | null = null
let stopWatchScrollElement: (() => void) | null = null
let stopWatchOptions: (() => void) | null = null
let isUnmounted = false

// 使用 .then()/.catch() 模式动态加载
import('@tanstack/vue-virtual')
    .then((mod) => {
        if (isUnmounted) return
        const { Virtualizer, observeElementRect, observeElementOffset, elementScroll } = mod
        const scrollToOffset: typeof elementScroll = (offset, options, instance) => {
            elementScroll(offset, options, instance)
            if (dynamicJump && instance.scrollElement) dynamicJump.top = instance.scrollElement.scrollTop
            if ((options.adjustments || dynamicJump?.endEmitted) && instance.scrollElement) {
                // 条目测量只修正视口的位置，仍由 scroll 事件报告实际偏移。
                previousScrollTop = instance.scrollElement.scrollTop
            }
        }

        const observeOffset: typeof observeElementOffset = (instance, notify) =>
            observeElementOffset(instance, (offset, scrolling) => {
                // 用户滚动到别处后交还控制权。触屏惯性结束时，虚拟器还可能补偿视口上方的行高。
                if (dynamicJump && offset !== dynamicJump.top) dynamicJump = undefined
                notify(offset, scrolling)
                if (!scrolling && dynamicJump?.top === offset) {
                    instance.scrollToIndex(dynamicJump.index)
                    dynamicJump = undefined
                }
            })

        const getOptions = () => ({
            observeElementRect,
            observeElementOffset: observeOffset,
            scrollToFn: scrollToOffset,
            count: props.items.length,
            getItemKey: keyedItems.value?.getItemKey,
            getScrollElement: () => parentRef.value,
            estimateSize: () => props.itemHeight,
            overscan: props.overscan,
            // 动态条目可能撑开视口，在下一帧应用测量以结束当前观察器回调。
            useAnimationFrameWithResizeObserver: props.dynamicHeight,
        })

        const virtualizer = new Virtualizer(getOptions())
        virtualizerRef.value = virtualizer as unknown as VirtualizerInstance

        cleanup = virtualizer._didMount()

        stopWatchScrollElement = watch(
            () => parentRef.value,
            (el) => {
                if (el) {
                    virtualizer._willUpdate()
                    triggerRef(virtualizerRef)
                }
            },
            { immediate: true }
        )

        stopWatchOptions = watch(
            [() => props.items.length, () => props.itemHeight, () => props.overscan, () => props.dynamicHeight, keyedItems],
            ([, itemHeight, , dynamicHeight, keyed], [, previousItemHeight, , previousDynamicHeight, previousKeyed]) => {
                dynamicJump = undefined
                virtualizer.setOptions({
                    ...getOptions(),
                    onChange: () => {
                        triggerRef(virtualizerRef)
                    }
                })
                if (previousItemHeight !== undefined && (previousItemHeight !== itemHeight
                    || previousDynamicHeight !== dynamicHeight || Boolean(previousKeyed) !== Boolean(keyed))) {
                    virtualizer.measure()
                } else if (keyed && keyed !== previousKeyed && virtualizer.itemSizeCache.size) {
                    const activeKeys = new Set<number | string | bigint>(keyed.keys)
                    for (const key of virtualizer.itemSizeCache.keys()) {
                        if (!activeKeys.has(key)) virtualizer.itemSizeCache.delete(key)
                    }
                }
                virtualizer._willUpdate()
                triggerRef(virtualizerRef)
            },
            { immediate: true }
        )

        isAvailable.value = true
        virtualizer._willUpdate()
        triggerRef(virtualizerRef)
    })
    .catch((err) => {
        console.warn('[BrutxUI] VirtualScroll component requires @tanstack/vue-virtual. Install it: pnpm add @tanstack/vue-virtual', err)
        isAvailable.value = false
    })

const virtualItems = computed(() => virtualizerRef.value?.getVirtualItems() ?? [])
const totalSize = computed(() => virtualizerRef.value?.getTotalSize() ?? 0)

const isEmpty = computed(() => props.items.length === 0)

let hasEmittedScrollEnd = false
let previousScrollTop = 0

function isNearScrollEnd(maxOffset: number, scrollTop: number) {
    const remaining = maxOffset - scrollTop
    return maxOffset > 0 && (props.scrollEndThreshold === 0
        ? remaining <= 0
        : remaining < props.scrollEndThreshold)
}

function refreshViewport() {
    if (!parentRef.value) return
    const { scrollTop, scrollHeight, clientHeight, scrollWidth, clientWidth } = parentRef.value
    hasOverflow.value = scrollHeight > clientHeight || scrollWidth > clientWidth
    if (!isNearScrollEnd(scrollHeight - clientHeight, scrollTop)) hasEmittedScrollEnd = false
}

function handleScroll() {
    const viewport = parentRef.value
    if (!viewport) return
    const { scrollTop, scrollHeight, clientHeight } = viewport
    const maxOffset = scrollHeight - clientHeight
    const scrolledVertically = scrollTop !== previousScrollTop
    const clampedByResize = previousScrollTop > maxOffset && scrollTop === maxOffset
    const isNearEnd = isNearScrollEnd(maxOffset, scrollTop)
    // 用当前布局判断上一个滚动位置，覆盖布局与滚动在同一帧发生的情况。
    if (!isNearEnd || !isNearScrollEnd(maxOffset, previousScrollTop)) {
        hasEmittedScrollEnd = false
    }
    previousScrollTop = scrollTop

    emit('scroll', scrollTop)

    if (isNearEnd && scrolledVertically && !clampedByResize && !hasEmittedScrollEnd) {
        hasEmittedScrollEnd = true
        if (dynamicJump) dynamicJump.endEmitted = true
        emit('scroll-end')
    }
}

watch([parentRef, contentRef], ([viewport, content], _, onCleanup) => {
    refreshViewport()
    const ResizeObserver = getResizeObserverCtor()
    if (!viewport || !ResizeObserver) return

    const observer = new ResizeObserver(() => {
        refreshViewport()
        syncRowGroupTabStop()
    })
    observer.observe(viewport)
    if (content) observer.observe(content)
    onCleanup(() => observer.disconnect())
}, { flush: 'post' })

watch(() => props.scrollEndThreshold, refreshViewport, { flush: 'post' })

// 表体独立于表头滚动。行控件可见且能接收 Tab 时，键盘直接进入控件。
function syncRowGroupTabStop() {
    const content = contentRef.value
    rowGroupTabStop.value = props.role === 'rowgroup' && hasOverflow.value
        && !!content && !hasTabStopWithin(content)
}

watch([contentRef, hasOverflow, () => props.role], ([content, overflow, role], _, onCleanup) => {
    syncRowGroupTabStop()
    if (!content || !overflow || role !== 'rowgroup') return
    const MutationObserver = getMutationObserverCtor()
    if (!MutationObserver) return
    const observer = new MutationObserver(changes => {
        // 内容层高度和直接子行的定位样式由虚拟滚动器维护。
        const affectsControls = changes.some(({ attributeName, target }) =>
            attributeName !== 'style' || (target !== content && target.parentNode !== content)
        )
        if (affectsControls) syncRowGroupTabStop()
    })
    observer.observe(content, {
        subtree: true,
        childList: true,
        attributeFilter: ['tabindex', 'disabled', 'hidden', 'inert', 'href', 'contenteditable', 'type', 'open', 'class', 'style'],
    })
    onCleanup(() => observer.disconnect())
}, { flush: 'post' })

watch(
    parentRef,
    (newEl, oldEl) => {
        if (oldEl) {
            oldEl.removeEventListener('scroll', handleScroll)
        }
        if (newEl) {
            previousScrollTop = newEl.scrollTop
            hasEmittedScrollEnd = false
            newEl.addEventListener('scroll', handleScroll)
        }
    },
    { immediate: true }
)

onUpdated(() => {
    const virtualizer: CompatibleVirtualizer | null = virtualizerRef.value
    if (!virtualizer) return
    // 虚拟器异步加载后，先让内容高度写入 DOM，再应用挂载期间的定位请求。
    if (pendingScrollIndex !== undefined) scrollToIndex(pendingScrollIndex)
    if (virtualizer.measureElementCache) {
        // 早期虚拟器通过传入已脱离 DOM 的节点解除观察。
        for (const element of virtualizer.measureElementCache.values()) {
            if (!element.isConnected) virtualizer.measureElement(element)
        }
    } else {
        virtualizer.measureElement(null)
    }
})

onBeforeUnmount(() => {
    isUnmounted = true
    if (parentRef.value) {
        parentRef.value.removeEventListener('scroll', handleScroll)
    }
    if (cleanup) {
        cleanup()
    }
    if (stopWatchScrollElement) {
        stopWatchScrollElement()
    }
    if (stopWatchOptions) {
        stopWatchOptions()
    }
})

const rootClasses = computed(() =>
    cn(virtualScrollRootVariants({ size: props.size, variant: props.variant }), FOCUS_RING_CLASSES, props.class)
)

function scrollToIndex(index: number) {
    dynamicJump = undefined
    const itemCount = props.items.length
    pendingScrollIndex = itemCount && !virtualizerRef.value ? index : undefined
    if (!itemCount || !virtualizerRef.value) return

    const clampedIndex = Math.max(0, Math.min(index, itemCount - 1))
    const viewport = parentRef.value
    const top = viewport?.scrollTop
    virtualizerRef.value.scrollToIndex(clampedIndex)
    if (props.dynamicHeight && viewport && viewport.scrollTop !== top) {
        dynamicJump = { index: clampedIndex, top: viewport.scrollTop, endEmitted: false }
    }
}

function measureElement(el: Element | null) {
    if (el && virtualizerRef.value && 'measureElement' in virtualizerRef.value) {
        virtualizerRef.value.measureElement(el)
    }
}

function onItemRef(el: unknown) {
    if (el instanceof Element && props.dynamicHeight) {
        measureElement(el)
    }
}

// 重新测量全部已挂载项：dynamic-height 模式下外部内容高度变化后调用
function measure() {
    const virtualizer: CompatibleVirtualizer | null = virtualizerRef.value
    if (!virtualizer) return
    if (!props.dynamicHeight) {
        virtualizer.measure()
        return
    }
    for (const item of contentRef.value?.children ?? []) {
        const el = item as HTMLElement
        if (virtualizer.measureElementCache) virtualizer.measureElement(el)
        else virtualizer.resizeItem(Number(el.dataset.index), el.offsetHeight)
    }
}

function getItemClasses(index: number) {
    return cn(
        virtualScrollItemVariants({ variant: props.variant }),
        props.variant === 'striped' && index % 2 === 1 && 'bg-brutal-muted/50',
    )
}

defineExpose({ scrollToIndex, measureElement, measure, virtualizer: virtualizerRef })
</script>

<template>
    <div
        v-if="isAvailable === false"
        :class="rootClasses"
        :role="props.role"
        :aria-label="defaultLabel"
    >
        <div class="flex items-center justify-center p-8 text-brutal-fg/50">
            <p class="font-bold">
                [BrutxUI] VirtualScroll component requires @tanstack/vue-virtual. Install it: pnpm add @tanstack/vue-virtual
            </p>
        </div>
    </div>
    <div
        v-else
        ref="parentRef"
        :class="rootClasses"
        :role="props.role"
        :tabindex="viewportTabIndex"
        :aria-label="defaultLabel"
        @focus="revealKeyboardFocus"
    >
        <!-- 加载中状态 -->
        <div v-if="isAvailable === null && slots.loading" class="flex items-center justify-center p-8">
            <slot name="loading" />
        </div>

        <!-- 空状态 -->
        <div v-else-if="isEmpty" class="flex items-center justify-center p-8 text-brutal-fg/50">
            <slot name="empty">
                <p class="font-bold">
                    {{ t('virtualScroll.empty') }}
                </p>
            </slot>
        </div>

        <!-- 虚拟列表 -->
        <div
            v-else
            ref="contentRef"
            class="relative w-full"
            :style="{ height: `${totalSize}px` }"
        >
            <div
                v-for="virtualRow in virtualItems"
                :key="virtualRow.key"
                :ref="onItemRef"
                v-bind="{ 'data-index': virtualRow.index }"
                :class="getItemClasses(virtualRow.index)"
                :style="{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: props.dynamicHeight ? undefined : `${virtualRow.size}px`,
                    transform: `translateY(${virtualRow.start}px)`,
                }"
                :role="props.itemRole"
                :aria-setsize="hasItemSemantics ? items.length : undefined"
                :aria-posinset="hasItemSemantics ? virtualRow.index + 1 : undefined"
            >
                <slot
                    :item="items[virtualRow.index]"
                    :index="virtualRow.index"
                />
            </div>
        </div>

        <!-- 加载更多（仅在列表已就绪且非空时展示） -->
        <div v-if="isAvailable === true && !isEmpty && slots.loading" class="flex items-center justify-center p-4">
            <slot name="loading" />
        </div>
    </div>
</template>
