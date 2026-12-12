<script setup lang="ts">
import { computed, ref, useAttrs, useId } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import {
    SliderRoot as SliderRootPrimitive,
    SliderTrack as SliderTrackPrimitive,
    SliderRange as SliderRangePrimitive,
    SliderThumb as SliderThumbPrimitive,
    useDirection,
} from 'reka-ui'
import { cn } from '@/lib/utils'
import {
    sliderRootVariants,
    sliderTrackVariants,
    sliderThumbVariants,
    sliderThumbNotchVariants,
    sliderRangeVariants,
    sliderMarkVariants,
    sliderTooltipVariants,
} from './slider-variants'

type SliderRootVariantProps = VariantProps<typeof sliderRootVariants>
type SliderTrackVariantProps = VariantProps<typeof sliderTrackVariants>
type SliderThumbVariantProps = VariantProps<typeof sliderThumbVariants>

interface SliderProps {
    modelValue?: number[]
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
    marks?: number[]
    showTooltip?: boolean
    class?: string
}

const props = withDefaults(defineProps<SliderProps>(), {
    modelValue: undefined,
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

const focusedThumb = ref(-1)
const hoveredThumb = ref(-1)
const activeThumb = computed(() => focusedThumb.value >= 0 ? focusedThumb.value : hoveredThumb.value)
const tooltipId = `slider-tooltip-${useId()}`

const rootClasses = computed(() =>
    cn(sliderRootVariants({ orientation: props.orientation }), props.class)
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

const tooltipClasses = computed(() =>
    cn(sliderTooltipVariants())
)

function valueToPercentage(value: number): number {
    const range = props.max - props.min
    if (range <= 0) return 0
    const pct = ((value - props.min) / range) * 100
    return Math.min(100, Math.max(0, pct))
}

const attrs = useAttrs()
const inheritedDirection = useDirection()

function horizontalStartEdge(): 'left' | 'right' {
    const rtl = (attrs.dir || inheritedDirection.value) === 'rtl'
    const inverted = attrs.inverted === '' || Boolean(attrs.inverted)
    return rtl === inverted ? 'left' : 'right'
}

function markStyle(mark: number): Record<string, string> {
    const pct = valueToPercentage(mark)
    if (props.orientation === 'vertical') {
        return {
            bottom: `${pct}%`,
            left: '50%',
            transform: 'translate(-50%, 50%)',
        }
    }
    const edge = horizontalStartEdge()
    return {
        [edge]: `${pct}%`,
        top: '50%',
        transform: edge === 'left' ? 'translate(-50%, -50%)' : 'translate(50%, -50%)',
    }
}

function clampPct(pct: number): number {
    return Math.max(0, Math.min(100, pct))
}

function rangeStyle(values: number[] | null | undefined): Record<string, string> | undefined {
    if (!values || values.length === 0) return undefined
    const low = values.length === 1 ? props.min : Math.min(...values)
    const high = values.length === 1 ? values[0] : Math.max(...values)
    const lowPct = clampPct(valueToPercentage(low))
    const highPct = clampPct(valueToPercentage(high))
    if (props.orientation === 'vertical') {
        return {
            bottom: `${lowPct}%`,
            height: `${Math.max(0, highPct - lowPct)}%`,
        }
    }
    return {
        [horizontalStartEdge()]: `${lowPct}%`,
        width: `${Math.max(0, highPct - lowPct)}%`,
    }
}

function tooltipTextFor(values: number[] | null | undefined): string {
    if (activeThumb.value < 0 || !values || values.length === 0) return ''
    const value = values[activeThumb.value]
    return value === undefined ? '' : String(value)
}

function tooltipStyleFor(values: number[] | null | undefined): Record<string, string> | undefined {
    if (activeThumb.value < 0 || !values || values.length === 0) return undefined
    const value = values[activeThumb.value]
    if (value === undefined) return undefined
    const pct = valueToPercentage(value)
    const style: Record<string, string> = { transform: '' }
    if (props.orientation === 'vertical') {
        style.bottom = `${pct}%`
        style.left = '0'
        style.transform = 'translate(-100%, 50%)'
    } else {
        const edge = horizontalStartEdge()
        style[edge] = `${pct}%`
        style.top = '0'
        style.transform = `translate(${edge === 'left' ? -pct : pct}%, -100%)`
    }
    return style
}

function handleThumbFocus(index: number) {
    focusedThumb.value = index
}
function handleThumbBlur(index: number) {
    if (focusedThumb.value === index) {
        focusedThumb.value = -1
    }
}
function handleThumbPointerEnter(index: number) {
    hoveredThumb.value = index
}
function handleThumbPointerLeave(index: number) {
    if (hoveredThumb.value === index) {
        hoveredThumb.value = -1
    }
}

function thumbDescription(index: number): string | undefined {
    const descriptionIds: string[] = []
    if (props.ariaDescribedby) descriptionIds.push(props.ariaDescribedby)
    if (props.showTooltip && activeThumb.value === index) descriptionIds.push(tooltipId)
    return descriptionIds.join(' ') || undefined
}

function thumbValueText(index: number): string | undefined {
    const value: number | undefined = effectiveModelValue.value[index]
    return value === undefined ? undefined : props.getValueText?.(value, index)
}
</script>

<template>
    <SliderRootPrimitive
        :model-value="effectiveModelValue"
        :min="min"
        :max="max"
        :step="step"
        :disabled="disabled"
        :orientation="orientation"
        :aria-label="ariaLabel"
        :class="rootClasses"
        @update:model-value="emit('update:modelValue', $event ?? [])"
    >
        <template #default="{ modelValue: slotValues }">
            <SliderTrackPrimitive :class="trackClasses">
                <SliderRangePrimitive :class="rangeClasses" :style="rangeStyle(slotValues)" />
                <span
                    v-for="(mark, index) in marks"
                    :key="`mark-${index}`"
                    :class="markClasses"
                    :style="markStyle(mark)"
                    data-slider-mark
                    aria-hidden="true"
                />
            </SliderTrackPrimitive>
            <SliderThumbPrimitive
                v-for="(_, index) in thumbCount"
                :key="index"
                :class="thumbClasses"
                :aria-label="ariaLabel ? (thumbCount > 1 ? `${ariaLabel} ${index + 1}` : ariaLabel) : undefined"
                :aria-labelledby="ariaLabelledby"
                :aria-describedby="thumbDescription(index)"
                :aria-valuetext="thumbValueText(index)"
                @focus="handleThumbFocus(index)"
                @blur="handleThumbBlur(index)"
                @pointerenter="handleThumbPointerEnter(index)"
                @pointerleave="handleThumbPointerLeave(index)"
            >
                <span :class="notchClasses" data-slider-thumb-notch aria-hidden="true" />
            </SliderThumbPrimitive>
            <span
                v-if="showTooltip && activeThumb >= 0"
                :id="tooltipId"
                :class="tooltipClasses"
                :style="tooltipStyleFor(slotValues)"
                role="tooltip"
            >{{ tooltipTextFor(slotValues) }}</span>
        </template>
    </SliderRootPrimitive>
</template>
