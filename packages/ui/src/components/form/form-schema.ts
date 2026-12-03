import { toRaw } from 'vue'
import { validate as validateRule } from 'vee-validate'

export type Values = Record<string, unknown>
export type FieldResult = { valid: boolean; errors: string[] }
type TypedSchemaError = { path?: string; errors: string[] }
type TypedSchema = {
    __type: 'VVTypedSchema'
    parse: (values: Values, context: { formData: Values }) => Promise<{ errors: TypedSchemaError[]; value?: Values }>
    cast?: (values: Values) => Values
    describe?: (path: string) => { required?: boolean } | undefined
}

const arrayIndex = /\["(\d+)"\]|\.(\d+)(?=\.|\[|$)/g
const literalPath = /^\[[^\]]+\]$/

export function normalizedPath(path: string) {
    if (literalPath.test(path)) return path
    return path.replace(arrayIndex, (_, quoted, dotted) => `[${quoted ?? dotted}]`)
}

export function getFieldValue(values: Values, path: string): unknown {
    if (literalPath.test(path)) return values[path.slice(1, -1)]
    return path.split(/\.|\[(\d+)\]/).filter(Boolean).reduce<unknown>((value, key) => (
        value != null && typeof value === 'object' ? (value as Values)[key] : undefined
    ), values)
}

export function isTypedSchema(schema: unknown): schema is TypedSchema {
    const typed = schema as Partial<TypedSchema> | undefined
    return typed?.__type === 'VVTypedSchema' && typeof typed.parse === 'function'
}

export function copyValues<T>(value: T): T {
    if (value === null || typeof value !== 'object') return value
    const original = toRaw(value)
    if (Array.isArray(original)) return original.map(copyValues) as T
    if (original instanceof Date) return new Date(original.getTime()) as T
    if (original instanceof Map) {
        return new Map([...original].map(([key, item]) => [copyValues(key), copyValues(item)])) as T
    }
    if (original instanceof Set) return new Set([...original].map(copyValues)) as T
    if (Object.getPrototypeOf(original) === Object.prototype || Object.getPrototypeOf(original) === null) {
        return Object.fromEntries(Object.entries(original).map(([key, item]) => [key, copyValues(item)])) as T
    }
    return original
}

type YupSchema = {
    validate: (values: Values, options: Values) => Promise<Values>
}

type YupValidationError = TypedSchemaError & { name: string; inner?: TypedSchemaError[] }

export async function evaluateSchema(
    schema: unknown,
    values: Values,
    fields: Map<string, { label?: string; bails?: boolean }>,
): Promise<{ results: Map<string, FieldResult>; values?: Values }> {
    let errors: TypedSchemaError[]
    let output: Values | undefined
    if (isTypedSchema(schema)) {
        const parsed = await schema.parse(copyValues(values), { formData: copyValues(values) })
        errors = parsed.errors
        output = parsed.value
    } else if (typeof (schema as Partial<YupSchema>).validate === 'function') {
        const yup = schema as YupSchema
        try {
            await yup.validate(copyValues(values), { abortEarly: false, context: copyValues(values) })
            errors = []
        } catch (error) {
            const failure = error as YupValidationError
            if (failure?.name !== 'ValidationError') throw error
            errors = failure.inner?.length ? failure.inner : [failure]
        }
    } else {
        const snapshot = copyValues(values)
        errors = await Promise.all(Object.entries(schema as Record<string, Parameters<typeof validateRule>[1]>).map(
            async ([path, rule]) => {
                const field = fields.get(normalizedPath(path))
                const result = await validateRule(getFieldValue(snapshot, normalizedPath(path)), rule, {
                    name: path,
                    label: field?.label,
                    values: snapshot,
                    bails: field?.bails ?? true,
                })
                return { path, errors: result.errors }
            },
        ))
    }

    const results = new Map<string, FieldResult>()
    for (const error of errors) {
        const path = normalizedPath(error.path ?? '')
        const messages = [...(results.get(path)?.errors ?? []), ...error.errors]
        results.set(path, { errors: messages, valid: messages.length === 0 })
    }
    return { results, values: output }
}
