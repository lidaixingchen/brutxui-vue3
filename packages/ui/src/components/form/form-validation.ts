import { computed, getCurrentInstance, isRef, nextTick, onBeforeUnmount, toRaw, toValue, unref, watch } from 'vue'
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
type PathRegistration = (path: string | Ref<string>, options?: { schema?: unknown }) => PathState
type RegisteredField = FieldRules & { path: string; meta: FieldMeta }
type LegacyField = Omit<RegisteredField, 'path' | 'label'> & { label?: string | Ref<string> }
type FieldIndex = Ref<Record<string, LegacyField | LegacyField[]>>
type ValidationContext = {
    setFieldValue: ReturnType<typeof useForm>['setFieldValue']
    validateField?: ReturnType<typeof useForm>['validateField']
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

export function useFormValidation(initialValues: Values | undefined, getSchema: () => unknown) {
    const schema = computed(getSchema)
    const hasSchema = computed(() => Boolean(schema.value))
    const initialSchema = schema.value
    const values = isTypedSchema(initialSchema) && initialSchema.cast
        ? initialSchema.cast({ ...initialValues })
        : initialValues
    const form = useForm({ initialValues: values })
    const validateVeeField = form.validateField
    const instance = getCurrentInstance() as ComponentInternalInstance & { provides: Record<symbol, unknown> }

    // vee-validate 4 的注入键随版本而异，内部和公开上下文均使用当前表单的 setFieldValue。
    const contexts = Object.getOwnPropertySymbols(instance.provides)
        .map(key => instance.provides[key] as ValidationContext)
        .filter(candidate => candidate?.setFieldValue === form.setFieldValue)
    const context = contexts[0]!
    const legacyIndex = context.fieldsByPath ?? context.fields
    const legacySchemaMode = !!context.fields

    const createPathState = context.createPathState
    if (createPathState) {
        context.createPathState = (path, options) => createPathState(path, {
            ...options,
            schema: computed(() => {
                const active = schema.value
                if (!isTypedSchema(active)) return toValue(options?.schema)
                return { ...active, parse: active.parse, describe: () => active.describe?.(unref(path)) ?? {} }
            }),
        })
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
    let appliedAttempt = 0
    const displayedSchemaErrors = new Map<string, string>()
    const schemaValidity = new Map<string, boolean>()
    const pendingLegacyFields = new Map<string, { result?: FieldResult }>()
    let takeover: ReturnType<typeof runSchemaValidation> | undefined

    function invalidateSchema() {
        revision++
        if (context.isValidating) context.isValidating.value = false
    }

    async function runSchemaValidation(mode: SchemaValidationMode) {
        const currentSchema = schema.value
        const currentRevision = revision
        const attempt = ++latestAttempt
        if (context.isValidating) context.isValidating.value = true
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
            const current = currentRevision === revision && attempt >= appliedAttempt
            if (current) {
                appliedAttempt = attempt
                const currentFields = new Map(registeredFields().map(field => [field.path, field]))
                for (const [path, result] of fieldResults) {
                    const field = currentFields.get(path)
                    if (field) {
                        schemaValidity.set(path, result.valid)
                        if (mode === 'force') field.meta.validated = true
                        if (mode === 'silent' || (mode === 'validated-only' && !field.meta.validated)) {
                            field.meta.valid = result.valid
                            continue
                        }
                    }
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
            if (attempt === latestAttempt && currentRevision === revision && context.isValidating) {
                context.isValidating.value = false
            }
        }
    }

    async function validateForFields(mode?: SchemaValidationMode | boolean) {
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
        get: () => hasSchema.value ? validateForFields : undefined,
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
    onBeforeUnmount(invalidateSchema)

    const validateField = async (path: string, options?: ValidationOptions): Promise<FieldResult> => {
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

    form.validateField = validateField
    for (const target of contexts) target.validateField = validateField

    return { form, schema, hasSchema, invalidateSchema, registeredFields }
}
