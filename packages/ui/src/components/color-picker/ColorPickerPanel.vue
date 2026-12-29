<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
import { canHandleSelectionKey } from '@/lib/selection-keyboard'
import { cn } from '@/lib/utils'
import { scrollIntoView } from '@/lib/env'
import { pickerPanelAttrs, type PickerPanelAttributes } from '@/lib/selection-panel-name'
import { revealPanelFocus } from '@/lib/focus-visibility'
import { type ColorPreset, DEFAULT_COLOR_PRESETS } from '@/lib/default-presets'
import { HSV_PERCENT_PRECISION, HUE_DEGREES, HSV_COMPONENT_MAX, ALPHA_PRECISION } from '@/lib/defaults'
import {
    type ColorFormat,
    type HSVColor,
    formatColor,
    hsvToRgb,
    parseColor,
} from '@/lib/color'
import { useLocale } from '@/composables/useLocale'
import { useColorHistory } from '@/composables/useColorHistory'
import { colorPickerBodyVariants, colorPickerPanelVariants, colorPickerSampleClasses, colorPickerTargetClasses } from './color-picker-variants'
import ColorPickerSwatch from './ColorPickerSwatch.vue'
import ColorPickerInput from './ColorPickerInput.vue'
import ColorPickerHistory from './ColorPickerHistory.vue'
import Button from '../button/Button.vue'
import { type ColorPickerSize, normalizePresets } from './types'

interface ColorPickerPanelProps extends /* @vue-ignore */ PickerPanelAttributes {
    modelValue?: string | null
    format?: ColorFormat
    showAlpha?: boolean
    presets?: string[] | readonly ColorPreset[]
    showPresets?: boolean
    presetsLabel?: string
    showHistory?: boolean
    historyMax?: number
    historyStorageKey?: string
    showInput?: boolean
    clearable?: boolean
    size?: ColorPickerSize
}

const props = withDefaults(defineProps<ColorPickerPanelProps>(), {
    modelValue: null,
    format: 'hex',
    showAlpha: false,
    presets: () => DEFAULT_COLOR_PRESETS,
    showPresets: true,
    presetsLabel: undefined,
    showHistory: true,
    historyMax: 8,
    historyStorageKey: undefined,
    showInput: true,
    clearable: true,
    size: 'default',
})

const emit = defineEmits<{
    'update:modelValue': [value: string | null]
    confirm: [value: string | null]
    clear: []
}>()

const { t } = useLocale()
const colorInput = useTemplateRef<InstanceType<typeof ColorPickerInput>>('colorInput')
const inputGroup = useTemplateRef<HTMLDivElement>('inputGroup')
const errorId = `color-input-error-${useId()}`
const errorVisible = ref(false)

watch(() => colorInput.value?.isInvalid, invalid => {
    if (!invalid) errorVisible.value = false
})

async function showInputError() {
    errorVisible.value = true
    await nextTick()
    colorInput.value?.focus()
    if (inputGroup.value) scrollIntoView(inputGroup.value, { block: 'nearest', inline: 'nearest', behavior: 'instant' })
}

const resolvedPresetsLabel = computed(() => props.presetsLabel ?? t('colorPicker.presets'))
const resolvedHistoryLabel = computed(() => t('colorPicker.history'))
const resolvedClearHistoryLabel = computed(() => t('colorPicker.clearHistory'))
const resolvedClearLabel = computed(() => t('colorPicker.clear'))
const resolvedConfirmLabel = computed(() => t('colorPicker.confirm'))

function effectiveHex(value: string) {
    const color = parseColor(value)
    return color ? formatColor(color, 'hex', props.showAlpha) : null
}

const normalizedPresets = computed(() => normalizePresets(props.presets).map(preset => ({
    ...preset,
    normalizedValue: effectiveHex(preset.value),
})))

const DEFAULT_SLIDER_COLOR: HSVColor = { h: 0, s: HSV_COMPONENT_MAX, v: HSV_COMPONENT_MAX, a: 1 }
const draft = ref<HSVColor | null>(null)
const hsv = computed(() => draft.value ?? DEFAULT_SLIDER_COLOR)
const formattedValue = computed(() => draft.value ? formatColor(draft.value, props.format, props.showAlpha) : null)
const hexPreview = computed(() => draft.value ? formatColor(draft.value, 'hex', props.showAlpha) : null)

let lastPublished: string | null | undefined
let previewValue: string | null | undefined

watch(() => props.modelValue, (value) => {
    // 父组件回写同一值时保留滑块草稿的连续坐标。
    if (value === lastPublished) return
    lastPublished = undefined
    previewValue = undefined
    draft.value = value ? parseColor(value) : null
}, { immediate: true })

function publishValue(value: string | null) {
    lastPublished = value
    emit('update:modelValue', value)
}

function publishPreview() {
    if (colorInput.value?.isInvalid) colorInput.value.reset()
    const value = formattedValue.value
    if (value === previewValue) return
    previewValue = value
    publishValue(value)
}

const { history, addToHistory, clearHistory } = useColorHistory({
    get storageKey() { return props.historyStorageKey },
    get maxItems() { return props.historyMax },
    get enabled() { return props.showHistory },
})

const shownHistory = computed(() => props.showAlpha
    ? history.value
    : [...new Set(history.value.flatMap(color => effectiveHex(color) ?? []))])

function requestConfirmation() {
    if (colorInput.value?.isInvalid) {
        void showInputError()
        return
    }
    confirmSelection()
}

function confirmSelection() {
    // 选取同色或清除空值时，modelValue 可能不变，仍需结束文本编辑。
    if (colorInput.value?.isInvalid) colorInput.value.reset()
    const value = formattedValue.value
    const alreadyPublished = value === previewValue
    previewValue = undefined
    if (!alreadyPublished) publishValue(value)
    if (value !== null) addToHistory(value)
    emit('confirm', value)
}

const svPadEl = ref<HTMLDivElement | null>(null)
const hueSliderEl = ref<HTMLDivElement | null>(null)
const alphaSliderEl = ref<HTMLDivElement | null>(null)

interface DragSession {
    id: number
    target: 'sv' | 'hue' | 'alpha'
}
// 按 pointerId 维护独立拖拽会话（Map 支持多点触控时不同滑块互不干扰），
// pointercancel/lostpointercapture 统一清理，避免会话悬空后悬停移动误触发拖拽
const activeDrags = new Map<number, DragSession>()

function updateFromPointer(target: 'sv' | 'hue' | 'alpha', event: PointerEvent) {
    const el = target === 'sv' ? svPadEl.value : target === 'hue' ? hueSliderEl.value : alphaSliderEl.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left))
    const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top))
    if (target === 'sv') {
        draft.value = {
            ...hsv.value,
            s: Math.round((x / rect.width) * HSV_PERCENT_PRECISION) / (HSV_PERCENT_PRECISION / HSV_COMPONENT_MAX),
            v: Math.round((1 - y / rect.height) * HSV_PERCENT_PRECISION) / (HSV_PERCENT_PRECISION / HSV_COMPONENT_MAX),
        }
    } else if (target === 'hue') {
        draft.value = { ...hsv.value, h: Math.round((x / rect.width) * HUE_DEGREES) }
    } else {
        draft.value = { ...hsv.value, a: Math.round((x / rect.width) * ALPHA_PRECISION) / ALPHA_PRECISION }
    }
    publishPreview()
}

function handlePointerDown(target: 'sv' | 'hue' | 'alpha', event: PointerEvent) {
    if (event.button !== 0 || (event.pointerType !== 'touch' && !event.isPrimary)) return

    event.preventDefault()
    activeDrags.set(event.pointerId, { id: event.pointerId, target })
    const el = event.currentTarget
    if (el instanceof HTMLElement) {
        try {
            el.setPointerCapture(event.pointerId)
        } catch {
            // 指针非活跃（已释放/元素被移除）时可能抛 DOMException，忽略
        }
    }
    updateFromPointer(target, event)
}

function handlePointerMove(event: PointerEvent) {
    const session = activeDrags.get(event.pointerId)
    if (!session) return
    updateFromPointer(session.target, event)
}

function handlePointerUp(event: PointerEvent) {
    const session = activeDrags.get(event.pointerId)
    if (!session) return
    activeDrags.delete(event.pointerId)
    const el = event.currentTarget
    if (el instanceof HTMLElement) {
        try {
            el.releasePointerCapture(event.pointerId)
        } catch {
            // pointer already released
        }
    }
    // pointerup 结束整次指针操作。多键操作中，其 button 可能是最后松开的副键。
    // 多指拖拽则等到所有活动会话都结束后再确认。
    if (activeDrags.size > 0) return
    confirmSelection()
}

// 系统手势/滚动等取消指针，或指针捕获丢失：清理会话，后续悬停移动不再误触发
function handlePointerCancel(event: PointerEvent) {
    if (activeDrags.delete(event.pointerId) && activeDrags.size === 0) previewValue = undefined
}

const svBackground = computed(() => {
    const hue = hsv.value.h
    return `hsl(${hue}, 100%, 50%)`
})

const PERCENT_SCALE = 100
const alphaPercent = computed(() => hsv.value.a * PERCENT_SCALE)
const svValueText = computed(() =>
    `${t('colorPicker.saturation')} ${Math.round(hsv.value.s)}%, ${t('colorPicker.brightness')} ${Math.round(hsv.value.v)}%`
)
const trackThumbClasses = [
    'absolute top-1/2 w-2 h-6 border-2 border-brutal bg-brutal-bg -translate-x-1/2 -translate-y-1/2 pointer-events-none',
    'forced-colors:border-[CanvasText] forced-colors:bg-[Canvas]',
].join(' ')
const hueThumbStyle = computed(() => ({
    left: `${(hsv.value.h / HUE_DEGREES) * PERCENT_SCALE}%`,
}))

const alphaThumbStyle = computed(() => ({
    left: `${alphaPercent.value}%`,
}))

const svThumbStyle = computed(() => ({
    // 由 HSV_COMPONENT_MAX 派生定位，避免硬编码 100 与 updateFromPointer 的归一化漂移
    left: `${(hsv.value.s / HSV_COMPONENT_MAX) * PERCENT_SCALE}%`,
    top: `${(1 - hsv.value.v / HSV_COMPONENT_MAX) * PERCENT_SCALE}%`,
}))

const alphaTrackBackground = computed(() => {
    const rgb = hsvToRgb(hsv.value)
    const solid = `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`
    const transparent = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`
    return `linear-gradient(to right, ${transparent}, ${solid})`
})

const previewStyle = computed(() => ({
    backgroundColor: formattedValue.value ?? 'transparent',
}))

const swatchSize = computed<ColorPickerSize>(() => (props.size === 'lg' ? 'default' : 'sm'))

function handlePresetSelect(value: string) {
    const parsed = parseColor(value)
    if (!parsed) return
    draft.value = parsed
    confirmSelection()
}

function handleInputUpdate(value: string | null) {
    draft.value = value ? parseColor(value) : null
    publishPreview()
}

function handleInputConfirm(value: string | null) {
    draft.value = value ? parseColor(value) : null
    confirmSelection()
}

function handleClear() {
    draft.value = null
    emit('clear')
    confirmSelection()
}

const hasPresets = computed(() => props.showPresets && normalizedPresets.value.length > 0)
const hasHistory = computed(() => props.showHistory && shownHistory.value.length > 0)
const hasSwatches = computed(() => hasPresets.value || hasHistory.value)
const panelClasses = computed(() => cn(colorPickerPanelVariants({ swatches: hasSwatches.value })))
const bodyClasses = computed(() => cn(colorPickerBodyVariants({ swatches: hasSwatches.value })))
const footerPreviewClasses = computed(() =>
    cn(
        'col-start-1 size-10 border-3 border-brutal @max-3xs/color-picker:size-8',
        colorPickerSampleClasses,
        props.showInput && 'row-start-2 @md/color-picker:row-start-1',
        !draft.value && 'opacity-50'
    )
)
const footerActionClasses = computed(() =>
    cn(
        'col-start-2 flex flex-wrap items-center justify-end gap-2 @max-3xs/color-picker:[&>button]:px-1.5',
        '@md/color-picker:col-start-3 @md/color-picker:row-start-1',
        props.showInput ? 'row-start-2' : 'row-start-1'
    )
)

const KEY_STEP = 1
const FAST_PERCENT_STEP = 10
const FAST_HUE_STEP = 15

function handleSliderKeydown(target: DragSession['target'], event: KeyboardEvent) {
    if (!canHandleSelectionKey(event, 'slider')) return
    const { key, shiftKey } = event
    if (key === 'Enter') {
        event.preventDefault()
        requestConfirmation()
        return
    }
    const increase = key === 'ArrowRight' || key === 'ArrowUp'
    const decrease = key === 'ArrowLeft' || key === 'ArrowDown'
    if (!increase && !decrease && key !== 'Home' && key !== 'End') return
    event.preventDefault()

    const direction = increase ? 1 : -1
    const color = hsv.value
    if (target === 'hue') {
        const angle = color.h + direction * (shiftKey ? FAST_HUE_STEP : KEY_STEP)
        // 方向键沿色环循环，End 与指针拖到最右端使用相同坐标。
        const h = key === 'Home' ? 0 : key === 'End' ? HUE_DEGREES : (angle + HUE_DEGREES) % HUE_DEGREES
        draft.value = { ...color, h }
    } else {
        const step = direction * (shiftKey ? FAST_PERCENT_STEP : KEY_STEP)
        const adjust = (current: number, max: number) =>
            key === 'Home' ? 0 : key === 'End' ? max : Math.max(0, Math.min(max, current + step))
        if (target === 'alpha') {
            const alpha = adjust(Math.round(color.a * ALPHA_PRECISION), ALPHA_PRECISION)
            draft.value = { ...color, a: alpha / ALPHA_PRECISION }
        } else if (key === 'ArrowUp' || key === 'ArrowDown') {
            draft.value = { ...color, v: adjust(color.v, HSV_COMPONENT_MAX) }
        } else {
            draft.value = { ...color, s: adjust(color.s, HSV_COMPONENT_MAX) }
        }
    }
    publishPreview()
}
</script>

<template>
    <div :class="panelClasses" v-bind="pickerPanelAttrs($attrs, t('colorPicker.placeholder'))" @focusin="revealPanelFocus">
        <div :class="bodyClasses">
            <div class="min-w-0">
                <div
                    ref="svPadEl"
                    role="slider"
                    tabindex="0"
                    :aria-label="t('colorPicker.saturation')"
                    :aria-valuenow="Math.round(hsv.s)"
                    :aria-valuetext="svValueText"
                    aria-valuemin="0"
                    :aria-valuemax="HSV_COMPONENT_MAX"
                    class="relative w-full h-[clamp(--spacing(12),var(--reka-popover-content-available-height,--spacing(56))_-_--spacing(16),--spacing(40))] border-3 border-brutal cursor-crosshair"
                    :class="colorPickerTargetClasses"
                    :style="{ backgroundColor: svBackground }"
                    @pointerdown="handlePointerDown('sv', $event)"
                    @pointermove="handlePointerMove"
                    @pointerup="handlePointerUp"
                    @pointercancel="handlePointerCancel"
                    @lostpointercapture="handlePointerCancel"
                    @keydown="handleSliderKeydown('sv', $event)"
                >
                    <div class="absolute inset-0 pointer-events-none" style="background: linear-gradient(to right, #fff, rgba(255,255,255,0))" />
                    <div class="absolute inset-0 pointer-events-none" style="background: linear-gradient(to top, #000, rgba(0,0,0,0))" />
                    <div
                        class="absolute size-3 border-2 border-brutal rounded-full outline-2 outline-brutal-bg -translate-x-1/2 -translate-y-1/2 pointer-events-none forced-colors:border-[CanvasText] forced-colors:outline-[Canvas]"
                        :style="{ ...svThumbStyle, backgroundColor: hexPreview || '#fff' }"
                    />
                </div>

                <div class="mt-3 space-y-2">
                    <div
                        ref="hueSliderEl"
                        role="slider"
                        tabindex="0"
                        :aria-label="t('colorPicker.hue')"
                        :aria-valuenow="Math.round(hsv.h)"
                        :aria-valuetext="`${Math.round(hsv.h)}°`"
                        aria-valuemin="0"
                        :aria-valuemax="HUE_DEGREES"
                        class="relative h-4 w-full border-3 border-brutal cursor-pointer"
                        :class="colorPickerTargetClasses"
                        style="background: linear-gradient(to right, #f00 0%, #ff0 17%, #0f0 33%, #0ff 50%, #00f 67%, #f0f 83%, #f00 100%)"
                        @pointerdown="handlePointerDown('hue', $event)"
                        @pointermove="handlePointerMove"
                        @pointerup="handlePointerUp"
                        @pointercancel="handlePointerCancel"
                        @lostpointercapture="handlePointerCancel"
                        @keydown="handleSliderKeydown('hue', $event)"
                    >
                        <div
                            :class="trackThumbClasses"
                            :style="hueThumbStyle"
                        />
                    </div>

                    <div
                        v-if="showAlpha"
                        ref="alphaSliderEl"
                        role="slider"
                        tabindex="0"
                        :aria-label="t('colorPicker.alpha')"
                        :aria-valuenow="Math.round(alphaPercent)"
                        :aria-valuetext="`${Math.round(alphaPercent)}%`"
                        aria-valuemin="0"
                        :aria-valuemax="PERCENT_SCALE"
                        class="relative h-4 w-full border-3 border-brutal cursor-pointer"
                        :class="colorPickerTargetClasses"
                        :style="{ background: alphaTrackBackground }"
                        @pointerdown="handlePointerDown('alpha', $event)"
                        @pointermove="handlePointerMove"
                        @pointerup="handlePointerUp"
                        @pointercancel="handlePointerCancel"
                        @lostpointercapture="handlePointerCancel"
                        @keydown="handleSliderKeydown('alpha', $event)"
                    >
                        <div
                            :class="trackThumbClasses"
                            :style="alphaThumbStyle"
                        />
                    </div>
                </div>
            </div>

            <div v-if="hasSwatches" class="flex min-w-0 flex-col gap-4">
                <div v-if="hasPresets" class="min-h-0">
                    <span class="block text-xs font-bold uppercase tracking-tight text-brutal-fg mb-2">
                        {{ resolvedPresetsLabel }}
                    </span>
                    <!-- 色块为原生 button（aria-pressed 表达选中态），容器用 group 而非 listbox，
                         避免「option 语义但无 listbox 键盘导航」的半吊子实现 -->
                    <div role="group" tabindex="-1" :aria-label="resolvedPresetsLabel" class="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto scrollbar-brutal -m-1 p-1">
                        <ColorPickerSwatch
                            v-for="preset in normalizedPresets"
                            :key="preset.value"
                            :value="showAlpha ? preset.value : preset.normalizedValue ?? preset.value"
                            :label="preset.label ?? preset.value"
                            :disabled="preset.disabled"
                            :size="swatchSize"
                            :selected="preset.normalizedValue !== null && preset.normalizedValue === hexPreview"
                            @select="handlePresetSelect"
                        />
                    </div>
                </div>

                <ColorPickerHistory
                    v-if="hasHistory"
                    :history="shownHistory"
                    :model-value="hexPreview"
                    :size="swatchSize"
                    :aria-label="resolvedHistoryLabel"
                    :clear-label="resolvedClearHistoryLabel"
                    @select="handlePresetSelect"
                    @clear="clearHistory"
                />
            </div>
        </div>

        <div class="grid shrink-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-3 pt-4 @max-3xs/color-picker:gap-2 @md/color-picker:grid-cols-[auto_minmax(0,1fr)_auto]">
            <div :class="footerPreviewClasses" :style="previewStyle" />
            <div
                v-if="showInput"
                ref="inputGroup"
                class="col-span-2 row-start-1 min-w-0 @md/color-picker:col-span-1 @md/color-picker:col-start-2"
            >
                <ColorPickerInput
                    ref="colorInput"
                    :aria-describedby="errorVisible ? errorId : undefined"
                    :model-value="formattedValue"
                    :format="format"
                    :show-alpha="showAlpha"
                    :aria-label="t(`colorPicker.${format}`)"
                    :confirm-on-blur="false"
                    @update:model-value="handleInputUpdate"
                    @confirm="handleInputConfirm"
                    @invalid="showInputError"
                />
                <p
                    v-if="errorVisible"
                    :id="errorId"
                    role="alert"
                    class="mt-2 border-s-4 border-brutal-destructive ps-2 text-sm font-bold text-brutal-fg text-balance wrap-anywhere"
                >
                    {{ t('colorPicker.invalidColor') }}
                </p>
            </div>

            <div v-if="clearable || showInput" :class="footerActionClasses">
                <Button
                    v-if="clearable"
                    variant="default"
                    size="sm"
                    type="button"
                    @click="handleClear"
                >
                    {{ resolvedClearLabel }}
                </Button>
                <Button
                    variant="primary"
                    size="sm"
                    type="button"
                    @click="requestConfirmation"
                >
                    {{ resolvedConfirmLabel }}
                </Button>
            </div>
        </div>
    </div>
</template>
