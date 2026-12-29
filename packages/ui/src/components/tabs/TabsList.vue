<script setup lang="ts">
import { computed, inject, ref } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { injectTabsRootContext, TabsList as TabsListPrimitive } from 'reka-ui'
import type { ElementLabelAttributes } from '@/lib/field-attributes'
import { cn } from '@/lib/utils'
import { useActiveItemVisibility } from '@/lib/active-item-visibility'
import { tabsListVariants } from './tabs-variants'
import { TABS_ORIENTATION_KEY } from './types'

type TabsListVariantProps = VariantProps<typeof tabsListVariants>

interface TabsListProps extends /* @vue-ignore */ ElementLabelAttributes {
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

useActiveItemVisibility(
    () => listRef.value?.$el,
    list => list.querySelector('[role="tab"]:focus') ?? list.querySelector('[role="tab"][aria-selected="true"]'),
    [() => root?.modelValue.value, () => root?.dir.value],
)
</script>

<template>
    <TabsListPrimitive ref="listRef" :class="classes">
        <slot />
    </TabsListPrimitive>
</template>
