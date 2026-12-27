<script setup lang="ts">
import { useReorderFocus } from '@/lib/control-focus'
import { useTemplateRef, computed, h, provide, toRef } from 'vue'
import { queryContainerGrid } from '@/lib/container-classes'
import { optionalSlotElement, withSlotContent } from '@/lib/slot-utils'
import { cn } from '@/lib/utils'
import { descriptionsBorderKey, descriptionsDirectionKey } from './descriptions-key'
import { normalizeDescriptionColumns } from './descriptions-layout'
import { descriptionsFrameVariants, descriptionsListVariants } from './descriptions-variants'

interface DescriptionsProps {
    /** 每行最多容纳的逻辑列数 */
    column?: number
    /** 是否带边框 */
    border?: boolean
    /** 标签和值的排列方向 */
    direction?: 'horizontal' | 'vertical'
    /** 尺寸 */
    size?: 'sm' | 'default' | 'lg'
    /** 标题 */
    title?: string
    class?: string
}

const props = withDefaults(defineProps<DescriptionsProps>(), {
    column: 3,
    border: false,
    direction: 'horizontal',
    size: 'default',
    title: undefined,
    class: undefined,
})

provide(descriptionsBorderKey, toRef(props, 'border'))
provide(descriptionsDirectionKey, toRef(props, 'direction'))

const Title = withSlotContent(({ nodes, present }) => {
    if (!present && !props.title?.trim()) return null
    return h('div', { class: 'mb-3 min-w-0 wrap-anywhere' }, present
        ? nodes
        : h('h3', { class: 'text-lg font-black text-brutal-fg' }, props.title))
})
const Stamp = optionalSlotElement('div')
const rootClasses = computed(() => cn(queryContainerGrid, props.class))
const frameClasses = computed(() => descriptionsFrameVariants({ size: props.size, border: props.border }))
const listClasses = computed(() => descriptionsListVariants({ border: props.border, direction: props.direction }))
const columns = computed(() => normalizeDescriptionColumns(props.column))

useReorderFocus(useTemplateRef('terms'))
</script>

<template>
    <div :class="rootClasses">
        <Title><slot name="title" /></Title>
        <div :class="frameClasses">
            <Stamp
                v-if="border && $slots.stamp"
                class="flex min-w-0 flex-wrap justify-end gap-2 border-b-3 border-brutal px-4 py-3 wrap-anywhere *:min-w-0 *:max-w-full"
            >
                <slot name="stamp" />
            </Stamp>
            <dl ref="terms" :class="listClasses" :style="{ '--descriptions-columns': columns }">
                <slot />
            </dl>
        </div>
    </div>
</template>
