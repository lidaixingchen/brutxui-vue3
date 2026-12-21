<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { injectTabsRootContext, TabsList as TabsListPrimitive } from 'reka-ui'
import { cn } from '@/lib/utils'
import { getComputedStyle, getResizeObserverCtor } from '@/lib/env'
import { tabsListVariants } from './tabs-variants'
import { TABS_ORIENTATION_KEY } from './types'

type TabsListVariantProps = VariantProps<typeof tabsListVariants>

interface TabsListProps {
    size?: NonNullable<TabsListVariantProps['size']>
    orientation?: NonNullable<TabsListVariantProps['orientation']>
    class?: string
}

const props = withDefaults(defineProps<TabsListProps>(), {
    size: 'default',
    orientation: undefined,
    class: undefined,
})

const injectedOrientation = inject(TABS_ORIENTATION_KEY, null)

const layoutOrientation = computed(() => props.orientation ?? injectedOrientation?.value ?? 'horizontal')

const classes = computed(() =>
    cn(tabsListVariants({ size: props.size, orientation: layoutOrientation.value }), props.class)
)

const root = injectTabsRootContext(null)
const listRef = ref<{ $el: HTMLElement } | null>(null)

function revealCurrentTab() {
    const list = listRef.value?.$el
    if (!list || list.scrollWidth <= list.clientWidth) return
    const tab = list.querySelector<HTMLElement>('[role="tab"]:focus')
        ?? list.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    if (!tab) return

    const style = getComputedStyle(list)
    const bounds = tab.getBoundingClientRect()
    const start = list.getBoundingClientRect().left + list.clientLeft
    const left = start + (style ? parseFloat(style.paddingLeft) : 0)
    const right = start + list.clientWidth - (style ? parseFloat(style.paddingRight) : 0)
    if (bounds.left < left) list.scrollLeft += bounds.left - left
    else if (bounds.right > right) list.scrollLeft += bounds.right - right
}

watch([listRef, () => root?.modelValue.value, () => root?.dir.value], revealCurrentTab, { flush: 'post' })

watch(listRef, (component, _, onCleanup) => {
    const ResizeObserver = getResizeObserverCtor()
    if (!component || !ResizeObserver) return
    const observer = new ResizeObserver(revealCurrentTab)
    observer.observe(component.$el)
    onCleanup(() => observer.disconnect())
}, { flush: 'post' })
</script>

<template>
    <TabsListPrimitive ref="listRef" :class="classes" @focusin="revealCurrentTab" @focusout="revealCurrentTab">
        <slot />
    </TabsListPrimitive>
</template>
