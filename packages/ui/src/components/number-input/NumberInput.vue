<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, toRef, useId, useTemplateRef, watch } from 'vue'
import {
    NumberFieldRoot,
    type NumberFieldRootProps,
    NumberFieldInput,
    NumberFieldIncrement,
    NumberFieldDecrement,
    VisuallyHidden,
    useLocale as useRekaLocale,
    useForwardProps
} from 'reka-ui'
import { Plus, Minus, ChevronUp, ChevronDown } from '@lucide/vue'
import { cn } from '@/lib/utils'
import { useNativeFormReset, vNativeFormValue } from '@/lib/native-form-reset'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { numberInputRootVariants, numberInputButtonVariants, numberInputFieldVariants } from './number-input-variants'
import NumberInputControls from './NumberInputControls.vue'
import { iconSizeVariants, type IconSize } from '@/lib/icon-size-variants'
import { useLocale } from '@/composables/useLocale'
import { useBrutalHaptics } from '@/composables/useBrutalHaptics'
import { useReducedMotion } from '@/composables/useReducedMotion'

interface NumberInputProps extends NumberFieldRootProps {
    layout?: 'split' | 'stacked'
    variant?: 'default' | 'error' | 'success'
    errorMessage?: string
    placeholder?: string
    ariaLabel?: string
    ariaLabelledby?: string
    class?: string
    iconSize?: IconSize
    /** 显式开启步进按键的机械 click 音效；默认静音 */
    sound?: boolean
}

const props = withDefaults(defineProps<NumberInputProps>(), {
    layout: 'split',
    variant: 'default',
    errorMessage: undefined,
    placeholder: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    class: undefined,
    iconSize: 'md',
    sound: false,
})

defineOptions({ inheritAttrs: false })

const emit = defineEmits<{
    'update:modelValue': [value: number | null]
}>()

const initialNumber = props.defaultValue ?? null
const { value: currentValue, resetValue, updateValue, focusControl, bindFormReset, flushFormReset, resetting } = useNativeFormReset(
    () => props.modelValue,
    initialNumber,
    restoreCommittedText,
)
// 上一次 change 会在下一帧同步格式化文本，期间重新输入的草稿应优先显示。
const draftText = ref<string>()
const draftResetValue = ref<number | null>()
const submittedField = useTemplateRef('submittedField')
let parsedDraft: number | undefined
let pendingCommit: number | null | undefined
const locale = useRekaLocale(toRef(props, 'locale'))
const numberFormatter = computed(() => new Intl.NumberFormat(locale.value, props.formatOptions))

function formatInputValue(value: number | null) {
    return value === null || Number.isNaN(value) ? '' : numberFormatter.value.format(value)
}

function resolveInitialNumber(value: unknown) {
    return value === undefined ? initialNumber : typeof value === 'number' ? value : null
}

const resetText = computed(() => formatInputValue(resetValue.value))
const textResetField = computed(() => ({
    name: props.name,
    format: (value: unknown) => formatInputValue(resolveInitialNumber(value)),
}))
const submittedResetField = computed(() => ({
    name: props.name,
    format: (value: unknown) => String(resolveInitialNumber(value) ?? ''),
}))

function restoreCommittedText() {
    draftText.value = undefined
    draftResetValue.value = undefined
}

function isFormResetting() {
    flushFormReset()
    return resetting.value
}

function readResetValue() {
    // Form 可同步修改默认属性，隐藏字段保留重置目标的完整数值。
    const input = submittedField.value?.$el as HTMLInputElement | undefined
    if (!input) return resetValue.value
    return input.defaultValue === '' ? null : Number(input.defaultValue)
}

function onInput(event: Event) {
    draftResetValue.value = isFormResetting() ? readResetValue() : undefined
    draftText.value = (event.target as HTMLInputElement).value
}

function readDraft(apply: () => void) {
    // Reka 按区域设置解析并同步返回结果，公开事件由输入确认或步进统一发出。
    parsedDraft = undefined
    apply()
    return parsedDraft
}

function onUserUpdate(value: number | null) {
    const committedValue = draftResetValue.value === undefined ? currentValue.value : draftResetValue.value
    if (Number.isNaN(value) || value === committedValue) return
    restoreCommittedText()
    pendingCommit = value
    updateValue(value)
    emit('update:modelValue', value)
    void nextTick(() => { pendingCommit = undefined })
}

watch(currentValue, (value) => {
    // 同一轮渲染中，已提交值的回传可晚于下一次输入。
    if (value === pendingCommit) return
    if (resetting.value && value === draftResetValue.value) return
    restoreCommittedText()
})

watch(numberFormatter, (formatter, previous) => {
    if (draftText.value !== undefined
        && JSON.stringify(formatter.resolvedOptions()) !== JSON.stringify(previous.resolvedOptions())) restoreCommittedText()
})
watch(() => props.modelValue, (current, previous) => {
    if (current === undefined && previous !== undefined) updateValue(initialNumber)
}, { flush: 'sync' })

const { t } = useLocale()

const haptics = useBrutalHaptics({ sound: () => props.sound })
const prefersReducedMotion = useReducedMotion()

/** Drum Ticker：数值变化时输入框做滚轮翻页微动效（reduced-motion 环境瞬时切换）。
    animationend 兜底定时器：动画被 reduced-motion 切换/元素隐藏等场景中断时，
    animationend 永不触发会导致类残留并使后续变化无法重启动画 */
const isDrumming = ref(false)
let drumResetTimer: ReturnType<typeof setTimeout> | null = null
watch(() => props.modelValue, () => {
    if (prefersReducedMotion.value) return
    isDrumming.value = true
    if (drumResetTimer !== null) clearTimeout(drumResetTimer)
    drumResetTimer = setTimeout(() => { isDrumming.value = false }, 200)
})

onBeforeUnmount(() => {
    if (drumResetTimer !== null) clearTimeout(drumResetTimer)
})

const resolvedPlaceholder = computed(() => props.placeholder ?? t('numberInput.placeholder'))

const errorId = useId()
const errorTextId = computed(() =>
    props.variant === 'error' && props.errorMessage ? `number-input-error-${errorId}` : undefined
)
const errorMessageClasses = computed(() => cn('text-sm mt-1', brutalDestructiveTextClasses))

const DELEGATED_OMIT_KEYS = new Set([
    'class',
    'layout',
    'variant',
    'errorMessage',
    'placeholder',
    'ariaLabel',
    'ariaLabelledby',
    'iconSize',
    'sound',
    'modelValue',
    'defaultValue',
    'name',
])

const delegatedProps = computed(() => {
    const entries = Object.entries(props).filter(([key]) => !DELEGATED_OMIT_KEYS.has(key))
    return Object.fromEntries(entries) as Partial<NumberFieldRootProps>
})

const forwarded = useForwardProps(delegatedProps)

const containerClasses = computed(() =>
    cn(numberInputRootVariants({ layout: props.layout, variant: props.variant }), props.class)
)

const decrementClasses = computed(() =>
    cn(numberInputButtonVariants({ position: 'decrement', layout: props.layout }))
)

const incrementClasses = computed(() =>
    cn(numberInputButtonVariants({ position: 'increment', layout: props.layout }))
)

const fieldClasses = computed(() =>
    cn(
        numberInputFieldVariants({ layout: props.layout }),
        isDrumming.value && 'animate-brutal-drum',
    )
)

const iconClasses = computed(() =>
    cn(iconSizeVariants({ size: props.iconSize }), 'stroke-[3]')
)
</script>

<template>
    <div class="grid w-full min-w-0 grid-cols-1">
        <NumberFieldRoot
            v-slot="{ textValue }"
            v-bind="forwarded"
            :model-value="currentValue"
            :class="containerClasses"
            @update:model-value="parsedDraft = $event"
        >
            <NumberInputControls
                v-slot="{ stepOnClick }"
                :step="forwarded.step"
                :step-snapping="forwarded.stepSnapping"
                :focus-on-change="forwarded.focusOnChange"
                :editing="draftText !== undefined && draftText !== textValue"
                :locale="locale"
                :format-options="formatOptions"
                :read-draft="readDraft"
                :is-form-resetting="isFormResetting"
                @commit="onUserUpdate"
                @restore="restoreCommittedText"
                @step-click="haptics.click()"
            >
                <template v-if="layout === 'split'">
                    <NumberFieldDecrement
                        :class="decrementClasses"
                        :aria-label="t('numberInput.decrease')"
                        @click="stepOnClick($event, -1)"
                    >
                        <Minus :class="iconClasses" />
                    </NumberFieldDecrement>

                    <NumberFieldInput
                        v-native-form-value="{ current: textValue, initial: resetText, preserveCurrent: true, resetField: textResetField }"
                        v-bind="$attrs"
                        :value="draftText ?? textValue"
                        :placeholder="resolvedPlaceholder"
                        :aria-label="ariaLabelledby ? undefined : ariaLabel"
                        :aria-labelledby="ariaLabelledby"
                        :aria-required="required || undefined"
                        :aria-invalid="variant === 'error' ? true : $attrs['aria-invalid']"
                        :aria-describedby="errorMessage ? [errorTextId, $attrs['aria-describedby']].filter(Boolean).join(' ') : $attrs['aria-describedby']"
                        :class="fieldClasses"
                        @animationend="isDrumming = false"
                        @input="onInput"
                        @vue:mounted="bindFormReset"
                        @vue:updated="bindFormReset"
                    />

                    <NumberFieldIncrement
                        :class="incrementClasses"
                        :aria-label="t('numberInput.increase')"
                        @click="stepOnClick($event, 1)"
                    >
                        <Plus :class="iconClasses" />
                    </NumberFieldIncrement>
                </template>

                <template v-else>
                    <NumberFieldInput
                        v-native-form-value="{ current: textValue, initial: resetText, preserveCurrent: true, resetField: textResetField }"
                        v-bind="$attrs"
                        :value="draftText ?? textValue"
                        :placeholder="resolvedPlaceholder"
                        :aria-label="ariaLabelledby ? undefined : ariaLabel"
                        :aria-labelledby="ariaLabelledby"
                        :aria-required="required || undefined"
                        :aria-invalid="variant === 'error' ? true : $attrs['aria-invalid']"
                        :aria-describedby="errorMessage ? [errorTextId, $attrs['aria-describedby']].filter(Boolean).join(' ') : $attrs['aria-describedby']"
                        :class="fieldClasses"
                        @animationend="isDrumming = false"
                        @input="onInput"
                        @vue:mounted="bindFormReset"
                        @vue:updated="bindFormReset"
                    />

                    <div class="flex flex-col border-l-3 border-brutal w-10 shrink-0">
                        <NumberFieldIncrement
                            :class="incrementClasses"
                            :aria-label="t('numberInput.increase')"
                            @click="stepOnClick($event, 1)"
                        >
                            <ChevronUp :class="iconClasses" />
                        </NumberFieldIncrement>
                        <NumberFieldDecrement
                            :class="decrementClasses"
                            :aria-label="t('numberInput.decrease')"
                            @click="stepOnClick($event, -1)"
                        >
                            <ChevronDown :class="iconClasses" />
                        </NumberFieldDecrement>
                    </div>
                </template>
            </NumberInputControls>
            <VisuallyHidden
                v-if="name"
                ref="submittedField"
                v-native-form-value="{
                    current: String(currentValue ?? ''),
                    initial: String(resetValue ?? ''),
                    bubble: !resetting,
                    resetField: submittedResetField,
                }"
                as="input"
                feature="fully-hidden"
                type="text"
                :form="$attrs.form"
                :name="name"
                :value="currentValue"
                :disabled="disabled"
                :readonly="readonly"
                :required="required"
                aria-hidden="true"
                @focus="focusControl"
            />
        </NumberFieldRoot>
        <p
            v-if="variant === 'error' && errorMessage"
            :id="errorTextId"
            :class="errorMessageClasses"
            role="alert"
        >
            {{ errorMessage }}
        </p>
    </div>
</template>
