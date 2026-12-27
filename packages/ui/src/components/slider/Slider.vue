<script setup lang="ts">
import { computed, shallowRef, useId, useTemplateRef } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import {
    SliderRoot as SliderRootPrimitive,
    SliderTrack as SliderTrackPrimitive,
    SliderRange as SliderRangePrimitive,
    SliderThumb as SliderThumbPrimitive,
} from 'reka-ui'
import { NativeFormFields, nativeFormId } from '@/lib/native-form-fields'
import { cn } from '@/lib/utils'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import type { FormControlAttributes } from '@/lib/field-attributes'
import { usePrimitiveDirection } from '@/lib/primitive-direction'
import SliderTooltip from './SliderTooltip.vue'
import {
    sliderRootVariants,
    sliderTrackVariants,
    sliderThumbVariants,
    sliderThumbNotchVariants,
    sliderRangeVariants,
    sliderMarkVariants,
} from './slider-variants'

type SliderRootVariantProps = VariantProps<typeof sliderRootVariants>
type SliderTrackVariantProps = VariantProps<typeof sliderTrackVariants>
type SliderThumbVariantProps = VariantProps<typeof sliderThumbVariants>

interface SliderProps extends /* @vue-ignore */ FormControlAttributes {
    modelValue?: number[]
    name?: string
    required?: boolean
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    ariaLabel?: string
    ariaLabelledby?: string
    ariaDescribedby?: string
    getValueText?: (value: number, index: number) => string
    size?: NonNullable<SliderTrackVariantProps['size']>
    variant?: NonNullable<SliderThumbVariantProps['variant']>
    orientation?: NonNullable<SliderRootVariantProps['orientation']>
    dir?: 'ltr' | 'rtl'
    inverted?: boolean
    marks?: number[]
    showTooltip?: boolean
    class?: string
}

const props = withDefaults(defineProps<SliderProps>(), {
    modelValue: undefined,
    name: undefined,
    required: false,
    min: 0,
    max: 100,
    step: 1,
    disabled: false,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    getValueText: undefined,
    size: 'default',
    variant: 'default',
    orientation: 'horizontal',
    dir: undefined,
    inverted: false,
    marks: undefined,
    showTooltip: false,
    class: undefined,
})

const emit = defineEmits<{ 'update:modelValue': [value: number[]] }>()

// 归一化 modelValue：空数组/undefined 时回退为 [min]，保证 thumb 数量、SliderRoot 与对外暴露值一致
const effectiveModelValue = computed<number[]>(() =>
    props.modelValue && props.modelValue.length > 0 ? props.modelValue : [props.min]
)

const thumbCount = computed(() => effectiveModelValue.value.length)

defineExpose({
    currentValue: effectiveModelValue,
    setValue: (value: number[]) => emit('update:modelValue', value),
})

interface ThumbTarget {
    index: number
    element: HTMLElement
}

const focusedThumb = shallowRef<ThumbTarget>()
const hoveredThumb = shallowRef<ThumbTarget>()
const activeThumb = computed(() => {
    if (!props.showTooltip || props.disabled) return undefined
    return focusedThumb.value ?? hoveredThumb.value
})
const tooltipId = `slider-tooltip-${useId()}`

const rootClasses = computed(() =>
    cn(sliderRootVariants({ orientation: props.orientation, size: props.size }), props.class)
)

const trackClasses = computed(() =>
    cn(sliderTrackVariants({ size: props.size, orientation: props.orientation }))
)

const thumbClasses = computed(() =>
    cn(sliderThumbVariants({ size: props.size, variant: props.variant }))
)

const notchClasses = computed(() =>
    cn(sliderThumbNotchVariants({ orientation: props.orientation, size: props.size }))
)

const rangeClasses = computed(() =>
    cn(sliderRangeVariants({ variant: props.variant, orientation: props.orientation }))
)

const markClasses = computed(() =>
    cn(sliderMarkVariants({ orientation: props.orientation }))
)

const filledMarkClasses = computed(() =>
    cn(sliderMarkVariants({ orientation: props.orientation, variant: props.variant }))
)

function valueToPercentage(value: number): number {
    const range = props.max - props.min
    if (range <= 0) return 0
    const pct = ((value - props.min) / range) * 100
    return Math.min(100, Math.max(0, pct))
}

const slider = useTemplateRef('slider')
const direction = usePrimitiveDirection(() => props.dir, () => {
    const root = slider.value as (typeof slider.value & { $el: Node }) | null
    return root?.$el.parentElement
})

function startEdge() {
    if (props.orientation === 'vertical') return props.inverted ? 'top' : 'bottom'
    const rtl = direction.value === 'rtl'
    return rtl === props.inverted ? 'left' : 'right'
}

function markStyle(mark: number): Record<string, string> {
    const pct = valueToPercentage(mark)
    const edge = startEdge()
    if (props.orientation === 'vertical') {
        return {
            [edge]: `${pct}%`,
            left: '50%',
            transform: edge === 'top' ? 'translate(-50%, -50%)' : 'translate(-50%, 50%)',
        }
    }
    return {
        [edge]: `${pct}%`,
        top: '50%',
        transform: edge === 'left' ? 'translate(-50%, -50%)' : 'translate(50%, -50%)',
    }
}

function filledBounds(values: number[]) {
    return {
        low: values.length === 1 ? props.min : Math.min(...values),
        high: Math.max(...values),
    }
}

function isMarkFilled(mark: number, values: number[] | null | undefined) {
    if (!values?.length) return false
    const { low, high } = filledBounds(values)
    return low <= mark && mark <= high
}

function rangeStyle(values: number[] | null | undefined): Record<string, string> | undefined {
    if (!values || values.length === 0) return undefined
    const { low, high } = filledBounds(values)
    const lowPct = valueToPercentage(low)
    const highPct = valueToPercentage(high)
    return {
        [startEdge()]: `${lowPct}%`,
        [props.orientation === 'vertical' ? 'height' : 'width']: `${Math.max(0, highPct - lowPct)}%`,
    }
}

function thumbTarget(index: number, event: Event): ThumbTarget {
    return { index, element: event.currentTarget as HTMLElement }
}

function clearFocus(index: number) {
    if (focusedThumb.value?.index === index) focusedThumb.value = undefined
}

function clearHover(index: number) {
    if (hoveredThumb.value?.index === index) hoveredThumb.value = undefined
}

// 移除滑钮或切换轨道方向时，浏览器可能不会触发 blur 和 pointerleave。
function clearThumb(index: number) {
    clearFocus(index)
    clearHover(index)
}

function thumbDescription(index: number): string | undefined {
    const descriptionIds: string[] = []
    if (props.ariaDescribedby) descriptionIds.push(props.ariaDescribedby)
    if (activeThumb.value?.index === index) descriptionIds.push(tooltipId)
    return descriptionIds.join(' ') || undefined
}

function thumbValueText(index: number): string | undefined {
    const value: number | undefined = effectiveModelValue.value[index]
    return value === undefined ? undefined : props.getValueText?.(value, index)
}

const rootAttrs = computed(() => ({ 'aria-label': props.ariaLabel } satisfies NativeElementAttributes))
const markAttrs = { 'data-slider-mark': '', 'aria-hidden': 'true' } satisfies NativeElementAttributes
const notchAttrs = { 'data-slider-thumb-notch': '', 'aria-hidden': 'true' } satisfies NativeElementAttributes

function thumbAttrs(index: number) {
    const { ariaLabel } = props
    return {
        'aria-label': ariaLabel && thumbCount.value > 1 ? `${ariaLabel} ${index + 1}` : ariaLabel || undefined,
        'aria-labelledby': props.ariaLabelledby,
        'aria-describedby': thumbDescription(index),
        'aria-valuetext': thumbValueText(index),
        onFocus: event => { focusedThumb.value = thumbTarget(index, event) },
        onBlur: () => clearFocus(index),
        onPointerenter: event => { hoveredThumb.value = thumbTarget(index, event) },
        onPointerleave: () => clearHover(index),
    } satisfies NativeElementAttributes
}
</script>

<template>
    <SliderRootPrimitive
        ref="slider"
        :dir="direction"
        :model-value="effectiveModelValue"
        :min="min"
        :max="max"
        :step="step"
        :disabled="disabled"
        :orientation="orientation"
        :inverted="inverted"
        v-bind="rootAttrs"
        :class="rootClasses"
        @update:model-value="emit('update:modelValue', $event ?? [])"
    >
        <template #default="{ modelValue: slotValues }">
            <SliderTrackPrimitive :class="trackClasses">
                <SliderRangePrimitive :class="rangeClasses" :style="rangeStyle(slotValues)" />
                <span
                    v-for="(mark, index) in marks"
                    :key="`mark-${index}`"
                    :class="isMarkFilled(mark, slotValues) ? filledMarkClasses : markClasses"
                    :style="markStyle(mark)"
                    v-bind="markAttrs"
                />
            </SliderTrackPrimitive>
            <SliderThumbPrimitive
                v-for="(_, index) in thumbCount"
                :key="index"
                :class="thumbClasses"
                v-bind="thumbAttrs(index)"
                @vue:before-unmount="clearThumb(index)"
            >
                <span :class="notchClasses" v-bind="notchAttrs" />
            </SliderThumbPrimitive>
            <SliderTooltip
                v-if="activeThumb && slotValues"
                :id="tooltipId"
                :anchor="activeThumb.element"
                :orientation="orientation"
                :value="slotValues[activeThumb.index]"
            />
            <NativeFormFields
                v-if="name"
                :name="name"
                :value="slotValues"
                :form="nativeFormId($attrs.form)"
                :required="required"
                :disabled="disabled"
                :step="step"
            />
        </template>
    </SliderRootPrimitive>
</template>
