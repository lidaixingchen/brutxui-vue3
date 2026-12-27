<script setup lang="ts">
import { provide, computed, useSlots, useTemplateRef, cloneVNode, Fragment, type VNode } from 'vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import { useHorizontalOverflow } from '@/lib/horizontal-overflow'
import { revealKeyboardFocus } from '@/lib/focus-visibility'
import { timelineOrientationKey, timelineAlternateKey, type TimelineOrientation } from './timeline-key'
import { useLocale } from '@/composables/useLocale'
import TimelineItem from './TimelineItem.vue'

interface TimelineProps {
    orientation?: TimelineOrientation
    alternate?: boolean
    class?: string
}

const props = withDefaults(defineProps<TimelineProps>(), {
    orientation: 'vertical',
    alternate: false,
    class: undefined,
})

const { t } = useLocale()

provide(timelineOrientationKey, computed(() => props.orientation))
provide(timelineAlternateKey, computed(() => props.alternate && props.orientation === 'vertical'))

const slots = useSlots()
const viewport = useTemplateRef('viewport')
const hasOverflow = useHorizontalOverflow(viewport, () => props.orientation === 'horizontal')

function flattenVNodes(vnodes: VNode[]): VNode[] {
    const result: VNode[] = []
    for (const vnode of vnodes) {
        if (vnode.type === Fragment || vnode.type === Symbol.for('v-fgt')) {
            if (Array.isArray(vnode.children)) {
                result.push(...flattenVNodes(vnode.children as VNode[]))
            }
        } else {
            result.push(vnode)
        }
    }
    return result
}

const RenderItems = () => {
    const raw = slots.default?.() ?? []
    const vnodes = flattenVNodes(Array.isArray(raw) ? raw : [raw])
    let itemIndex = 0
    return vnodes.map((vnode: VNode) => {
        if (vnode.type === TimelineItem) {
            const explicitIndex = vnode.props?.index
            return cloneVNode(vnode, {
                index: explicitIndex !== undefined ? explicitIndex : itemIndex++,
            })
        }
        return vnode
    })
}

const classes = computed(() =>
    cn(
        'flex w-full min-w-0 [--timeline-gap:--spacing(6)] gap-(--timeline-gap)',
        FOCUS_RING_CLASSES,
        props.orientation === 'vertical' ? 'flex-col' : 'flex-row items-start overflow-x-auto',
        props.class
    )
)
</script>

<template>
    <div
        ref="viewport"
        :class="classes"
        role="list"
        :aria-label="t('timeline.label')"
        :tabindex="hasOverflow ? 0 : undefined"
        @focus="revealKeyboardFocus"
    >
        <RenderItems />
    </div>
</template>
