<script setup lang="ts">
import { computed, ref } from 'vue'
import { useLocale } from '@/composables/useLocale'
import { resolveFieldName, type ElementLabelAttributes } from '@/lib/field-attributes'
import { cn } from '@/lib/utils'
import { useCarouselSlide } from './carousel-slides'

interface CarouselItemProps extends /* @vue-ignore */ ElementLabelAttributes {
    class?: string
    ariaLabel?: string
    ariaLabelledby?: string
    /** 额外隐藏指定项及其内部操作。 */
    ariaHidden?: boolean
}

const props = withDefaults(defineProps<CarouselItemProps>(), {
    class: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaHidden: undefined,
})

const { t } = useLocale()
const slide = ref<HTMLElement | null>(null)
const { state, isHidden, entering } = useCarouselSlide(slide, () => props.ariaHidden)
const nameAttrs = computed(() => {
    const item = state.value
    return resolveFieldName(props, item
        ? t('carousel.slidePosition', { current: item.index + 1, total: item.total })
        : undefined)
})
const itemClass = computed(() => cn('flex-none w-full h-full', entering.value && 'overflow-clip', props.class))
</script>

<template>
    <div
        ref="slide"
        :class="itemClass"
        role="group"
        v-bind="nameAttrs"
        :aria-roledescription="t('carousel.slide')"
        :aria-hidden="isHidden || undefined"
        :inert="isHidden || undefined"
    >
        <slot />
    </div>
</template>
