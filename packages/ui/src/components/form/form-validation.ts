import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, toValue, unref, watch } from 'vue'
import type { ComponentInternalInstance } from 'vue'
import { FormContextKey, useForm } from 'vee-validate'
import type { FormContext, FormValidationResult, PathState, PrivateFormContext, SchemaValidationMode, ValidationOptions } from 'vee-validate'
import { evaluateSchema, isTypedSchema, normalizedPath } from './form-schema'
import type { FieldResult, Values } from './form-schema'

type VeeForm = FormContext<Values>
type SubmitFactory = VeeForm['handleSubmit']['withControlled']

function validField(): FieldResult {
    return { valid: true, errors: [] }
}

function closestRegisteredPath(path: string, fields: Map<string, PathState>) {
    let parent = path
    while (!fields.has(parent)) {
        const separator = Math.max(parent.lastIndexOf('.'), parent.lastIndexOf('['))
        if (separator <= 0) return path
        parent = parent.slice(0, separator)
    }
    return parent
}

export function useFormValidation(
    initialValues: Values | undefined,
    getSchema: () => unknown,
    beforeValidation: () => void,
    beforeReset: () => void,
) {
    const schema = computed(getSchema)
    const hasSchema = computed(() => Boolean(schema.value))
    const initialSchema = schema.value
    const values = isTypedSchema(initialSchema) && initialSchema.cast
        ? initialSchema.cast({ ...initialValues })
        : initialValues
    const form = useForm({ initialValues: values })
    const validateVeeForm = form.validate
    const validateVeeField = form.validateField
    const resetVeeForm = form.resetForm
    const submitVeeForm = form.submitForm
    const instance = getCurrentInstance() as ComponentInternalInstance & { provides: Record<symbol, unknown> }

    // useForm 同时提供内部字段上下文，并返回供后代使用的公开上下文。
    const context = instance.provides[FormContextKey] as PrivateFormContext<Values>
    const veeIsValidating = context.isValidating
    const localResetPending = ref(0)
    const isValidating = computed(() => veeIsValidating.value || localResetPending.value > 0)
    let resetRevision = 0
    let localResetScheduled = false
    let localResetResults: Record<string, FieldResult> | undefined

    const { createPathState, getAllPathStates: registeredFields } = context
    context.createPathState = (path, options) => {
        const validateField = options?.validate
        return createPathState(path, {
            ...options,
            validate: validateField && ((validationOptions) => {
                const pending = validateField(validationOptions)
                if (!localResetScheduled || validationOptions?.mode !== 'silent') return pending
                const reset = resetRevision
                localResetPending.value++
                return pending.finally(() => {
                    if (reset === resetRevision) localResetPending.value--
                })
            }),
            schema: computed(() => {
                const active = schema.value
                if (!isTypedSchema(active)) return toValue(options?.schema)
                return { ...active, parse: active.parse, describe: () => active.describe?.(unref(path)) ?? {} }
            }),
        })
    }

    let revision = 0
    let latestAttempt = 0
    let pendingVisibleAttempt = 0
    let pendingSilentAttempt: { id: number; visiblePriority: number } | undefined
    let appliedVisibleAttempt = 0
    let appliedSilentAttempt = 0
    const displayedSchemaErrors = new Map<string, string>()
    const schemaValidity = new Map<string, boolean>()
    let takeover: ReturnType<typeof runSchemaValidation> | undefined

    function invalidateSchema() {
        revision++
        pendingVisibleAttempt = 0
        pendingSilentAttempt = undefined
        appliedVisibleAttempt = 0
        appliedSilentAttempt = 0
        veeIsValidating.value = false
    }

    async function runSchemaValidation(mode: SchemaValidationMode) {
        const currentSchema = schema.value
        const currentRevision = revision
        const attempt = ++latestAttempt
        const silent = mode === 'silent'
        // 静默校验与显式校验重叠时，显式结果负责最终的错误和有效性。
        const visiblePriority = pendingVisibleAttempt || attempt
        if (silent) pendingSilentAttempt = { id: attempt, visiblePriority }
        else pendingVisibleAttempt = attempt
        veeIsValidating.value = true
        try {
            const fields = new Map(registeredFields().map(field => [field.path, field]))
            const evaluated = await evaluateSchema(currentSchema, form.values, fields)
            const fieldResults = new Map<string, FieldResult>()
            for (const [path, result] of evaluated.results) {
                const fieldPath = closestRegisteredPath(path, fields)
                const messages = [...(fieldResults.get(fieldPath)?.errors ?? []), ...result.errors]
                fieldResults.set(fieldPath, { errors: messages, valid: messages.length === 0 })
            }
            for (const path of [...fields.keys(), ...displayedSchemaErrors.keys()]) {
                if (!fieldResults.has(path)) fieldResults.set(path, validField())
            }
            const errors = Object.fromEntries([...fieldResults].flatMap(([path, field]) =>
                field.errors.length ? [[path, field.errors[0]!]] : [],
            ))
            const current = currentRevision === revision && (silent
                ? appliedVisibleAttempt < visiblePriority && attempt >= appliedSilentAttempt
                : attempt >= appliedVisibleAttempt)
            if (current) {
                if (silent) appliedSilentAttempt = attempt
                else appliedVisibleAttempt = attempt
                const currentFields = new Map(registeredFields().map(field => [field.path, field]))
                for (const [path, result] of fieldResults) {
                    const field = currentFields.get(path)
                    if (field) {
                        schemaValidity.set(path, result.valid)
                        if (mode === 'force') field.validated = true
                        if (silent || (mode === 'validated-only' && !field.validated)) {
                            field.valid = result.valid
                            continue
                        }
                    }
                    if (silent) continue
                    form.setFieldError(path, result.errors)
                    if (result.valid) displayedSchemaErrors.delete(path)
                    else displayedSchemaErrors.set(path, result.errors[0]!)
                }
            }
            return {
                result: {
                    valid: Object.keys(errors).length === 0,
                    results: Object.fromEntries(fieldResults),
                    errors,
                    values: evaluated.values,
                    source: 'schema',
                } satisfies FormValidationResult<Values>,
                pathResults: evaluated.results,
                current,
            }
        } finally {
            if (currentRevision === revision) {
                if (pendingVisibleAttempt === attempt) pendingVisibleAttempt = 0
                if (pendingSilentAttempt?.id === attempt) pendingSilentAttempt = undefined
                veeIsValidating.value = Boolean(pendingVisibleAttempt)
                    || (pendingSilentAttempt !== undefined && appliedVisibleAttempt < pendingSilentAttempt.visiblePriority)
            }
        }
    }

    async function validateForFields(mode: SchemaValidationMode) {
        beforeValidation()
        const { result, current } = await (takeover ?? runSchemaValidation(mode))
        if (!current && mode !== 'force') {
            const results = Object.fromEntries(registeredFields().map(({ path, valid, errors }) => [path, { valid, errors }]))
            return { ...result, results }
        }
        return result
    }

    Object.defineProperty(context, 'validateSchema', {
        get: () => {
            if (hasSchema.value) return validateForFields
            const results = localResetResults
            return results ? async () => ({ results }) : undefined
        },
    })

    function clearSchemaValidation() {
        const fields = new Map(registeredFields().map(field => [field.path, field]))
        for (const [path, message] of displayedSchemaErrors) {
            if (form.errors.value[path] === message) form.setFieldError(path, undefined)
        }
        for (const [path, valid] of schemaValidity) {
            const field = fields.get(path)
            if (field && field.valid === valid) field.valid = !form.errors.value[path]
        }
        displayedSchemaErrors.clear()
        schemaValidity.clear()
    }

    watch(schema, (current, previous) => {
        invalidateSchema()
        if (!current) {
            clearSchemaValidation()
            return
        }
        const validation = runSchemaValidation('validated-only')
        if (!previous) {
            // 让 vee-validate 的两种字段校验一起接管尚未完成的局部规则。
            takeover = validation
            try {
                for (const field of registeredFields()) {
                    if (field.pending) void field.validate?.()
                    void field.validate?.({ mode: 'silent' })
                }
            } finally {
                takeover = undefined
            }
        }
    }, { flush: 'sync' })
    watch(() => hasSchema.value ? form.values : undefined, (values, previous) => {
        if (values && values === previous) invalidateSchema()
    }, { deep: true, flush: 'sync' })
    onBeforeUnmount(() => {
        resetRevision++
        localResetScheduled = false
        localResetPending.value = 0
        invalidateSchema()
    })

    const validateField = async (path: string, options?: Partial<ValidationOptions>): Promise<FieldResult> => {
        beforeValidation()
        const normalized = normalizedPath(path)
        if (!hasSchema.value) return validateVeeField(normalized, options)
        const field = registeredFields().find(candidate => candidate.path === normalized)
        const mode = options?.mode ?? 'validated-only'
        if (field && mode !== 'silent') field.validated = true
        const { result, pathResults } = await runSchemaValidation(mode)
        const fieldResult = field ? result.results[normalized] : pathResults.get(normalized)
        return fieldResult ?? validField()
    }

    const validate: VeeForm['validate'] = options => {
        beforeValidation()
        return validateVeeForm(options)
    }
    const resetForm: VeeForm['resetForm'] = (...args) => {
        beforeValidation()
        beforeReset()
        const reset = ++resetRevision
        localResetScheduled = false
        localResetPending.value = 0
        if (hasSchema.value) invalidateSchema()
        resetVeeForm(...args)
        if (!hasSchema.value) {
            // vee-validate 会在 nextTick 重新检查字段有效性，单独追踪这批规则的完成状态。
            localResetScheduled = true
            void nextTick(() => {
                if (reset === resetRevision) localResetScheduled = false
            })
            displacePendingFieldRules()
        }
    }

    function displacePendingFieldRules() {
        const pending = registeredFields().filter(field => field.pending && field.validate)
        if (!pending.length) return
        // 用当前字段状态替换 vee-validate 的在途可见校验。重置安排的静默校验仍执行实际规则。
        localResetResults = Object.fromEntries(pending.map(field => {
            let valid: boolean | undefined
            return [field.path, {
                get errors() {
                    valid = field.valid
                    return field.errors
                },
                get valid() { return valid ?? field.valid },
            }]
        }))
        try {
            for (const field of pending) {
                const validated = field.validated
                void field.validate?.()
                field.validated = validated
                field.pending = false
            }
        } finally {
            localResetResults = undefined
        }
    }

    function synchronizeSubmit(factory: SubmitFactory): SubmitFactory {
        return (onValid, onInvalid) => event => {
            beforeValidation()
            const reset = resetRevision
            return factory((values, actions) => {
                beforeValidation()
                return reset === resetRevision ? onValid(values, { ...actions, resetForm }) : undefined
            }, onInvalid && (result => {
                beforeValidation()
                if (reset === resetRevision) onInvalid(result)
            }))(event)
        }
    }

    const handleSubmit = Object.assign(synchronizeSubmit(form.handleSubmit), {
        withControlled: synchronizeSubmit(form.handleSubmit.withControlled),
    })
    const submitForm: VeeForm['submitForm'] = event => {
        beforeValidation()
        return submitVeeForm(event)
    }
    const validation = { validate, validateField, resetForm, handleSubmit, isValidating }
    Object.assign(context, validation)
    Object.assign(form, validation, { submitForm, handleReset: () => resetForm() })

    return { form, schema, hasSchema, registeredFields }
}
