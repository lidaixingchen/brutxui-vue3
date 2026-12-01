<script setup lang="ts" generic="T">
import { ref, computed, onBeforeUnmount, onUpdated, watch, useSlots, shallowRef, triggerRef } from 'vue'
import { cn } from '@/lib/utils'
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

const parentRef = ref<HTMLElement | null>(null)
const contentRef = ref<HTMLElement | null>(null)

const isAvailable = ref<boolean | null>(null)

const virtualizerRef = shallowRef<VirtualizerInstance | null>(null)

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

        const getOptions = () => ({
            observeElementRect,
            observeElementOffset,
            scrollToFn: elementScroll,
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
                isScrollEndEmitting.value = false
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

const isScrollEndEmitting = ref(false)
let previousScrollTop = 0

function handleScroll() {
    if (!parentRef.value) return

    const { scrollTop, scrollHeight, clientHeight } = parentRef.value
    const scrolledVertically = scrollTop !== previousScrollTop
    previousScrollTop = scrollTop

    emit('scroll', scrollTop)

    const remaining = scrollHeight - clientHeight - scrollTop
    const isNearEnd = scrollHeight > clientHeight && (props.scrollEndThreshold === 0
        ? remaining <= 0
        : remaining < props.scrollEndThreshold)
    if (isNearEnd && scrolledVertically && !isScrollEndEmitting.value) {
        isScrollEndEmitting.value = true
        emit('scroll-end')
    } else if (!isNearEnd) {
        isScrollEndEmitting.value = false
    }
}

watch(
    parentRef,
    (newEl, oldEl) => {
        if (oldEl) {
            oldEl.removeEventListener('scroll', handleScroll)
        }
        if (newEl) {
            previousScrollTop = newEl.scrollTop
            isScrollEndEmitting.value = false
            newEl.addEventListener('scroll', handleScroll)
        }
    },
    { immediate: true }
)

onUpdated(() => {
    const virtualizer: CompatibleVirtualizer | null = virtualizerRef.value
    if (!virtualizer) return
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
    cn(virtualScrollRootVariants({ size: props.size, variant: props.variant }), props.class)
)

function scrollToIndex(index: number) {
    const itemCount = props.items.length

    if (itemCount === 0 || !virtualizerRef.value) return

    const clampedIndex = Math.max(0, Math.min(index, itemCount - 1))
    virtualizerRef.value.scrollToIndex(clampedIndex)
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
        role="list"
        :aria-label="t('virtualScroll.label')"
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
        :aria-label="t('virtualScroll.label')"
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
                :data-index="virtualRow.index"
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
                :aria-setsize="items.length"
                :aria-posinset="virtualRow.index + 1"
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
