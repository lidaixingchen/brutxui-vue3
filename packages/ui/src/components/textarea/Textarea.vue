<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'
import { fieldDescriptionIds, type TextFieldAttributes } from '@/lib/field-attributes'
import { createInputCompositionHandlers } from '@/lib/input-composition'
import { inputErrorMessageClasses } from '@/lib/semantic-text-variants'
import { textareaVariants } from './textarea-variants'
import { useLocale } from '@/composables/useLocale'

type TextareaVariantProps = VariantProps<typeof textareaVariants>

interface TextareaProps extends /* @vue-ignore */ TextFieldAttributes {
    modelValue?: string
    id?: string
    name?: string
    required?: boolean
    variant?: NonNullable<TextareaVariantProps['variant']>
    size?: NonNullable<TextareaVariantProps['size']>
    resize?: NonNullable<TextareaVariantProps['resize']>
    disabled?: boolean
    readonly?: boolean
    placeholder?: string
    /** 错误消息 */
    errorMessage?: string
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

const props = withDefaults(defineProps<TextareaProps>(), {
    modelValue: undefined,
    id: undefined,
    name: undefined,
    required: false,
    variant: 'default',
    size: 'default',
    resize: 'none',
    disabled: false,
    readonly: false,
    placeholder: undefined,
    errorMessage: undefined,
    ariaLabel: undefined,
    ariaLabelledby: undefined,
    ariaDescribedby: undefined,
    ariaInvalid: undefined,
    ariaErrormessage: undefined,
    ariaRequired: undefined,
    class: undefined,
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const { t } = useLocale()
const defaultErrorId = useId()
const textareaRef = ref<HTMLTextAreaElement | null>(null)
const { onCompositionStart, onCompositionEnd, onCompositionCancel, onInput } = createInputCompositionHandlers(
    () => props.modelValue,
    value => emit('update:modelValue', value),
)

const hasError = computed(() => props.variant === 'error' && !!props.errorMessage)
const resolvedErrorId = computed(() => props.ariaErrormessage ?? defaultErrorId)
const resolvedAriaInvalid = computed(() => props.ariaInvalid ?? (hasError.value ? true : undefined))
const resolvedAriaErrormessage = computed(() => props.ariaErrormessage ?? (hasError.value ? resolvedErrorId.value : undefined))
const resolvedAriaDescribedby = computed(() => fieldDescriptionIds(hasError.value ? resolvedErrorId.value : undefined, props.ariaDescribedby))

const resolvedPlaceholder = computed(() => props.placeholder ?? t('textarea.placeholder'))
const errorMessageClasses = computed(() => cn(inputErrorMessageClasses, 'font-bold'))

const classes = computed(() =>
    cn(
        textareaVariants({
            variant: props.variant,
            size: props.size,
            resize: props.resize,
        }),
        props.readonly && 'cursor-default',
        props.class
    )
)

defineExpose({
    ref: textareaRef,
    focus: () => textareaRef.value?.focus(),
    blur: () => textareaRef.value?.blur(),
    select: () => textareaRef.value?.select(),
})
</script>

<template>
    <div class="w-full">
        <textarea
            v-bind="$attrs"
            :id="id"
            ref="textareaRef"
            :name="name"
            :required="required"
            :value="modelValue"
            :disabled="disabled"
            :readonly="readonly"
            :placeholder="resolvedPlaceholder"
            :class="classes"
            :aria-label="ariaLabel"
            :aria-labelledby="ariaLabelledby"
            :aria-describedby="resolvedAriaDescribedby"
            :aria-invalid="resolvedAriaInvalid"
            :aria-errormessage="resolvedAriaErrormessage"
            :aria-required="ariaRequired"
            @compositionstart="onCompositionStart"
            @compositionend="onCompositionEnd"
            @compositioncancel="onCompositionCancel"
            @input="onInput"
        />
        <p
            v-if="hasError"
            :id="resolvedErrorId"
            :class="errorMessageClasses"
            role="alert"
        >
            {{ errorMessage }}
        </p>
    </div>
</template>
