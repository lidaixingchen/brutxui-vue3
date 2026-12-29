<script setup lang="ts">
import { provide, computed, ref, watch, onBeforeUnmount, type FormHTMLAttributes } from 'vue'
import { prepareNativeFormReset, useAfterNativeFormReset } from '@/lib/native-form-reset'
import { matchMedia } from '@/lib/env'
import { cn } from '@/lib/utils'
import { formContextKey, formControlTargetKey, formSchemaValidationKey, type FormControlTarget } from './form-context'
import { getFieldValue, normalizedPath } from './form-schema'
import { useFormValidation } from './form-validation'

type NativeFormAttributes = Pick<FormHTMLAttributes, 'autocomplete' | 'novalidate' | 'onInput' | 'onReset'>

interface FormProps extends /* @vue-ignore */ NativeFormAttributes {
    /** 行内表单布局 */
    inline?: boolean
    /** 标签位置 */
    labelPosition?: 'left' | 'right' | 'top'
    /** 标签宽度 */
    labelWidth?: string | number
    /** 校验失败时滚动到首个可见的错误字段，提交失败时同时聚焦该控件 */
    scrollToError?: boolean
    /** 统一尺寸 */
    size?: 'sm' | 'default' | 'lg'
    class?: string
    initialValues?: Record<string, unknown>
    validationSchema?: unknown
}

const props = withDefaults(defineProps<FormProps>(), {
    inline: false,
    labelPosition: 'right',
    labelWidth: undefined,
    scrollToError: false,
    size: 'default',
    class: undefined,
    initialValues: undefined,
    validationSchema: undefined,
})

const emit = defineEmits<{
    submit: [values: Record<string, unknown>]
}>()

const formRef = ref<HTMLFormElement | null>(null)
const controlTargets = new Set<FormControlTarget>()
let invalidateValidation: (() => void) | undefined
const nativeReset = useAfterNativeFormReset(resetFields)
const { form, schema, hasSchema, registeredFields, getResetValues } = useFormValidation(
    () => props.initialValues,
    () => props.validationSchema,
    nativeReset.flush,
    () => invalidateValidation?.(),
)

function beginValidation() {
    nativeReset.flush()
    invalidateValidation?.()

    function finish() {
        if (invalidateValidation !== finish) return
        invalidateValidation = undefined
        stopWatchingValues()
    }

    // 仅在校验等待期间观察值的变动，首次变动立即使本次校验失效。
    const stopWatchingValues = watch(form.values, finish, { deep: true, flush: 'sync' })
    invalidateValidation = finish

    return {
        isCurrent: () => invalidateValidation === finish,
        finish,
    }
}

onBeforeUnmount(() => invalidateValidation?.())
watch(schema, () => invalidateValidation?.(), { flush: 'sync' })

async function onSubmit(event: Event) {
    const attempt = beginValidation()
    const focusAtSubmit = formRef.value?.ownerDocument.activeElement
    try {
        await form.handleSubmit((values) => {
            nativeReset.flush()
            if (attempt.isCurrent()) emit('submit', values)
        }, ({ errors }) => {
            if (!attempt.isCurrent() || !props.scrollToError) return
            // 异步校验期间用户转向其他控件时，保留当前操作位置。
            if (focusAtSubmit === formRef.value?.ownerDocument.activeElement) {
                showFirstError(errors, true)
            }
        })(event)
    } finally {
        attempt.finish()
    }
}

// 计算表单根类名
const rootClasses = computed(() =>
    cn(
        props.inline && 'flex flex-wrap items-start gap-x-4 gap-y-2',
        props.class,
    )
)

// 提供给子组件的上下文
const formContext = computed(() => ({
    ...form,
    inline: props.inline,
    labelPosition: props.labelPosition,
    labelWidth: props.labelWidth,
    size: props.size,
}))

// 重置表单字段
function resetFields() {
    form.resetForm()
}

function onReset(event: Event) {
    const root = formRef.value
    if (!root || event.target !== root || event.defaultPrevented) return
    const paths = new Set(registeredFields().map(field => normalizedPath(field.path)))
    const initialValues = getResetValues()
    nativeReset.schedule(event)
    prepareNativeFormReset(root, name => {
        const path = normalizedPath(name)
        return paths.has(path) ? { value: getFieldValue(initialValues, path) } : undefined
    }, event)
}

// 清除验证状态
function clearValidate(fields?: string[]) {
    for (const field of fields?.length ? fields : Object.keys(form.errors.value)) {
        form.setFieldError(field, undefined)
    }
}

// 验证单个字段
async function validateField(field: string): Promise<boolean> {
    const { valid } = await form.validateField(field, { warn: false })
    return valid
}

function isVisibleControl(element: Element | null): element is Element {
    if (!element || element.matches('input[type="hidden"], [data-hidden]') || !element.getClientRects().length) return false
    return element.checkVisibility?.({ opacityProperty: true, visibilityProperty: true })
        ?? element.ownerDocument.defaultView?.getComputedStyle(element).visibility === 'visible'
}

function findFieldTarget(fields: string[]) {
    const root = formRef.value
    if (!root || !fields.length) return
    const paths = new Set(fields.map(normalizedPath))
    const ids = new Set([...controlTargets]
        .filter(target => paths.has(normalizedPath(target.path.value)))
        .map(target => target.id))
    // 规则声明顺序和字段注册顺序都可能与当前表单的阅读顺序不同。
    const names = new Set(fields.filter(Boolean))
    for (const control of root.querySelectorAll('[id], [data-form-field], [name]')) {
        const controlPath = control.getAttribute('data-form-field')
        const matches = ids.has(control.id)
            || (controlPath !== null && paths.has(normalizedPath(controlPath)))
            || ('form' in control && control.form === root && names.has(control.getAttribute('name') ?? ''))
        if (matches && isVisibleControl(control)) return control
    }

    // form 属性可以将表单外部的控件关联到该表单。
    return Array.from(root.elements).find(control =>
        (names.has(control.id) || names.has(control.getAttribute('name') ?? '')) && isVisibleControl(control)
    )
}

function scrollToControl(control: Element | undefined, block: 'center' | 'start') {
    control?.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)')?.matches ? 'instant' : 'smooth',
        block,
    })
}

function scrollToField(field: string) {
    scrollToControl(findFieldTarget([field]), 'start')
}

function showFirstError(errors: Record<string, string | undefined>, focus: boolean) {
    const fields = Object.keys(errors).filter(field => form.errors.value[field])
    const control = findFieldTarget(fields)
    if (focus && control instanceof HTMLElement) control.focus({ preventScroll: true })
    scrollToControl(control, 'center')
}

// 验证整个表单
async function validate(): Promise<boolean> {
    const attempt = beginValidation()
    try {
        const { valid, errors } = await form.validate()
        if (attempt.isCurrent() && !valid && props.scrollToError) {
            showFirstError(errors, false)
        }
        return valid
    } finally {
        attempt.finish()
    }
}

provide(formContextKey, formContext)
provide(formControlTargetKey, target => {
    controlTargets.add(target)
    return () => { controlTargets.delete(target) }
})
provide(formSchemaValidationKey, {
    hasSchema,
    setFieldValue: (field, value, shouldValidate = true) => {
        form.setFieldValue(field, value, false)
        if (shouldValidate) void form.validateField(field)
    },
    setFieldTouched: form.setFieldTouched,
    validateField: form.validateField,
})

defineExpose({
    validate,
    validateField,
    resetFields,
    clearValidate,
    scrollToField,
})
</script>

<template>
    <form
        ref="formRef"
        :class="rootClasses"
        @submit="onSubmit"
        @reset.capture="onReset"
    >
        <slot />
    </form>
</template>
