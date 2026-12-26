<script setup lang="ts">
import { computed, useId, useTemplateRef, watch } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { ChevronDown, X } from '@lucide/vue'
import { PopoverRoot } from 'reka-ui'
import Button from '../button/Button.vue'
import PopoverTrigger from '../popover/PopoverTrigger.vue'
import { cn } from '@/lib/utils'
import { useElementRtl } from '@/lib/element-direction'
import { getComputedStyle, getResizeObserverCtor } from '@/lib/env'
import { useLocale } from '@/composables/useLocale'
import { type ColorPreset } from '@/lib/default-presets'
import PopoverContent from '../popover/PopoverContent.vue'
import { colorPickerControlVariants, colorPickerSampleClasses, colorPickerTriggerVariants } from './color-picker-variants'
import ColorPickerPanel from './ColorPickerPanel.vue'
import { type ColorPickerEmits, type ColorPickerProps } from './types'
import { useColorPicker } from '@/composables/useColorPicker'

type TriggerVariantProps = VariantProps<typeof colorPickerTriggerVariants>

interface ColorPickerRootProps extends ColorPickerProps {
    open?: boolean
    size?: NonNullable<TriggerVariantProps['size']>
}

const props = withDefaults(defineProps<ColorPickerRootProps>(), {
    format: 'hex',
    showAlpha: false,
    presets: undefined,
    showPresets: true,
    presetsLabel: undefined,
    showHistory: true,
    historyMax: 8,
    historyStorageKey: 'brutx-color-history',
    showInput: true,
    placeholder: undefined,
    disabled: false,
    clearable: false,
    open: undefined,
    size: 'default',
    name: undefined,
    id: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    class: undefined,
})

const emit = defineEmits<ColorPickerEmits & {
    'update:open': [value: boolean]
}>()

const { t } = useLocale()

const resolvedPlaceholder = computed(() => props.placeholder ?? t('colorPicker.placeholder'))
const resolvedAriaLabelledby = computed(() => props.ariaLabelledby?.trim() || undefined)
const resolvedAriaLabel = computed(() => resolvedAriaLabelledby.value
    ? undefined
    : props.ariaLabel?.trim() || undefined
)
const resolvedPanelAriaLabel = computed(() => props.ariaLabel?.trim() || t('colorPicker.placeholder'))
const resolvedTitle = computed(() => resolvedAriaLabel.value || resolvedAriaLabelledby.value
    ? undefined
    : t('colorPicker.placeholder')
)

const {
    open,
    displayValue,
    normalizedDisplay,
    swatchStyle,
    handlePanelUpdate,
    handlePanelConfirm,
    handleClearClick,
    handleTriggerKeydown,
} = useColorPicker({
    modelValue: () => props.modelValue,
    format: () => props.format,
    showAlpha: () => props.showAlpha,
    disabled: () => props.disabled,
    openProp: () => props.open,
    emitUpdateOpen: (val) => emit('update:open', val),
    emit,
})

const triggerClasses = computed(() =>
    cn(
        colorPickerTriggerVariants({ size: props.size }),
        !displayValue.value && 'text-brutal-muted-foreground',
        props.class
    )
)

const controlClasses = computed(() => cn(colorPickerControlVariants({ disabled: props.disabled })))

const ICON_SIZE_CLASSES = {
    swatch: { sm: 'w-4', default: 'w-5', lg: 'w-7' },
    smallIcon: { sm: 'w-3 h-3', default: 'w-4 h-4', lg: 'w-4 h-4' },
} as const

const showClear = computed(() => props.clearable && !!displayValue.value && !props.disabled)
// 浮层跟随静止的布局框，按钮保留悬停和按下位移。
const anchor = useTemplateRef<HTMLDivElement>('anchor')
const trigger = useTemplateRef<HTMLButtonElement>('trigger')
const valueLabel = useTemplateRef<HTMLElement>('valueLabel')
const clearSlot = useTemplateRef<HTMLElement>('clearSlot')
const clearLayer = useTemplateRef<HTMLElement>('clearLayer')
const clearSlotRtl = useElementRtl(clearSlot)

function syncClearPosition() {
    const layer = clearLayer.value
    const slot = clearSlot.value
    if (!layer || !slot) return
    const bounds = layer.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    const anchor = slot.getBoundingClientRect()
    const start = getComputedStyle(layer)?.direction === 'rtl'
        ? bounds.right - anchor.right
        : anchor.left - bounds.left
    layer.style.setProperty('--color-picker-clear-start', `${start / bounds.width * 100}%`)
    layer.style.setProperty('--color-picker-clear-top', `${(anchor.top - bounds.top) / bounds.height * 100}%`)
    layer.style.visibility = 'visible'
}

watch([trigger, valueLabel, clearSlot, clearLayer], ([button, label, slot, layer], _, onCleanup) => {
    if (!button || !label || !slot || !layer) return
    syncClearPosition()
    const Observer = getResizeObserverCtor()
    if (!Observer) return
    const observer = new Observer(syncClearPosition)
    for (const element of [button, label, slot, layer]) observer.observe(element)
    onCleanup(() => observer.disconnect())
}, { flush: 'post' })

// 左右内边距不对称时，切换方向会移动预留位置而不改变元素尺寸。
watch([triggerClasses, clearSlotRtl], syncClearPosition, { flush: 'post' })

watch([showClear, open], ([visible, isOpen], [, wasOpen]) => {
    const layer = clearLayer.value
    if (!visible && !isOpen && !wasOpen && !props.disabled
        && layer?.contains(layer.ownerDocument.activeElement)) {
        trigger.value?.focus()
    }
})

function clearFromTrigger(event: MouseEvent) {
    if (!showClear.value) return
    if (open.value || props.modelValue === undefined) {
        handleClearClick(event)
        return
    }
    event.stopPropagation()
    emit('update:modelValue', null)
    emit('change', null)
}

defineExpose({ open })

const contentId = `color-picker-content-${useId()}`

const presetsForPanel = computed<string[] | readonly ColorPreset[] | undefined>(() => props.presets)
</script>

<template>
    <input v-if="name" type="hidden" :name="name" :value="(modelValue === undefined ? displayValue : modelValue) ?? ''" :disabled="disabled">
    <PopoverRoot v-model:open="open">
        <div ref="anchor" class="grid w-full min-w-0 grid-cols-1">
            <div :class="controlClasses">
                <PopoverTrigger :id="id" as-child>
                    <button
                        ref="trigger"
                        type="button"
                        role="combobox"
                        :aria-expanded="open"
                        :aria-controls="open ? contentId : undefined"
                        :aria-labelledby="resolvedAriaLabelledby"
                        :aria-label="resolvedAriaLabel"
                        :title="resolvedTitle"
                        aria-haspopup="dialog"
                        :disabled="disabled"
                        :class="triggerClasses"
                        @keydown="handleTriggerKeydown"
                        @transitionend="syncClearPosition"
                    >
                        <span
                            class="inline-block aspect-square max-w-full shrink-0 border-2 border-brutal"
                            :class="[
                                ICON_SIZE_CLASSES.swatch[size],
                                colorPickerSampleClasses,
                                !displayValue && 'opacity-40',
                            ]"
                            :style="swatchStyle"
                        />
                        <span
                            ref="valueLabel"
                            class="col-span-full row-start-2 min-w-0 flex-1 text-start whitespace-normal wrap-anywhere"
                            :class="showInput && 'font-mono text-sm'"
                        >
                            {{ normalizedDisplay ?? resolvedPlaceholder }}
                        </span>
                        <span class="flex shrink-0 items-center justify-self-end gap-1 @max-[11rem]/color-control:min-h-6">
                            <span v-if="showClear" ref="clearSlot" aria-hidden="true" class="w-6 shrink-0" />
                            <ChevronDown class="opacity-60 stroke-[3]" :class="ICON_SIZE_CLASSES.smallIcon[size]" />
                        </span>
                    </button>
                </PopoverTrigger>
                <!-- 独立的清除按钮跟随触发器预留位置。 -->
                <div v-if="showClear" ref="clearLayer" class="color-picker-clear-layer pointer-events-none absolute inset-0 z-10">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        class="color-picker-clear-button pointer-events-auto size-6 border-0 text-brutal-fg hover:text-brutal-destructive"
                        :aria-label="t('colorPicker.clear')"
                        @pointerdown.stop
                        @keydown.enter.stop
                        @keydown.space.stop
                        @click="clearFromTrigger"
                    >
                        <X :class="ICON_SIZE_CLASSES.smallIcon[size]" class="stroke-[3]" />
                    </Button>
                </div>
            </div>
        </div>
        <PopoverContent
            v-if="!disabled"
            as-child
            :reference="anchor ?? undefined"
            :title="resolvedPanelAriaLabel"
            class="w-auto overflow-visible p-0 border-none shadow-none bg-transparent"
            align="start"
        >
            <div :id="contentId">
                <ColorPickerPanel
                    :role="undefined"
                    :aria-label="undefined"
                    :model-value="displayValue"
                    :format="format"
                    :show-alpha="showAlpha"
                    :presets="presetsForPanel"
                    :show-presets="showPresets"
                    :presets-label="presetsLabel"
                    :show-history="showHistory"
                    :history-max="historyMax"
                    :history-storage-key="historyStorageKey"
                    :show-input="showInput"
                    :clearable="clearable"
                    :size="size"
                    @update:model-value="handlePanelUpdate"
                    @confirm="handlePanelConfirm"
                />
            </div>
        </PopoverContent>
    </PopoverRoot>
</template>

<style scoped>
.color-picker-clear-layer {
    visibility: hidden;
}

.color-picker-clear-button {
    position: absolute;
    inset-inline-start: var(--color-picker-clear-start);
    top: var(--color-picker-clear-top);
    transform: translateY(-50%);
}
</style>
