<script setup lang="ts">
import { computed, ref, useId, type ConcreteComponent, type Component, type InputHTMLAttributes } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { Eye, EyeOff, X } from '@lucide/vue'
import { useSlots } from 'vue'
import Button from '../button/Button.vue'
import { cn } from '@/lib/utils'
import { fieldDescriptionIds, type TextFieldAttributes } from '@/lib/field-attributes'
import { createInputCompositionHandlers } from '@/lib/input-composition'
import { inputErrorMessageClasses } from '@/lib/semantic-text-variants'
import { inputVariants, inputContainerVariants } from './input-variants'
import { useClearable } from '@/composables/useClearable'
import { useLocale } from '@/composables/useLocale'

type InputVariantProps = VariantProps<typeof inputContainerVariants>

type HTMLInputType =
    | 'button'
    | 'checkbox'
    | 'color'
    | 'date'
    | 'datetime-local'
    | 'email'
    | 'file'
    | 'hidden'
    | 'image'
    | 'month'
    | 'number'
    | 'password'
    | 'radio'
    | 'range'
    | 'reset'
    | 'search'
    | 'submit'
    | 'tel'
    | 'text'
    | 'time'
    | 'url'
    | 'week'

type InputAttributes = TextFieldAttributes & Pick<InputHTMLAttributes, 'aria-controls' | 'onKeypress'> & {
    onCompositioncancel?: (event: CompositionEvent) => void
}

interface InputProps extends /* @vue-ignore */ InputAttributes {
    type?: HTMLInputType
    modelValue?: string
    variant?: NonNullable<InputVariantProps['variant']>
    size?: NonNullable<InputVariantProps['size']>
    disabled?: boolean
    readonly?: boolean
    placeholder?: string
    /** 最大长度 */
    maxlength?: number
    /** 自动填充提示（浏览器密码管理器识别，如 email / current-password） */
    autocomplete?: string
    /** 显示清除按钮 */
    clearable?: boolean
    /** 密码显隐切换按钮 */
    showPassword?: boolean
    /** 字数统计（需配合 maxlength） */
    showWordLimit?: boolean
    /** 前缀图标 */
    prefixIcon?: ConcreteComponent | (() => Component)
    /** 后缀图标 */
    suffixIcon?: ConcreteComponent | (() => Component)
    /** 错误消息 */
    errorMessage?: string
    /** 控件 ID（外部未传入时自动生成唯一 ID） */
    id?: string
    /** 表单字段名 */
    name?: string
    /** 是否为必填字段 */
    required?: boolean
    /** 无障碍标签 */
    ariaLabel?: string
    /** 关联的标签元素 ID */
    ariaLabelledby?: string
    /** 描述元素 ID */
    ariaDescribedby?: string
    /** 是否无效 */
    ariaInvalid?: boolean
    /** 错误消息元素 ID */
    ariaErrormessage?: string
    /** 是否必填 */
    ariaRequired?: boolean
    class?: string
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<InputProps>(), {
    type: 'text',
    modelValue: undefined,
    variant: 'default',
    size: 'default',
    disabled: false,
    readonly: false,
    placeholder: undefined,
    maxlength: undefined,
    autocomplete: undefined,
    clearable: false,
    showPassword: false,
    showWordLimit: false,
    prefixIcon: undefined,
    suffixIcon: undefined,
    errorMessage: undefined,
    id: undefined,
    name: undefined,
    required: false,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    ariaInvalid: undefined,
    ariaErrormessage: undefined,
    ariaRequired: undefined,
    class: undefined,
})

const emit = defineEmits<{
    'update:modelValue': [value: string]
    clear: []
}>()

const generatedId = useId()
const inputId = computed(() => props.id ?? generatedId)
const errorTextId = computed(() =>
    props.variant === 'error' && props.errorMessage ? `${inputId.value}-error` : undefined
)

const slots = useSlots()
const inputRef = ref<HTMLInputElement | null>(null)
const passwordVisible = ref(false)

const { t } = useLocale()

const passwordToggleLabel = computed(() =>
    passwordVisible.value ? t('input.hidePassword') : t('input.showPassword')
)

// 使用 useClearable composable（readonly 与 disabled 同等对待：只读输入不可清除）
const { showClear, handleClear: handleClearEvent, onMouseEnter, onMouseLeave, onFocus, onBlur } = useClearable({
    modelValue: () => props.modelValue,
    clearable: () => props.clearable,
    disabled: () => props.disabled || props.readonly,
    onClear: () => {
        emit('update:modelValue', '')
        emit('clear')
    },
})

// 计算实际输入类型
const actualType = computed(() => {
    if (props.type !== 'password') return props.type
    return passwordVisible.value ? 'text' : 'password'
})

// 是否显示密码切换按钮（disabled/readonly 下隐藏，只读输入不可交互）
const showPasswordToggle = computed(() => {
    return props.type === 'password' && props.showPassword && !props.disabled && !props.readonly
})

// 是否显示字数统计
const showWordCount = computed(() => {
    return props.showWordLimit && props.maxlength !== undefined
})

// 当前字数
const currentLength = computed(() => {
    return props.modelValue?.length ?? 0
})

const showSuffixIcon = computed(() => props.suffixIcon && !showClear.value && !showPasswordToggle.value)

const hasSuffix = computed(() => showSuffixIcon.value || showClear.value || showPasswordToggle.value)

// 容器样式
const inputContainerClasses = computed(() =>
    cn(
        inputContainerVariants({ variant: props.variant, size: props.size, disabled: props.disabled }),
        props.class,
    )
)

// 输入框样式
const inputClasses = computed(() =>
    cn(
        inputVariants(),
        'min-w-0 flex-1 px-3',
        props.clearable && actualType.value === 'search' && '[&::-webkit-search-cancel-button]:hidden',
        props.readonly && 'cursor-default',
    )
)

const suffixButtonClasses = 'size-6 shrink-0 border-0'

// 切换密码可见性
function togglePasswordVisibility() {
    passwordVisible.value = !passwordVisible.value
}

// 清除处理
function handleClear(e: MouseEvent) {
    inputRef.value?.focus()
    handleClearEvent(e)
}

const { onCompositionStart, onCompositionEnd, onCompositionCancel, onInput } = createInputCompositionHandlers(
    () => props.modelValue,
    value => emit('update:modelValue', value),
)

defineExpose({
    ref: inputRef,
    focus: () => inputRef.value?.focus(),
    blur: () => inputRef.value?.blur(),
    select: () => inputRef.value?.select(),
})
</script>

<template>
    <div class="w-full" :dir="$attrs.dir === 'ltr' || $attrs.dir === 'rtl' ? $attrs.dir : undefined">
        <!-- 统一外层容器，承载圆角、阴影、交互及 Focus-within -->
        <div
            class="brutal-input-container"
            :class="inputContainerClasses"
            @mouseenter="onMouseEnter"
            @mouseleave="onMouseLeave"
            @focusin="onFocus"
            @focusout="onBlur"
        >
            <!-- 前置插槽：仅在存在时渲染，防止出现空灰色块 -->
            <div
                v-if="slots.prepend"
                class="flex items-center px-3 border-e-3 border-brutal bg-brutal-muted text-brutal-fg font-medium"
            >
                <slot name="prepend" />
            </div>

            <!-- 输入核心区 -->
            <div class="relative flex min-w-0 flex-1 items-center" @click.self="inputRef?.focus()">
                <!-- 前缀图标 -->
                <div
                    v-if="prefixIcon"
                    aria-hidden="true"
                    class="shrink-0 ps-3 text-brutal-placeholder pointer-events-none"
                >
                    <component :is="prefixIcon" class="h-4 w-4" />
                </div>

                <input
                    v-bind="$attrs"
                    :id="inputId"
                    ref="inputRef"
                    :name="name"
                    :type="actualType"
                    :value="modelValue"
                    :disabled="disabled"
                    :required="required"
                    :readonly="readonly"
                    :placeholder="placeholder"
                    :maxlength="maxlength"
                    :autocomplete="autocomplete"
                    :class="inputClasses"
                    :aria-label="ariaLabel"
                    :aria-labelledby="ariaLabelledby"
                    :aria-describedby="fieldDescriptionIds(errorTextId, ariaDescribedby)"
                    :aria-invalid="ariaInvalid ?? (variant === 'error')"
                    :aria-errormessage="ariaErrormessage ?? errorTextId"
                    :aria-required="ariaRequired"
                    @compositionstart="onCompositionStart"
                    @compositionend="onCompositionEnd"
                    @compositioncancel="onCompositionCancel"
                    @input="onInput"
                >

                <!-- 后缀功能区 (清除 / 密码切换 / 后缀图标) -->
                <div v-if="hasSuffix" class="flex shrink-0 items-center gap-1 pe-3">
                    <Button
                        v-if="showClear"
                        type="button"
                        variant="ghost"
                        size="icon"
                        :class="suffixButtonClasses"
                        :aria-label="t('input.clear')"
                        @mousedown.prevent
                        @click="handleClear"
                    >
                        <X class="h-3.5 w-3.5 text-brutal-placeholder" aria-hidden="true" />
                    </Button>
                    <Button
                        v-if="showPasswordToggle"
                        type="button"
                        variant="ghost"
                        size="icon"
                        :class="suffixButtonClasses"
                        :aria-label="passwordToggleLabel"
                        @mousedown.prevent
                        @click="togglePasswordVisibility"
                    >
                        <Eye v-if="!passwordVisible" class="h-3.5 w-3.5 text-brutal-placeholder" aria-hidden="true" />
                        <EyeOff v-else class="h-3.5 w-3.5 text-brutal-placeholder" aria-hidden="true" />
                    </Button>
                    <component
                        :is="suffixIcon"
                        v-if="showSuffixIcon"
                        class="h-4 w-4 text-brutal-placeholder"
                        aria-hidden="true"
                    />
                </div>
            </div>

            <!-- 后置插槽：仅在存在时渲染，防止出现空灰色块 -->
            <div
                v-if="slots.append"
                class="flex items-center px-3 border-s-3 border-brutal bg-brutal-muted text-brutal-fg font-medium"
            >
                <slot name="append" />
            </div>
        </div>

        <!-- 字数统计 -->
        <div
            v-if="showWordCount"
            class="flex justify-end mt-1"
        >
            <bdi dir="ltr" class="text-xs text-brutal-muted-foreground">
                {{ currentLength }} / {{ maxlength }}
            </bdi>
        </div>

        <!-- 错误消息 -->
        <p
            v-if="errorTextId"
            :id="errorTextId"
            :class="inputErrorMessageClasses"
            role="alert"
        >
            {{ errorMessage }}
        </p>
    </div>
</template>
