import { computed, nextTick, onBeforeUnmount, shallowRef, triggerRef, watch, type ObjectDirective, type VNode } from 'vue'

type NativeReset = { callbacks: Set<() => void>; deferred: boolean }

const nativeResets = new WeakMap<Event, NativeReset>()

function afterResetDispatch(event: Event, callback: () => void) {
    const reset = nativeResets.get(event) ?? { callbacks: new Set<() => void>(), deferred: false }
    reset.callbacks.add(callback)
    nativeResets.set(event, reset)
}

function flushNativeFormReset(event: Event) {
    const reset = nativeResets.get(event)
    if (!reset) return
    // 真实点击可在 reset 的监听器之间执行微任务，需等派发和默认行为结束。
    if (event.eventPhase !== Event.NONE) {
        if (!reset.deferred) {
            reset.deferred = true
            setTimeout(() => flushNativeFormReset(event))
        }
        return
    }
    nativeResets.delete(event)
    reset.callbacks.forEach(callback => callback())
}

export function useAfterNativeFormReset(onReset: () => void) {
    const pendingResets = shallowRef(new Set<Event>())

    function schedule(event: Event) {
        if (pendingResets.value.has(event)) return
        pendingResets.value.add(event)
        afterResetDispatch(event, () => {
            if (pendingResets.value.delete(event) && !event.defaultPrevented) onReset()
        })
        triggerRef(pendingResets)
    }

    function flush() {
        pendingResets.value.forEach(flushNativeFormReset)
    }

    watch(pendingResets, flush)
    onBeforeUnmount(() => pendingResets.value.clear())

    return { schedule, flush }
}

export function useNativeFormReset<T>(controlledValue: () => T | undefined, initialValue: T, afterReset?: () => void) {
    const localValue = shallowRef(initialValue)
    const resetValue = computed(() => {
        const controlled = controlledValue()
        return controlled === undefined ? initialValue : controlled
    })
    const value = computed(() => {
        const controlled = controlledValue()
        return controlled === undefined ? localValue.value : controlled
    })
    const resetting = shallowRef(false)
    const { schedule, flush: flushFormReset } = useAfterNativeFormReset(finishReset)
    let anchor: HTMLElement | undefined
    let listenerRoot: Node | undefined

    function getOwner() {
        if (!anchor) return null
        if (anchor instanceof HTMLButtonElement || anchor instanceof HTMLInputElement) return anchor.form
        const formId = anchor.getAttribute('form')
        if (formId === null) return anchor.closest('form')
        const owner = (listenerRoot as Document | ShadowRoot | undefined)?.getElementById?.(formId)
        return owner instanceof HTMLFormElement ? owner : null
    }

    function onReset(event: Event) {
        if (event.target === getOwner()) schedule(event)
    }

    function finishReset() {
        if (!anchor) return
        resetting.value = true
        if (controlledValue() === undefined) localValue.value = initialValue
        afterReset?.()
        void nextTick(() => { resetting.value = false })
    }

    function bindFormReset(vnode: VNode) {
        anchor = vnode.el instanceof HTMLElement ? vnode.el : undefined
        const root = anchor?.getRootNode()
        if (root === listenerRoot) return
        listenerRoot?.removeEventListener('reset', onReset, true)
        root?.addEventListener('reset', onReset, true)
        listenerRoot = root
    }

    onBeforeUnmount(() => {
        listenerRoot?.removeEventListener('reset', onReset, true)
        anchor = undefined
    })

    function updateValue(next: T) {
        if (controlledValue() === undefined) localValue.value = next
    }

    return { value, resetValue, updateValue, bindFormReset, flushFormReset, resetting: computed(() => resetting.value) }
}

type FieldValue = {
    current: boolean | string
    initial: boolean | string
    bubble?: boolean
    submittedValue?: string
    preserveCurrent?: boolean
    resetField?: { name?: string; format: (initial: unknown) => string }
}

const resetBindings = new WeakMap<HTMLInputElement, NonNullable<FieldValue['resetField']>>()

function prepareSelectReset(select: HTMLSelectElement, value: unknown, event: Event) {
    if (select.multiple) return
    const initial = String(value ?? '')
    const selected = select.selectedOptions[0]
    let option = Array.from(select.options).find(candidate => candidate.value === initial)
    if (!option) {
        if (initial !== '') return
        // 单选框没有默认选项时，浏览器会选择首项。空选项表达未选择状态。
        const placeholder = select.ownerDocument.createElement('option')
        placeholder.value = ''
        select.add(placeholder, 0)
        option = placeholder
        afterResetDispatch(event, () => { void nextTick(() => placeholder.remove()) })
    }
    for (const candidate of select.options) candidate.defaultSelected = candidate === option
    const selectedIndex = selected?.index ?? -1
    if (select.selectedIndex !== selectedIndex) select.selectedIndex = selectedIndex
}

export function prepareNativeFormReset(
    form: HTMLFormElement,
    resolveInitial: (name: string) => { value: unknown } | undefined,
    event: Event,
) {
    for (const control of form.elements) {
        if (control instanceof HTMLSelectElement) {
            const initial = resolveInitial(control.name)
            if (initial) prepareSelectReset(control, initial.value, event)
            continue
        }
        if (!(control instanceof HTMLTextAreaElement)
            && !(control instanceof HTMLInputElement
                && !control.matches('[type="checkbox"], [type="radio"], [type="hidden"], [type="file"], [type="button"], [type="reset"], [type="submit"]'))) continue
        const field = control instanceof HTMLInputElement ? resetBindings.get(control) : undefined
        const initial = resolveInitial(field?.name ?? control.name)
        if (!initial) continue
        // 更新浏览器使用的初值，保留当前值供 reset 监听器读取或取消。
        const current = control.value
        control.defaultValue = field ? field.format(initial.value) : String(initial.value ?? '')
        if (control.value !== current) control.value = current
    }
}

// 浏览器通过默认属性同步重置表单，当前属性则继续反映 Vue 模型。
function applyFieldValue(input: HTMLInputElement, field: FieldValue) {
    if (field.resetField) resetBindings.set(input, field.resetField)
    else resetBindings.delete(input)
    if (typeof field.initial === 'boolean') {
        input.defaultChecked = field.initial
        input.checked = Boolean(field.current)
    } else {
        const current = field.preserveCurrent ? input.value : String(field.current)
        input.defaultValue = field.initial
        if (input.value !== current) input.value = current
    }
}

export const vNativeFormValue: ObjectDirective<HTMLInputElement, FieldValue> = {
    mounted(input, { value }) {
        applyFieldValue(input, value)
    },
    updated(input, { oldValue, value }) {
        applyFieldValue(input, value)
        if (!value.bubble || !input.form || !oldValue) return

        const previous = 'submittedValue' in oldValue ? oldValue.submittedValue : oldValue.current
        const current = 'submittedValue' in value ? value.submittedValue : value.current
        if (previous === undefined || current === undefined || previous === current) return

        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
    },
}

export function getFormValueEntries(name: string, value: unknown, required = false): [name: string, value: string][] {
    if (Array.isArray(value)) {
        if (value.length === 0 && required) return [[name, '']]
        return value.flatMap((item, index) => getFormValueEntries(`${name}[${index}]`, item))
    }
    if (value && typeof value === 'object') {
        return Object.entries(value).map(([key, item]) => [`${name}[${key}]`, String(item ?? '')])
    }
    return [[name, String(value ?? '')]]
}
