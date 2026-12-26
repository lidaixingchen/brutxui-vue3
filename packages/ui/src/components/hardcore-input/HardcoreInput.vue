<script setup lang="ts">
import { ref, computed, toRef, inject, onBeforeUnmount, onMounted, onUpdated, useId, useSlots, useTemplateRef } from 'vue'
import { cn } from '@/lib/utils'
import { getComputedStyle } from '@/lib/env'
import { fieldDescriptionIds, type NativeFieldAttributes } from '@/lib/field-attributes'
import { createInputCompositionHandlers } from '@/lib/input-composition'
import { useAudioEngine } from '@/composables/useAudioEngine'
import { useFormFieldValidation } from '@/composables/useFormFieldValidation'
import { useLocale } from '@/composables/useLocale'
import { HARDCORE_INPUT_SHAKE_DELAY_MS, HARDCORE_INPUT_SHAKE_ANIMATION_MS } from '@/lib/defaults'
import { brutalDestructiveTextClasses } from '@/lib/semantic-text-variants'
import { hardcoreInputVariants, hardcoreInputFaceVariants } from './hardcore-input-variants'
import { formFieldKey, type FormFieldContext } from '../form/form-context'

interface HardcoreInputProps extends /* @vue-ignore */ NativeFieldAttributes {
    modelValue?: string
    sound?: boolean
    rules?: Array<(val: string) => boolean | string>
    shakeOnError?: boolean
    type?: string
    placeholder?: string
    id?: string
    name?: string
    required?: boolean
    ariaInvalid?: boolean | 'grammar' | 'spelling'
    ariaDescribedby?: string
    disabled?: boolean
    readonly?: boolean
    validateOn?: 'input' | 'blur' | 'submit'
    class?: string
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<HardcoreInputProps>(), {
    modelValue: undefined,
    sound: true,
    rules: () => [],
    shakeOnError: true,
    type: 'text',
    placeholder: undefined,
    id: undefined,
    name: undefined,
    required: false,
    ariaInvalid: undefined,
    ariaDescribedby: undefined,
    disabled: false,
    readonly: false,
    validateOn: 'blur',
    class: undefined,
})

const VALIDATION_FACE_PADDING_CLASS = 'pe-16'

const emit = defineEmits<{
    'update:modelValue': [value: string]
    'validation-change': [state: 'default' | 'success' | 'error', message?: string]
}>()

const errorId = `input-error-${useId().replace(/:/g, '-')}`

const triggerShake = ref(false)
const shakeTimer = ref<ReturnType<typeof setTimeout> | undefined>(undefined)
// 兜底复位定时器独立保存：连续触发 error 时先清除旧定时器，避免旧定时器
// 在新动画播放期间把 triggerShake 提前置回 false 截断动画；卸载时一并清理
const shakeResetTimer = ref<ReturnType<typeof setTimeout> | undefined>(undefined)
const audioEngine = useAudioEngine(toRef(props, 'sound'))
const { t } = useLocale()

const formField = inject<FormFieldContext | null>(formFieldKey, null)
const slots = useSlots()

const { validationState, errorMessage, validate: validateField } = useFormFieldValidation<string>({
    rules: () => props.rules,
    validateOn: () => props.validateOn,
    defaultErrorMessage: () => t('hardcoreInput.invalidInput'),
})

onBeforeUnmount(() => {
    if (shakeTimer.value) clearTimeout(shakeTimer.value)
    if (shakeResetTimer.value) clearTimeout(shakeResetTimer.value)
})

const validate = (value: string): boolean => {
    const rulesEmpty = props.rules.length === 0
    const prevState = validationState.value
    const prevErrorMessage = errorMessage.value
    const result = validateField(value)

    if (rulesEmpty) {
        formField?.setError(undefined)
        if (prevState !== 'default' && validationState.value === 'default') {
            emit('validation-change', 'default')
        }
        return result
    }

    if (prevState !== validationState.value) {
        if (validationState.value === 'error') {
            audioEngine.playSound('fail')
        } else if (validationState.value === 'success') {
            audioEngine.playSound('success')
        }
    }

    if (validationState.value === 'error' && props.shakeOnError) {
        if (shakeTimer.value) clearTimeout(shakeTimer.value)
        if (shakeResetTimer.value) clearTimeout(shakeResetTimer.value)
        triggerShake.value = false
        shakeTimer.value = setTimeout(() => {
            shakeTimer.value = undefined
            triggerShake.value = true
            // 兜底复位：animationend/animationcancel 可能不触发
            // （prefers-reduced-motion 下动画被禁用、类被中断移除等），
            // 与 CSS 中 animate-shake 的 0.35s 动画时长对齐
            shakeResetTimer.value = setTimeout(() => {
                shakeResetTimer.value = undefined
                triggerShake.value = false
            }, HARDCORE_INPUT_SHAKE_ANIMATION_MS)
        }, HARDCORE_INPUT_SHAKE_DELAY_MS)
    } else {
        // 非 error（或未启用 shake）：立即复位，避免动画类残留
        if (shakeTimer.value) {
            clearTimeout(shakeTimer.value)
            shakeTimer.value = undefined
        }
        if (shakeResetTimer.value) {
            clearTimeout(shakeResetTimer.value)
            shakeResetTimer.value = undefined
        }
        triggerShake.value = false
    }

    if (formField) {
        formField.setError(validationState.value === 'error' ? errorMessage.value : undefined)
    }

    // 状态迁移或 error 文案变化时发射（与 useFormFieldValidation 的 onValidationChange 语义一致：
    // 连续失败但失败规则变化时也要通知，避免外部展示过期错误文案），避免每次输入重复通知
    if (
        prevState !== validationState.value ||
        (validationState.value === 'error' && errorMessage.value !== prevErrorMessage)
    ) {
        if (validationState.value === 'error') {
            emit('validation-change', 'error', errorMessage.value)
        } else if (validationState.value === 'success') {
            emit('validation-change', 'success')
        }
    }

    return result
}

const field = useTemplateRef<HTMLInputElement>('field')
const autoDirection = ref<'ltr' | 'rtl'>()

// dir="auto" 的方向由浏览器根据当前输入值确定，旁边的反馈区需要同步这一方向。
function syncAutoDirection() {
    const input = field.value
    if (input?.dir === 'auto') {
        autoDirection.value = getComputedStyle(input)?.direction === 'rtl' ? 'rtl' : 'ltr'
    } else {
        autoDirection.value = undefined
    }
}

onMounted(syncAutoDirection)
onUpdated(syncAutoDirection)

const { onCompositionStart, onCompositionEnd, onCompositionCancel, onInput } = createInputCompositionHandlers(
    () => props.modelValue,
    (value, fromComposition) => {
        syncAutoDirection()
        emit('update:modelValue', value)
        formField?.setValue(value)
        if (!fromComposition) audioEngine.playSound('type')
        if (props.validateOn === 'input') validate(value)
    },
)

const onBlur = () => {
    if (props.validateOn === 'blur') {
        validate(props.modelValue ?? '')
    }
}

const onAnimationEnd = () => {
    // 动画自然结束：复位状态并清理兜底定时器（避免其再触发一次冗余复位）
    if (shakeResetTimer.value) {
        clearTimeout(shakeResetTimer.value)
        shakeResetTimer.value = undefined
    }
    triggerShake.value = false
}

const onAnimationCancel = () => {
    if (shakeResetTimer.value) {
        clearTimeout(shakeResetTimer.value)
        shakeResetTimer.value = undefined
    }
    triggerShake.value = false
}

const triggerValidate = (): boolean => {
    // 触发校验前同步表单上下文（vee-validate）中的值，
    // 避免父组件编程式更新 modelValue 后表单保存的值滞后
    if (formField) {
        formField.setValue(props.modelValue ?? '')
    }
    return validate(props.modelValue ?? '')
}

defineExpose({
    validate: triggerValidate,
    validationState,
    errorMessage,
})

const containerClasses = computed(() =>
    cn('relative w-full flex flex-col gap-1.5', props.class)
)

const inputClasses = computed(() =>
    cn(
        hardcoreInputVariants({ variant: validationState.value }),
        (validationState.value !== 'default' || slots.default) && VALIDATION_FACE_PADDING_CLASS,
        triggerShake.value ? 'animate-shake' : ''
    )
)

const faceClasses = computed(() =>
    cn(
        hardcoreInputFaceVariants({ variant: validationState.value }),
        // 动画类依赖组件内 scoped 关键帧（animate-bounce-short），在此应用
        validationState.value === 'error' ? 'animate-bounce-short' : ''
    )
)

const visibleErrorId = computed(() =>
    validationState.value === 'error' && errorMessage.value ? errorId : undefined
)

const errorMessageClasses = computed(() =>
    cn('wrap-anywhere text-xs font-black tracking-wide animate-fade-in', brutalDestructiveTextClasses)
)
</script>

<template>
    <div :class="containerClasses" :dir="$attrs.dir === 'ltr' || $attrs.dir === 'rtl' ? $attrs.dir : undefined">
        <div class="relative flex items-center w-full">
            <input
                v-bind="$attrs"
                :id="id"
                ref="field"
                :type="type"
                :name="name"
                :value="modelValue"
                :disabled="disabled"
                :required="required"
                :readonly="readonly"
                :placeholder="placeholder"
                :class="inputClasses"
                :aria-invalid="validationState === 'error' ? true : ariaInvalid"
                :aria-describedby="fieldDescriptionIds(visibleErrorId, ariaDescribedby)"
                @input="onInput"
                @blur="onBlur"
                @animationend="onAnimationEnd"
                @animationcancel="onAnimationCancel"
                @compositionstart="onCompositionStart"
                @compositionend="onCompositionEnd"
                @compositioncancel="onCompositionCancel"
            >
            
            <div :dir="autoDirection" class="absolute end-3 flex items-center z-10 pointer-events-none select-none">
                <slot>
                    <div v-if="validationState !== 'default'" :class="faceClasses" aria-hidden="true">
                        <!-- 成功 (😎) SVG -->
                        <svg v-if="validationState === 'success'" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                            <circle cx="12" cy="12" r="10" fill="var(--brutal-accent, #FFE66D)" stroke="currentColor" stroke-width="2.5" />
                            <!-- 墨镜 -->
                            <rect x="6" y="8" width="5" height="4" rx="1.5" fill="currentColor" stroke="currentColor" stroke-width="1" />
                            <rect x="13" y="8" width="5" height="4" rx="1.5" fill="currentColor" stroke="currentColor" stroke-width="1" />
                            <line x1="11" y1="10" x2="13" y2="10" stroke="currentColor" stroke-width="2" />
                            <!-- 微笑嘴巴 -->
                            <path d="M8 15 Q12 19 16 15" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" fill="none" />
                        </svg>
                        
                        <!-- 错误 (😠) SVG -->
                        <svg v-if="validationState === 'error'" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                            <circle cx="12" cy="12" r="10" fill="var(--brutal-destructive, #EF476F)" stroke="currentColor" stroke-width="2.5" />
                            <!-- 倒八字愤怒眉毛 -->
                            <line x1="6" y1="8" x2="10" y2="10" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
                            <line x1="18" y1="8" x2="14" y2="10" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
                            <!-- 怒气眼睛 -->
                            <circle cx="8" cy="12" r="1.5" fill="currentColor" />
                            <circle cx="16" cy="12" r="1.5" fill="currentColor" />
                            <!-- 嘟起向下的嘴巴 -->
                            <path d="M9 17 Q12 14 15 17" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" fill="none" />
                        </svg>
                    </div>
                </slot>
            </div>
        </div>
        
        <!-- 错误校验提示文案 -->
        <p
            v-if="visibleErrorId"
            :id="visibleErrorId"
            :class="errorMessageClasses"
            aria-live="polite"
        >
            {{ errorMessage }}
        </p>
    </div>
</template>

<style scoped>
@keyframes input-shake {
    0%, 100% { transform: translateX(0); }
    15%, 45%, 75% { transform: translateX(-6px); }
    30%, 60%, 90% { transform: translateX(6px); }
}

:deep(.animate-shake) {
    animation: input-shake 0.35s ease-in-out;
}

@keyframes bounce-short {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-4px); }
}

:deep(.animate-bounce-short) {
    animation: bounce-short 0.4s ease-in-out 2;
}

@keyframes fade-in {
    from { opacity: 0; transform: translateY(-2px); }
    to { opacity: 1; transform: translateY(0); }
}

:deep(.animate-fade-in) {
    animation: fade-in 0.2s ease-out forwards;
}

@media (prefers-reduced-motion: reduce) {
    :deep(.animate-shake),
    :deep(.animate-bounce-short),
    :deep(.animate-fade-in) {
        animation: none !important;
        transform: none !important;
    }
}
</style>
