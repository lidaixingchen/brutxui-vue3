<script setup lang="ts">
import { ref, shallowRef, computed, watch, onMounted } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import type { TextElementAttributes } from '@/lib/native-element-attributes'
import { useMotionVisibility } from '@/lib/motion-visibility'
import { splitGraphemes } from '@/lib/graphemes'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { typewriterTextVariants } from './typewriter-text-variants'

type TypewriterTextVariantProps = VariantProps<typeof typewriterTextVariants>

interface TypewriterTextProps extends /* @vue-ignore */ TextElementAttributes {
    /** 要显示的文本 */
    text: string
    /** 打字速度（毫秒/字符） */
    speed?: number
    /** 开始延迟（毫秒） */
    delay?: number
    /** 是否循环播放 */
    loop?: boolean
    /** 暂停在当前字符 */
    paused?: boolean
    /** 是否显示光标 */
    cursor?: boolean
    /** 文本尺寸 */
    size?: NonNullable<TypewriterTextVariantProps['size']>
    /** 文本粗细 */
    weight?: NonNullable<TypewriterTextVariantProps['weight']>
    /** 自定义类名 */
    class?: string
}

const props = withDefaults(defineProps<TypewriterTextProps>(), {
    speed: 50,
    delay: 0,
    loop: false,
    paused: false,
    cursor: true,
    size: 'default',
    weight: 'normal',
    class: undefined,
})

const emit = defineEmits<{
    complete: []
    start: []
}>()

const container = ref<HTMLSpanElement | null>(null)
const reduced = useReducedMotion()
const instant = computed(() => reduced.value || !Number.isFinite(props.speed) || props.speed <= 0)
const delay = computed(() => Number.isFinite(props.delay) ? Math.max(0, props.delay) : 0)
const chars = computed(() => splitGraphemes(props.text))
const phase = ref<'idle' | 'waiting' | 'typing' | 'complete'>('idle')
const typed = shallowRef({ prefix: '', count: 0 })

const partial = computed(() => phase.value === 'waiting' || phase.value === 'typing')
const enabled = computed(() => !instant.value && (partial.value || (phase.value === 'complete' && props.loop)))
const visible = useMotionVisibility(container, enabled)
const playing = computed(() => visible.value && enabled.value && !props.paused)

function complete() {
    if (phase.value === 'waiting') emit('start')
    phase.value = 'complete'
    emit('complete')
}

function prepare() {
    phase.value = props.text ? 'waiting' : 'idle'
    typed.value = { prefix: '', count: 0 }
    if (instant.value && partial.value) complete()
}

function advance() {
    const continuing = phase.value === 'typing'
    if (!continuing) {
        phase.value = 'typing'
        emit('start')
    }
    // 单个字素的每一轮都得到相同前缀，仍是独立的播放步骤。
    const { prefix, count } = continuing ? typed.value : { prefix: '', count: 0 }
    typed.value = { prefix: prefix + chars.value[count], count: count + 1 }
    if (typed.value.count === chars.value.length) complete()
}

onMounted(prepare)
watch(() => props.text, prepare)
watch(instant, value => {
    if (value && partial.value) complete()
})

// 一次只安排下一个字或下一轮。暂停和隐藏保留当前前缀，修改文字时从首字开始。
watch([playing, phase, typed, delay, () => props.speed, () => props.loop, () => props.text], ([active, state], _, onCleanup) => {
    if (!active) return
    const wait = state === 'typing' ? props.speed
        : state === 'complete' ? Math.max(props.speed, delay.value) : delay.value
    if (wait === 0) {
        advance()
        return
    }
    const timer = setTimeout(advance, wait)
    onCleanup(() => clearTimeout(timer))
}, { flush: 'post' })

const classes = computed(() =>
    cn('brutx-typewriter', typewriterTextVariants({ size: props.size, weight: props.weight }), props.class)
)
</script>

<template>
    <span ref="container" :class="classes">
        <span class="relative block min-w-0">
            <span aria-live="polite" aria-atomic="true" :class="{ 'opacity-0': partial }">{{ text }}</span>
            <span
                v-if="partial"
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 select-none"
            >{{ typed.prefix }}<span
                v-if="cursor"
                class="animate-blink relative after:absolute after:bottom-0 after:h-[1em] after:border-s-2 after:border-current"
                :style="{ animationPlayState: playing ? 'running' : 'paused' }"
            /><span class="invisible">{{ text.slice(typed.prefix.length) }}</span></span>
        </span>
    </span>
</template>

<style>
@keyframes brutx-typewriter-blink {
    0%, 50% {
        opacity: 1;
    }
    51%, 100% {
        opacity: 0;
    }
}

.brutx-typewriter .animate-blink {
    animation: brutx-typewriter-blink 1s infinite;
}

@media (prefers-reduced-motion: reduce) {
    .brutx-typewriter .animate-blink {
        animation: none;
    }
}
</style>
