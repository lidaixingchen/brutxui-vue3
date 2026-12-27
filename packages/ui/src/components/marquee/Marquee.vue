<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { getMutationObserverCtor } from '@/lib/env'
import { cn } from '@/lib/utils'
import { marqueeContainerVariants, marqueeTrackVariants } from './marquee-variants'

type MarqueeContainerVariantProps = VariantProps<typeof marqueeContainerVariants>

const DEFAULT_SPEED = 20
const MIN_SPEED_SECONDS = 0.1
const FORM_ASSOCIATED_ELEMENTS = 'button, fieldset, input, object, output, select, textarea'

interface MarqueeProps extends /* @vue-ignore */ TextElementAttributes {
    direction?: 'left' | 'right'
    speed?: number
    pauseOnHover?: boolean
    /** 在当前位置暂停两条轨道。 */
    paused?: boolean
    fade?: boolean
    variant?: NonNullable<MarqueeContainerVariantProps['variant']>
    size?: NonNullable<MarqueeContainerVariantProps['size']>
    class?: string
}

const props = withDefaults(defineProps<MarqueeProps>(), {
    direction: 'left',
    speed: DEFAULT_SPEED,
    pauseOnHover: false,
    paused: false,
    fade: false,
    variant: 'default',
    size: 'default',
    class: undefined,
})

const containerClasses = computed(() =>
    cn(
        marqueeContainerVariants({
            fade: props.fade || undefined,
            variant: props.variant,
            size: props.size,
        }),
        props.class
    )
)

const trackClasses = computed(() =>
    cn(
        marqueeTrackVariants({
            direction: props.direction,
            pauseOnHover: props.pauseOnHover,
            paused: props.paused,
        }),
        'motion-reduce:animate-none!',
    )
)

const cloneTrackClasses = computed(() => cn(trackClasses.value, 'translate-x-full motion-reduce:hidden'))

const containerStyle = computed(() => {
    const validSpeed = typeof props.speed === 'number' && Number.isFinite(props.speed) ? props.speed : DEFAULT_SPEED
    return {
        '--speed': `${Math.max(validSpeed, MIN_SPEED_SECONDS)}s`,
    }
})

const sourceTrack = ref<HTMLElement | null>(null)
const cloneTrack = ref<HTMLElement | null>(null)
let trackObserver: MutationObserver | undefined

function syncCloneTrack() {
    const source = sourceTrack.value
    const target = cloneTrack.value
    if (!source || !target) return

    const range = source.ownerDocument.createRange()
    range.selectNodeContents(source)
    const snapshot = range.cloneContents()

    // 装饰轨道加入页面前，移除重复 ID 并解除原生控件和表单关联自定义元素的表单归属。
    for (const element of snapshot.querySelectorAll('*')) {
        element.removeAttribute('id')
        if (element.matches(FORM_ASSOCIATED_ELEMENTS) || element.localName.includes('-')) {
            element.removeAttribute('name')
            element.setAttribute('form', '')
        }
    }

    // 控件的选中状态可独立于 DOM 属性。副本中的单选框在解除分组后再同步状态。
    const clonedInputs = snapshot.querySelectorAll('input')
    source.querySelectorAll('input').forEach((original, index) => {
        const clone = clonedInputs[index]
        clone.checked = original.checked
        clone.indeterminate = original.indeterminate
    })

    // select 的选中状态记录在 option 上。
    const clonedSelects = snapshot.querySelectorAll('select')
    source.querySelectorAll('select').forEach((original, index) => {
        const clone = clonedSelects[index]
        if (original.multiple) {
            Array.from(original.options).forEach((option, optionIndex) => {
                clone.options[optionIndex].selected = option.selected
            })
        } else {
            clone.selectedIndex = original.selectedIndex
        }
    })

    target.replaceChildren(snapshot)
}

onMounted(() => {
    syncCloneTrack()
    const MutationObserverCtor = getMutationObserverCtor()
    if (sourceTrack.value && MutationObserverCtor) {
        trackObserver = new MutationObserverCtor(syncCloneTrack)
        trackObserver.observe(sourceTrack.value, {
            attributes: true,
            characterData: true,
            childList: true,
            subtree: true,
        })
    }
})

onBeforeUnmount(() => trackObserver?.disconnect())
</script>

<template>
    <div :class="containerClasses" :style="containerStyle">
        <div ref="sourceTrack" :class="trackClasses" @input="syncCloneTrack" @change="syncCloneTrack">
            <slot />
        </div>
        <div ref="cloneTrack" :class="cloneTrackClasses" aria-hidden="true" inert />
    </div>
</template>
