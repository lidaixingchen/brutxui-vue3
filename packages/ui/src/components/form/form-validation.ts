import { computed, getCurrentInstance, isRef, nextTick, onBeforeUnmount, ref, toRaw, toValue, unref, watch } from 'vue'
import type { ComponentInternalInstance, Ref } from 'vue'
import { useForm } from 'vee-validate'
import { evaluateSchema, isTypedSchema, normalizedPath } from './form-schema'
import type { FieldResult, Values } from './form-schema'

type SchemaValidationMode = 'silent' | 'validated-only' | 'force'
type ValidationOptions = { mode?: SchemaValidationMode; warn?: boolean }
type Result = {
    valid: boolean
    results: Record<string, FieldResult>
    errors: Record<string, string>
    values?: Values
    source: 'schema'
}
type FieldMeta = { pending: boolean; valid: boolean; validated: boolean }
type FieldRules = {
    label?: string
    bails?: boolean
    errors?: string[] | Readonly<Ref<string[]>>
    validate?: (options?: ValidationOptions) => Promise<Pick<FieldResult, 'errors'> & Partial<FieldResult>>
}
type PathState = FieldRules & FieldMeta & { path: string }
type PathRegistration = (path: string | Ref<string>, options?: { schema?: unknown; validate?: FieldRules['validate'] }) => PathState
type RegisteredField = FieldRules & { path: string; meta: FieldMeta }
type LegacyField = Omit<RegisteredField, 'path' | 'label'> & { label?: string | Ref<string> }
type FieldIndex = Ref<Record<string, LegacyField | LegacyField[]>>
type VeeForm = ReturnType<typeof useForm>
type SubmitFactory = VeeForm['handleSubmit']['withControlled']
type ValidationContext = {
    setFieldValue: VeeForm['setFieldValue']
    validate: VeeForm['validate']
    validateField?: VeeForm['validateField']
    resetForm: VeeForm['resetForm']
    handleReset?: VeeForm['handleReset']
    handleSubmit?: VeeForm['handleSubmit']
    submitForm?: VeeForm['submitForm']
    validateSchema?: (mode?: SchemaValidationMode | boolean) => Promise<Result | Result['results']>
    getAllPathStates?: () => PathState[]
    createPathState?: PathRegistration
    fieldsByPath?: FieldIndex
    fields?: FieldIndex
    setFieldErrorBag?: (path: string, errors: string[]) => void
    isValidating?: Ref<boolean>
}

function validField(): FieldResult {
    return { valid: true, errors: [] }
}

function closestRegisteredPath(path: string, fields: Map<string, RegisteredField>) {
    let parent = path
    while (!fields.has(parent)) {
        const separator = Math.max(parent.lastIndexOf('.'), parent.lastIndexOf('['))
        if (separator <= 0) return path
        parent = parent.slice(0, separator)
    }
    return parent
}

function protectLegacyFieldSettlement(errors: Readonly<Ref<string[]>>, meta: FieldMeta, current: () => FieldResult | undefined) {
    // vee-validate 4.0 在置空 pending 后直接写入字段自身的 ref 和 valid。
    const value = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(errors), 'value')!
    const rawMeta = toRaw(meta)
    let valid = rawMeta.valid
    Object.defineProperty(errors, 'value', {
        configurable: true,
        get: value.get,
        set(messages: string[]) {
            const result = current()
            value.set!.call(errors, result ? result.errors.slice(0, 1) : messages)
        },
    })
    Object.defineProperty(rawMeta, 'valid', {
        configurable: true,
        enumerable: true,
        get: () => valid,
        set(next: boolean) { valid = current()?.valid ?? next },
    })
    return () => {
        Reflect.deleteProperty(errors, 'value')
        Object.defineProperty(rawMeta, 'valid', { value: valid, writable: true, enumerable: true, configurable: true })
    }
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

    // vee-validate 4 的注入键随版本而异，内部和公开上下文均使用当前表单的 setFieldValue。
    const contexts = Object.getOwnPropertySymbols(instance.provides)
        .map(key => instance.provides[key] as ValidationContext)
        .filter(candidate => candidate?.setFieldValue === form.setFieldValue)
    const context = contexts[0]!
    const legacyIndex = context.fieldsByPath ?? context.fields
    const legacySchemaMode = !!context.fields
    const veeIsValidating = context.isValidating
    const localResetPending = ref(0)
    const isValidating = computed(() => Boolean(veeIsValidating?.value) || localResetPending.value > 0)
    let resetRevision = 0
    let localResetScheduled = false
    let localResetResults: Record<string, FieldResult> | undefined

    const createPathState = context.createPathState
    if (createPathState) {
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
    }

    function registeredFields() {
        if (context.getAllPathStates) {
            return context.getAllPathStates().map(field => ({ ...field, meta: field }))
        }
        return Object.entries(unref(legacyIndex) ?? {}).flatMap(([path, entry]) => {
            const field = Array.isArray(entry) ? entry[0] : entry
            return field ? [{ ...field, path: normalizedPath(path), label: unref(field.label), errors: toRaw(field).errors }] : []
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
    const pendingLegacyFields = new Map<string, { result?: FieldResult }>()
    let takeover: ReturnType<typeof runSchemaValidation> | undefined

    function invalidateSchema() {
        revision++
        pendingVisibleAttempt = 0
        pendingSilentAttempt = undefined
        appliedVisibleAttempt = 0
        appliedSilentAttempt = 0
        if (veeIsValidating) veeIsValidating.value = false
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
        if (veeIsValidating) veeIsValidating.value = true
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
                        if (mode === 'force') field.meta.validated = true
                        if (silent || (mode === 'validated-only' && !field.meta.validated)) {
                            field.meta.valid = result.valid
                            continue
                        }
                    }
                    if (silent) continue
                    const pendingLegacyField = pendingLegacyFields.get(path)
                    if (pendingLegacyField) pendingLegacyField.result = result
                    form.setFieldError(path, legacySchemaMode ? result.errors[0] : result.errors)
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
                } satisfies Result,
                pathResults: evaluated.results,
                current,
            }
        } finally {
            if (currentRevision === revision) {
                if (pendingVisibleAttempt === attempt) pendingVisibleAttempt = 0
                if (pendingSilentAttempt?.id === attempt) pendingSilentAttempt = undefined
                if (veeIsValidating) {
                    veeIsValidating.value = Boolean(pendingVisibleAttempt)
                        || (pendingSilentAttempt !== undefined && appliedVisibleAttempt < pendingSilentAttempt.visiblePriority)
                }
            }
        }
    }

    async function validateForFields(mode?: SchemaValidationMode | boolean) {
        beforeValidation()
        const { result, current } = await (takeover ?? runSchemaValidation(
            typeof mode === 'string' ? mode : mode ? 'force' : 'validated-only',
        ))
        if (!current && mode !== 'force' && mode !== true) {
            const results = Object.fromEntries(registeredFields().map(field => [field.path, {
                valid: field.meta.valid,
                errors: unref(field.errors) ?? [],
            }]))
            return legacySchemaMode ? results : { ...result, results }
        }
        return legacySchemaMode ? result.results : result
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
            if (field && field.meta.valid === valid) field.meta.valid = !form.errors.value[path]
        }
        displayedSchemaErrors.clear()
        schemaValidity.clear()
    }

    const setFieldErrorBag = context.setFieldErrorBag
    if (setFieldErrorBag) {
        context.setFieldErrorBag = (path, errors) => {
            const result = hasSchema.value && pendingLegacyFields.get(normalizedPath(path))?.result
            setFieldErrorBag(path, result ? result.errors : errors)
        }
    }

    if (legacyIndex) watch(hasSchema, (active, _, onCleanup) => {
        if (!active) return
        const stops = registeredFields().filter(field => field.meta.pending).map(field => {
            const pending: { result?: FieldResult } = {}
            pendingLegacyFields.set(field.path, pending)
            let release: (() => void) | undefined

            function stop() {
                unwatch()
                release?.()
                release = undefined
                if (pendingLegacyFields.get(field.path) === pending) pendingLegacyFields.delete(field.path)
            }

            const unwatch = watch(() => field.meta.pending, () => {
                if (legacySchemaMode && pending.result && isRef(field.errors)) {
                    release = protectLegacyFieldSettlement(field.errors, field.meta, () => hasSchema.value ? pending.result : undefined)
                }
                void nextTick(stop)
            }, { flush: 'sync', once: true })
            return stop
        })
        onCleanup(() => {
            for (const stop of stops) stop()
        })
    }, { flush: 'sync' })

    watch(schema, (current, previous) => {
        invalidateSchema()
        if (!current) {
            clearSchemaValidation()
            return
        }
        const validation = runSchemaValidation('validated-only')
        if (!previous && !legacyIndex) {
            // 让 vee-validate 的两种字段校验一起接管尚未完成的局部规则。
            takeover = validation
            try {
                for (const field of registeredFields()) {
                    if (field.meta.pending) void field.validate?.()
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

    const validateField = async (path: string, options?: ValidationOptions): Promise<FieldResult> => {
        beforeValidation()
        const normalized = normalizedPath(path)
        if (!hasSchema.value) {
            if (validateVeeField) {
                const legacyPath = legacyIndex && Object.keys(unref(legacyIndex)).find(key => normalizedPath(key) === normalized)
                if (legacyIndex && legacyPath === undefined && options?.warn === false) return validField()
                return validateVeeField(legacyPath ?? normalized, options)
            }
            const field = registeredFields().find(candidate => candidate.path === normalized)
            const result = await field?.validate?.(options)
            return result ? { ...result, valid: result.valid ?? !result.errors.length } : validField()
        }
        const field = registeredFields().find(candidate => candidate.path === normalized)
        const mode = options?.mode ?? 'validated-only'
        if (field && mode !== 'silent') field.meta.validated = true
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
        if (!hasSchema.value && createPathState) {
            // vee-validate 会在 nextTick 重新检查字段有效性，单独追踪这批规则的完成状态。
            localResetScheduled = true
            void nextTick(() => {
                if (reset === resetRevision) localResetScheduled = false
            })
            displacePendingFieldRules()
        }
    }

    function displacePendingFieldRules() {
        const pending = context.getAllPathStates?.().filter(field => field.pending && field.validate)
        if (!pending?.length) return
        // 用当前字段状态替换 vee-validate 的在途可见校验。重置安排的静默校验仍执行实际规则。
        localResetResults = Object.fromEntries(pending.map(field => {
            let valid: boolean | undefined
            return [field.path, {
                get errors() {
                    valid = field.valid
                    return unref(field.errors) ?? []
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

    const handleSubmit = synchronizeSubmit(form.handleSubmit)
    const withControlled = form.handleSubmit.withControlled
    if (withControlled) Object.assign(handleSubmit, { withControlled: synchronizeSubmit(withControlled) })
    const submitForm: VeeForm['submitForm'] = event => {
        beforeValidation()
        return submitVeeForm(event)
    }
    Object.assign(form, { validate, validateField, resetForm, handleSubmit, submitForm })
    for (const target of contexts) {
        Object.assign(target, { validate, validateField, resetForm, handleSubmit, submitForm })
        if (veeIsValidating) target.isValidating = isValidating
        if (target.handleReset) target.handleReset = () => resetForm()
    }

    return { form, schema, hasSchema, registeredFields }
}
