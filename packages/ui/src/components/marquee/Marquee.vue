<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, ref } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { getMutationObserverCtor } from '@/lib/env'
import { CONTROL_SELECTOR } from '@/lib/tab-stops'
import { cn } from '@/lib/utils'
import { marqueeContainerVariants, marqueeTrackVariants } from './marquee-variants'

type MarqueeContainerVariantProps = VariantProps<typeof marqueeContainerVariants>

const DEFAULT_SPEED = 20
const MIN_SPEED_SECONDS = 0.1
const LIVE_CONTENT_SELECTOR = [CONTROL_SELECTOR, 'form', 'fieldset', 'object', 'output', 'embed', 'audio', 'video', 'canvas'].join(', ')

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

const hasLiveContent = ref(false)

const containerClasses = computed(() =>
    cn(
        marqueeContainerVariants({
            fade: props.fade && !hasLiveContent.value,
            interactive: hasLiveContent.value,
            variant: props.variant,
            size: props.size,
        }),
        props.class
    )
)

const trackClasses = computed(() =>
    cn(
        marqueeTrackVariants({
            direction: hasLiveContent.value ? null : props.direction,
            interactive: hasLiveContent.value,
            pauseOnHover: props.pauseOnHover,
            paused: props.paused,
        }),
        'motion-reduce:animate-none!',
    )
)

const cloneTrackClasses = computed(() => cn(
    trackClasses.value,
    hasLiveContent.value ? 'hidden' : 'translate-x-full motion-reduce:hidden'
))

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

    // 交互控件、媒体和自定义元素拥有自身状态，只在原轨道静态呈现。
    hasLiveContent.value = !!source.querySelector(LIVE_CONTENT_SELECTOR)
        || Array.from(source.querySelectorAll('*')).some(node => node.localName.includes('-'))
    if (hasLiveContent.value) {
        if (target.hasChildNodes()) target.replaceChildren()
        return
    }

    const range = source.ownerDocument.createRange()
    range.selectNodeContents(source)
    const snapshot = range.cloneContents()
    for (const element of snapshot.querySelectorAll('[id]')) element.removeAttribute('id')
    target.replaceChildren(snapshot)
}

function observeTrack() {
    if (trackObserver) return
    syncCloneTrack()
    const Observer = getMutationObserverCtor()
    if (!sourceTrack.value || !Observer) return
    trackObserver = new Observer(syncCloneTrack)
    trackObserver.observe(sourceTrack.value, {
        attributes: true,
        characterData: true,
        childList: true,
        subtree: true,
    })
}

function detachTrack() {
    trackObserver?.disconnect()
    trackObserver = undefined
}

onMounted(observeTrack)
onActivated(observeTrack)
onDeactivated(detachTrack)
onBeforeUnmount(detachTrack)
</script>

<template>
    <div :class="containerClasses" :style="containerStyle">
        <div ref="sourceTrack" :class="trackClasses">
            <slot />
        </div>
        <div ref="cloneTrack" :class="cloneTrackClasses" aria-hidden="true" inert />
    </div>
</template>
