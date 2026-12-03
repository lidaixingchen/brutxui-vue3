import { computed, getCurrentInstance, nextTick, onBeforeUnmount, ref, toValue, unref, watch } from 'vue'
import type { ComponentInternalInstance } from 'vue'
import { FormContextKey, useForm } from 'vee-validate'
import type { FormContext, FormValidationResult, PathState, PrivateFormContext, SchemaValidationMode, ValidationOptions } from 'vee-validate'
import { copyValues, evaluateSchema, isTypedSchema, normalizedPath } from './form-schema'
import type { FieldResult, Values } from './form-schema'

type VeeForm = FormContext<Values>
type SubmitFactory = VeeForm['handleSubmit']['withControlled']

function validField(): FieldResult {
    return { valid: true, errors: [] }
}

function currentFieldResults(fields: PathState[]): Record<string, FieldResult> {
    return Object.fromEntries(fields.map(field => {
        let valid: boolean | undefined
        return [field.path, {
            get errors() {
                valid = field.valid
                return field.errors
            },
            get valid() { return valid ?? field.valid },
        }]
    }))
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
    getInitialValues: () => Values | undefined,
    getSchema: () => unknown,
    beforeValidation: () => void,
    beforeReset: () => void,
) {
    const schema = computed(getSchema)
    const hasSchema = computed(() => Boolean(schema.value))
    function castInitialValues(values: Values | undefined) {
        const currentSchema = schema.value
        return isTypedSchema(currentSchema) && currentSchema.cast
            ? currentSchema.cast(copyValues({ ...values }))
            : copyValues(values)
    }
    const form = useForm({ initialValues: castInitialValues(getInitialValues()) })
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
    let replacementInitialValues: Values | undefined
    let localResetScheduled = false
    let localResetResults: Record<string, FieldResult> | undefined

    const { createPathState, getAllPathStates: registeredFields } = context
    const fieldsByPath = () => new Map(registeredFields().map(field => [normalizedPath(field.path), field]))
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
    let latestVisibleAttempt = 0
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
        else {
            latestVisibleAttempt = attempt
            pendingVisibleAttempt = attempt
        }
        veeIsValidating.value = true
        try {
            const evaluated = await evaluateSchema(currentSchema, form.values, fieldsByPath())
            const fields = fieldsByPath()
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
                : attempt === latestVisibleAttempt)
            if (current) {
                if (silent) appliedSilentAttempt = attempt
                else appliedVisibleAttempt = attempt
                for (const [path, result] of fieldResults) {
                    const field = fields.get(path)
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
            // vee-validate 会稍后读取结果并写回字段，届时保留字段的最新状态。
            return { ...result, results: currentFieldResults(registeredFields()) }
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
    const resetForm: VeeForm['resetForm'] = (state, options) => {
        beforeValidation()
        beforeReset()
        const reset = ++resetRevision
        localResetScheduled = false
        localResetPending.value = 0
        if (hasSchema.value) invalidateSchema()
        const replacement = replacementInitialValues
        replacementInitialValues = undefined
        if (replacement && !state?.values) {
            replaceInitialValues(replacement, state)
        } else {
            resetVeeForm(state, options)
        }
        if (!hasSchema.value) {
            // vee-validate 会在 nextTick 重新检查字段有效性，单独追踪这批规则的完成状态。
            localResetScheduled = true
            void nextTick(() => {
                if (reset === resetRevision) localResetScheduled = false
            })
            displacePendingFieldRules()
        }
    }

    function replaceInitialValues(values: Values, state: Parameters<VeeForm['resetForm']>[0]) {
        const fields = new Set(registeredFields())
        const entries = Object.entries(values)
        const hasLiteralPaths = entries.some(([key]) => !key || /\.|\[(\d+)\]|^\[.+\]$/.test(key))
        // 强制重置按路径写入，较长路径先于其父路径，随后恢复初值的字面量键。
        const resetValues = hasLiteralPaths
            ? Object.fromEntries(entries.sort(([left], [right]) => right.length - left.length))
            : values
        resetVeeForm({ ...state, values: resetValues }, { force: true })
        // 初值中没有挂载字段的键仍属于值，不能进入受控字段集合。
        for (const field of registeredFields().filter(field => !fields.has(field))) {
            context.removePathState(field.path, field.id as number)
        }
        context.initialValues.value = copyValues(values)
        if (hasLiteralPaths) {
            for (const key of Object.keys(context.values)) delete context.values[key]
            form.setValues(copyValues(values), false)
        }
    }

    watch(getInitialValues, (values) => {
        if (values === undefined) return
        replacementInitialValues = castInitialValues(values)
        if (!form.meta.value.dirty) resetForm()
    })

    function getResetValues() {
        return replacementInitialValues ?? form.meta.value.initialValues ?? {}
    }

    function displacePendingFieldRules() {
        const pending = registeredFields().filter(field => field.pending && field.validate)
        if (!pending.length) return
        // 用当前字段状态替换 vee-validate 的在途可见校验。重置安排的静默校验仍执行实际规则。
        localResetResults = currentFieldResults(pending)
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

    return { form, schema, hasSchema, registeredFields, getResetValues }
}
