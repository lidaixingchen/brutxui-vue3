<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import { MoveHorizontal } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { beforeAfterHandleVariants } from './before-after-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'

const DEFAULT_SLIDER_POSITION = 50
const SLIDER_MIN = 0
const SLIDER_MAX = 100
const SLIDER_STEP = 1
const SLIDER_PAGE_STEP = 10

interface BeforeAfterProps {
    before: string
    after: string
    beforeAlt?: string
    afterAlt?: string
    modelValue?: number
    defaultValue?: number
    disabled?: boolean
    orientation?: 'horizontal' | 'vertical'
    class?: string
    iconSize?: IconSize
}

const props = withDefaults(defineProps<BeforeAfterProps>(), {
    beforeAlt: undefined,
    afterAlt: undefined,
    modelValue: undefined,
    defaultValue: DEFAULT_SLIDER_POSITION,
    disabled: false,
    orientation: 'horizontal',
    class: undefined,
    iconSize: 'md',
})

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const { t } = useLocale()
const prefersReducedMotion = useReducedMotion()

const beforeImage = ref<HTMLImageElement | null>(null)
const imageRatio = ref<string>()

function syncImageRatio(img: HTMLImageElement) {
    if (img.naturalWidth && img.naturalHeight) {
        imageRatio.value = `${img.naturalWidth} / ${img.naturalHeight}`
    }
}

watch(beforeImage, (img) => {
    if (img?.complete) syncImageRatio(img)
}, { flush: 'post' })

function handleImageLoad(event: Event) {
    const img = beforeImage.value
    if (img && event.currentTarget === img) syncImageRatio(img)
}

const aspectRatio = computed(() =>
    imageRatio.value ?? (props.orientation === 'vertical' ? '9 / 16' : '16 / 9')
)

const resolvedBeforeAlt = computed(() => props.beforeAlt ?? t('beforeAfter.before'))
const resolvedAfterAlt = computed(() => props.afterAlt ?? t('beforeAfter.after'))

function normalizeSliderValue(value: number): number {
    return Math.min(SLIDER_MAX, Math.max(SLIDER_MIN, Number(value) || SLIDER_MIN))
}

const localSliderValue = ref(normalizeSliderValue(props.defaultValue))
const controlledSliderValue = computed(() => props.modelValue === undefined
    ? undefined
    : normalizeSliderValue(props.modelValue))
const sliderValue = computed(() => controlledSliderValue.value ?? localSliderValue.value)

watch(controlledSliderValue, (value, previousValue) => {
    if (value === undefined && previousValue !== undefined) localSliderValue.value = previousValue
})

async function handleSliderInput(event: Event) {
    const input = event.currentTarget as HTMLInputElement
    const value = Math.round(input.valueAsNumber)
    if (!props.disabled && value !== sliderValue.value) {
        if (controlledSliderValue.value === undefined) localSliderValue.value = value
        emit('update:modelValue', value)
    }

    // 浏览器先写入 range 的 value。父级保留原值时，Vue 不会重新写入同一个绑定值。
    await nextTick()
    if (input.valueAsNumber !== sliderValue.value) input.valueAsNumber = sliderValue.value
}

function handleVerticalKeydown(event: KeyboardEvent) {
    if (props.orientation !== 'vertical' || props.disabled || event.defaultPrevented
        || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return

    // 垂直 range 的原生方向键和首尾键映射因浏览器而异，统一以画面顶部为起点。
    let next = sliderValue.value
    switch (event.key) {
        case 'ArrowDown':
        case 'ArrowRight': next += SLIDER_STEP; break
        case 'ArrowUp':
        case 'ArrowLeft': next -= SLIDER_STEP; break
        case 'PageUp': next += SLIDER_PAGE_STEP; break
        case 'PageDown': next -= SLIDER_PAGE_STEP; break
        case 'Home': next = SLIDER_MIN; break
        case 'End': next = SLIDER_MAX; break
        default: return
    }
    event.preventDefault()
    next = normalizeSliderValue(next)
    if (next === sliderValue.value) return

    // 让键盘和拖动走同一次输入处理，保留原生事件顺序与受控值回写。
    const input = event.currentTarget as HTMLInputElement
    input.valueAsNumber = next
    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
    input.dispatchEvent(new Event('change', { bubbles: true }))
}

const motionTransition = computed(() =>
    prefersReducedMotion.value ? '' : 'transition-[left,top,clip-path] duration-100 ease-out'
)

const clipStyle = computed(() => {
    if (props.orientation === 'vertical') {
        return { clipPath: `inset(0 0 ${SLIDER_MAX - sliderValue.value}% 0)` }
    }
    return { clipPath: `inset(0 ${SLIDER_MAX - sliderValue.value}% 0 0)` }
})

const sliderLineStyle = computed(() => {
    if (props.orientation === 'vertical') {
        return { top: `${sliderValue.value}%` }
    }
    return { left: `${sliderValue.value}%` }
})

const handleStyle = computed(() => ({
    '--before-after-handle-position': `${sliderValue.value}%`,
}))

const sliderLineClasses = computed(() =>
    cn(
        'absolute bg-brutal-fg pointer-events-none z-10',
        props.orientation === 'vertical'
            ? 'left-0 right-0 h-[4px] -translate-y-1/2'
            : 'top-0 bottom-0 w-[4px] -translate-x-1/2',
        motionTransition.value,
    )
)

const rootStyle = computed(() => ({
    aspectRatio: aspectRatio.value,
}))

const rootClasses = computed(() =>
    cn(
        'relative overflow-hidden w-full border-3 border-brutal bg-brutal-bg rounded-brutal shadow-brutal select-none',
        // 焦点态：range input 透明铺满自身无可见焦点，键盘焦点指示经 has- 变体落在容器上。
        // 组装化后 ring 与 shadow-brutal 阴影共存不互顶；配套 outline-hidden 抑制 UA 环并在 forced-colors 下承接系统环。
        'has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-brutal-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-brutal-bg has-[:focus-visible]:outline-hidden',
        props.class
    )
)

const handleClasses = computed(() =>
    cn(
        beforeAfterHandleVariants({ orientation: props.orientation }),
        motionTransition.value,
    )
)

const iconClasses = computed(() =>
    cn(
        iconSizeVariants({ size: props.iconSize }),
        'stroke-[3] text-brutal-primary-foreground',
        props.orientation === 'vertical' && 'rotate-90'
    )
)

const inputClasses = computed(() =>
    cn(
        'absolute inset-0 w-full h-full opacity-0 z-30 disabled:cursor-not-allowed',
        props.orientation === 'vertical' ? 'cursor-ns-resize' : 'cursor-ew-resize'
    )
)

const inputStyle = computed(() => {
    if (props.orientation === 'vertical') {
        return { writingMode: 'vertical-rl' as const }
    }
    return undefined
})
</script>

<template>
    <div :class="rootClasses" :style="rootStyle">
        <img
            :key="before"
            ref="beforeImage"
            :src="before"
            :alt="resolvedBeforeAlt"
            class="absolute inset-0 w-full h-full object-cover pointer-events-none"
            @load="handleImageLoad"
        >

        <div
            class="absolute inset-0 w-full h-full pointer-events-none"
            :class="motionTransition"
            :style="clipStyle"
        >
            <img
                :src="after"
                :alt="resolvedAfterAlt"
                class="absolute inset-0 w-full h-full object-cover pointer-events-none"
            >
        </div>

        <div
            :class="sliderLineClasses"
            :style="sliderLineStyle"
        />

        <div
            :class="handleClasses"
            :style="handleStyle"
        >
            <MoveHorizontal :class="iconClasses" />
        </div>

        <input
            type="range"
            step="any"
            :min="SLIDER_MIN"
            :max="SLIDER_MAX"
            :value="sliderValue"
            :disabled="disabled"
            :aria-label="t('beforeAfter.comparisonSlider')"
            :aria-orientation="orientation"
            dir="ltr"
            :class="inputClasses"
            :style="inputStyle"
            @keydown="handleVerticalKeydown"
            @input="handleSliderInput"
        >
    </div>
</template>
