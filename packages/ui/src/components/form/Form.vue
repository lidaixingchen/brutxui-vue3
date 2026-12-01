<script setup lang="ts">
import { provide, computed, ref, watch, onBeforeUnmount } from 'vue'
import { prepareNativeFormReset, useAfterNativeFormReset } from '@/lib/native-form-reset'
import { cn } from '@/lib/utils'
import { formContextKey, formControlTargetKey, formSchemaValidationKey, type FormControlTarget } from './form-context'
import { getFieldValue, normalizedPath } from './form-schema'
import { useFormValidation } from './form-validation'

interface FormProps {
    /** 行内表单布局 */
    inline?: boolean
    /** 标签位置 */
    labelPosition?: 'left' | 'right' | 'top'
    /** 标签宽度 */
    labelWidth?: string | number
    /** 验证失败时滚动到首个可见的错误字段 */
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
const { form, schema, hasSchema, invalidateSchema, registeredFields } = useFormValidation(
    props.initialValues,
    () => props.validationSchema,
)

let invalidateValidation: (() => void) | undefined

function beginValidation() {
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

const nativeReset = useAfterNativeFormReset(resetFields)

onBeforeUnmount(() => invalidateValidation?.())
watch(schema, () => invalidateValidation?.(), { flush: 'sync' })

async function onSubmit(event: Event) {
    nativeReset.flush()
    const attempt = beginValidation()
    try {
        await form.handleSubmit((values) => {
            nativeReset.flush()
            if (attempt.isCurrent()) emit('submit', values)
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
    invalidateValidation?.()
    invalidateSchema()
    form.resetForm()
}

function onReset(event: Event) {
    const root = formRef.value
    if (!root || event.target !== root || event.defaultPrevented) return
    const paths = new Set(registeredFields().map(field => normalizedPath(field.path)))
    const initialValues = form.meta.value.initialValues ?? {}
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

function findFieldTarget(field: string) {
    const root = formRef.value
    if (!root) return
    const path = normalizedPath(field)
    const ids = new Set([...controlTargets]
        .filter(target => normalizedPath(target.path.value) === path)
        .map(target => target.id))
    for (const control of root.querySelectorAll('[id], [data-form-field]')) {
        const controlPath = control.getAttribute('data-form-field')
        if ((ids.has(control.id) || (controlPath !== null && normalizedPath(controlPath) === path))
            && isVisibleControl(control)) return control
    }

    // 同名原生控件可返回 RadioNodeList，按 DOM 顺序找到第一个可见控件。
    const namedItem = root.elements.namedItem(field)
    if (namedItem instanceof Element) return isVisibleControl(namedItem) ? namedItem : undefined
    return Array.from(namedItem ?? []).find(isVisibleControl)
}

function scrollToControl(control: Element | undefined) {
    control?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
    })
}

function scrollToField(field: string) {
    scrollToControl(findFieldTarget(field))
}

// 验证整个表单
async function validate(): Promise<boolean> {
    const attempt = beginValidation()
    try {
        const result = await form.validate()
        const { valid, errors } = typeof result === 'boolean' ? { valid: result, errors: form.errors.value } : result
        if (attempt.isCurrent() && !valid && props.scrollToError) {
            for (const field of Object.keys(errors)) {
                if (!form.errors.value[field]) continue
                const control = findFieldTarget(field)
                if (control) {
                    scrollToControl(control)
                    break
                }
            }
        }
        return valid
    } finally {
        attempt.finish()
    }
}

// 引用级监听 initialValues：deep 监听会在父组件传入同值新对象或大对象逐字段变化时
// 无谓地重置表单并清空错误状态；引用不变（或表单已 dirty）时不重置
watch(
    () => props.initialValues,
    (newValues) => {
        if (newValues && !form.meta.value.dirty) {
            invalidateValidation?.()
            invalidateSchema()
            form.resetForm({ values: newValues })
        }
    },
)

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
