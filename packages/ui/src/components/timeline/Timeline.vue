<script setup lang="ts">
import { provide, computed, defineComponent, useTemplateRef, cloneVNode, Fragment, h, isVNode, type VNodeChild, type HTMLAttributes } from 'vue'
import { cn, FOCUS_RING_CLASSES } from '@/lib/utils'
import type { ElementLabelAttributes } from '@/lib/field-attributes'
import { useReorderFocus } from '@/lib/control-focus'
import { panelContainerSize } from '@/lib/container-classes'
import { useHorizontalOverflow } from '@/lib/horizontal-overflow'
import { revealKeyboardFocus } from '@/lib/focus-visibility'
import { timelineOrientationKey, timelineAlternateKey, type TimelineOrientation } from './timeline-key'
import { useLocale } from '@/composables/useLocale'
import TimelineItem from './TimelineItem.vue'

interface TimelineProps extends /* @vue-ignore */ ElementLabelAttributes, /* @vue-ignore */ Pick<HTMLAttributes, 'dir' | 'lang'> {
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
const alternate = computed(() => props.alternate && props.orientation === 'vertical')
provide(timelineAlternateKey, alternate)

const viewport = useTemplateRef('viewport')
const hasOverflow = useHorizontalOverflow(viewport, () => props.orientation === 'horizontal')

const RenderItems = defineComponent((_, { slots }) => {
    useReorderFocus(viewport)
    return () => {
        let nextIndex = 0
        function assignIndex(child: VNodeChild): VNodeChild {
            if (Array.isArray(child)) return child.map(assignIndex)
            if (!isVNode(child)) return child
            // 保留分组的 key 作用域，跨组移动时各组内部可以使用相同的节点 key。
            if (child.type === Fragment && Array.isArray(child.children)) {
                return h(Fragment, child.props, child.children.map(assignIndex))
            }
            if (child.type !== TimelineItem) return child

            const index: number = child.props?.index ?? nextIndex
            nextIndex = index + 1
            return cloneVNode(child, { index })
        }

        return slots.default?.().map(assignIndex) ?? []
    }
})

const classes = computed(() =>
    cn(
        'isolate flex w-full min-w-0 py-2 [--timeline-gap:--spacing(6)] gap-(--timeline-gap)',
        FOCUS_RING_CLASSES,
        props.orientation === 'vertical' ? 'flex-col' : 'flex-row items-start overflow-x-auto px-2 scroll-px-2',
        alternate.value && ['@container/timeline', panelContainerSize],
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
        <RenderItems><slot /></RenderItems>
    </div>
</template>
