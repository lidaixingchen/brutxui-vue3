<script setup lang="ts">
import { ref, computed, nextTick, watch } from 'vue'
import { ImageOff, LoaderCircle, LockKeyhole, MoveHorizontal } from '@lucide/vue'
import { resolveFieldName, type ElementLabelAttributes } from '@/lib/field-attributes'
import { ImageFeedback } from '@/lib/image-feedback'
import { useImageRequest } from '@/lib/image-request'
import { cn } from '@/lib/utils'
import { useLocale } from '@/composables/useLocale'
import { useReducedMotion } from '@/composables/useReducedMotion'
import { beforeAfterHandleVariants, beforeAfterNoticeVariants } from './before-after-variants'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'

const DEFAULT_SLIDER_POSITION = 50
const SLIDER_MIN = 0
const SLIDER_MAX = 100
const SLIDER_STEP = 1
const SLIDER_PAGE_STEP = 10

interface BeforeAfterProps extends /* @vue-ignore */ ElementLabelAttributes {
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
    ariaLabel?: string
    ariaLabelledby?: string
    ariaDescribedby?: string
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
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
})

const emit = defineEmits<{ 'update:modelValue': [value: number] }>()

const { t } = useLocale()
const nameAttrs = computed(() => resolveFieldName(props, t('beforeAfter.comparisonSlider')))
const prefersReducedMotion = useReducedMotion()

const beforeImage = ref<HTMLImageElement | null>(null)
const afterImage = ref<HTMLImageElement | null>(null)
const { imageAttrs: beforeAttrs, hasError: beforeFailed, isLoading: beforeLoading }
    = useImageRequest(beforeImage, () => props.before)
const { imageAttrs: afterAttrs, hasError: afterFailed, isLoading: afterLoading }
    = useImageRequest(afterImage, () => props.after)
const beforeReady = computed(() => !beforeFailed.value && !beforeLoading.value)
const afterReady = computed(() => !afterFailed.value && !afterLoading.value)
const canCompare = computed(() => beforeReady.value && afterReady.value)
const failed = computed(() => beforeFailed.value || afterFailed.value)

const imageRatio = ref<string>()
// 换源时保留画布尺寸，只有底图加载失败时才改用上层图片的比例。
watch([beforeReady, beforeFailed, afterReady], ([ready, unavailable, fallbackReady]) => {
    const image = ready ? beforeImage.value : unavailable && fallbackReady ? afterImage.value : null
    if (image?.naturalWidth && image.naturalHeight) {
        imageRatio.value = `${image.naturalWidth} / ${image.naturalHeight}`
    }
}, { flush: 'post' })

const aspectRatio = computed(() =>
    imageRatio.value ?? (props.orientation === 'vertical' ? '9 / 16' : '16 / 9')
)

const resolvedBeforeAlt = computed(() => props.beforeAlt ?? t('beforeAfter.before'))
const resolvedAfterAlt = computed(() => props.afterAlt ?? t('beforeAfter.after'))
const combinedAlt = computed(() => [resolvedBeforeAlt.value, resolvedAfterAlt.value].filter(Boolean).join(' / '))
const missingAlt = computed(() => beforeReady.value ? resolvedAfterAlt.value : resolvedBeforeAlt.value)
const notice = computed(() => {
    if (beforeFailed.value) return t('beforeAfter.beforeUnavailable')
    if (afterFailed.value) return t('beforeAfter.afterUnavailable')
    return t('image.loading')
})
const noticeClasses = computed(() => beforeAfterNoticeVariants({ failed: failed.value }))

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
        'relative [container-type:size] overflow-hidden w-full border-3 border-brutal bg-brutal-bg rounded-brutal shadow-brutal select-none',
        // 焦点态：range input 透明铺满自身无可见焦点，键盘焦点指示经 has- 变体落在容器上。
        // 组装化后 ring 与 shadow-brutal 阴影共存不互顶；配套 outline-hidden 抑制 UA 环并在 forced-colors 下承接系统环。
        'has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-brutal-ring has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-brutal-bg has-[:focus-visible]:outline-hidden',
        props.class
    )
)

const handleClasses = computed(() =>
    cn(
        beforeAfterHandleVariants({ orientation: props.orientation, disabled: props.disabled }),
        motionTransition.value,
    )
)

const iconClasses = computed(() =>
    cn(
        iconSizeVariants({ size: props.iconSize }),
        'max-h-full max-w-full stroke-[3]',
        !props.disabled && props.orientation === 'vertical' && 'rotate-90'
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
            v-if="beforeAttrs"
            ref="beforeImage"
            v-bind="beforeAttrs"
            :alt="resolvedBeforeAlt"
            class="absolute inset-0 w-full h-full object-cover pointer-events-none"
        >

        <div
            v-if="afterAttrs"
            class="absolute inset-0 w-full h-full pointer-events-none"
            :class="canCompare && motionTransition"
            :style="canCompare ? clipStyle : undefined"
        >
            <img
                ref="afterImage"
                v-bind="afterAttrs"
                :alt="resolvedAfterAlt"
                class="absolute inset-0 w-full h-full object-cover pointer-events-none"
            >
        </div>

        <div v-if="!beforeReady && !afterReady" class="absolute inset-0">
            <ImageFeedback
                v-if="beforeFailed && afterFailed"
                state="error"
                :label="t('image.loadFailed')"
                :alt="combinedAlt"
            />
            <ImageFeedback v-else state="loading" :label="t('image.loading')" />
        </div>
        <div v-else-if="!canCompare" role="status" :class="noticeClasses">
            <ImageOff v-if="failed" aria-hidden="true" class="size-[min(--spacing(4),40cqi,40cqb)] shrink-0" />
            <LoaderCircle v-else aria-hidden="true" class="size-[min(--spacing(4),40cqi,40cqb)] shrink-0 motion-safe:animate-spin" />
            <span class="sr-only">{{ missingAlt }} {{ notice }}</span>
            <span class="before-after-notice min-w-0 truncate" aria-hidden="true" dir="auto">{{ notice }}</span>
        </div>
        <template v-else>
            <div
                :class="sliderLineClasses"
                :style="sliderLineStyle"
            />

            <div
                :class="handleClasses"
                :style="handleStyle"
            >
                <LockKeyhole v-if="disabled" :class="iconClasses" aria-hidden="true" />
                <MoveHorizontal v-else :class="iconClasses" aria-hidden="true" />
            </div>

            <input
                type="range"
                step="any"
                :min="SLIDER_MIN"
                :max="SLIDER_MAX"
                :value="sliderValue"
                :disabled="disabled"
                v-bind="nameAttrs"
                :aria-describedby="ariaDescribedby?.trim() || undefined"
                :aria-valuetext="t('beforeAfter.afterVisible', { percent: sliderValue })"
                :aria-orientation="orientation"
                dir="ltr"
                :class="inputClasses"
                :style="inputStyle"
                @keydown="handleVerticalKeydown"
                @input="handleSliderInput"
            >
        </template>
    </div>
</template>

<style scoped>
.before-after-notice {
    display: none;
}

@container (min-width: 11rem) and (min-height: 5rem) {
    .before-after-notice {
        display: block;
    }
}
</style>
