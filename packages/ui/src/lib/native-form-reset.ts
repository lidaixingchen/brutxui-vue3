import { computed, nextTick, onBeforeUnmount, shallowRef, triggerRef, watch, type ObjectDirective, type VNode } from 'vue'
import { focusNativeFormControl, positionNativeFormProxy } from './native-form-focus'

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

export function useNativeFormReset<T>(
    controlledValue: () => T | undefined,
    initialValue: T,
    afterReset?: () => void,
    findNativeSelect?: () => HTMLSelectElement | undefined,
) {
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

    function getOwner(control: HTMLElement | undefined) {
        if (!control) return null
        if (control instanceof HTMLButtonElement || control instanceof HTMLInputElement || control instanceof HTMLSelectElement) {
            return control.form
        }
        const formId = control.getAttribute('form')
        if (formId === null) return control.closest('form')
        const owner = (listenerRoot as Document | ShadowRoot | undefined)?.getElementById?.(formId)
        return owner instanceof HTMLFormElement ? owner : null
    }

    function onReset(event: Event) {
        const control = findNativeSelect?.() ?? anchor
        if (event.target !== getOwner(control)) return
        if (!event.defaultPrevented && control instanceof HTMLSelectElement) {
            rekaSelects.add(control)
            prepareSelectReset(control, resetValue.value, event)
        }
        schedule(event)
    }

    function finishReset() {
        if (!listenerRoot) return
        resetting.value = true
        if (controlledValue() === undefined) localValue.value = initialValue
        afterReset?.()
        void nextTick(() => { resetting.value = false })
    }

    function onSelectChange(event: Event) {
        // 重置期间，Reka 同步代理值时会派发合成 change。
        if (resetting.value && !event.isTrusted && event.target === findNativeSelect?.()) {
            event.stopImmediatePropagation()
        }
    }

    function bindFormReset(vnode: VNode) {
        anchor = vnode.el instanceof HTMLElement ? vnode.el : undefined
        bindResetRoot(anchor)
    }

    function bindResetRoot(node: Node | null | undefined) {
        const root = node?.getRootNode()
        if (root === listenerRoot) return
        listenerRoot?.removeEventListener('reset', onReset, true)
        root?.addEventListener('reset', onReset, true)
        if (findNativeSelect) {
            listenerRoot?.removeEventListener('change', onSelectChange, true)
            root?.addEventListener('change', onSelectChange, true)
        }
        listenerRoot = root
    }

    onBeforeUnmount(() => {
        bindResetRoot(undefined)
        anchor = undefined
    })

    function focusControl(event: FocusEvent) {
        if (event.currentTarget instanceof HTMLInputElement) focusNativeFormControl(event.currentTarget, anchor)
    }

    function updateValue(next: T) {
        if (controlledValue() === undefined) localValue.value = next
    }

    return { value, resetValue, updateValue, bindFormReset, bindResetRoot, flushFormReset, focusControl, resetting: computed(() => resetting.value) }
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
const rekaSelects = new WeakSet<HTMLSelectElement>()
const temporaryOptions = new WeakSet<HTMLOptionElement>()

function prepareSelectReset(select: HTMLSelectElement, value: unknown, event: Event) {
    if (select.multiple) return
    const initial = String(value ?? '')
    const rekaSelect = rekaSelects.has(select)
    const selected = select.selectedOptions[0]
    let option = Array.from(select.options).find(candidate => candidate.value === initial
        && !temporaryOptions.has(candidate)
        && (!rekaSelect || initial !== '' || value == null))
    if (!option) {
        if (!rekaSelect && initial !== '') return
        // 单选框没有默认选项时，浏览器会选择首项。空选项表达未选择状态。
        const placeholder = select.ownerDocument.createElement('option')
        placeholder.value = ''
        // 未定义值可提交空字符串，显式空串和已移除的选项均不进入 FormData。
        placeholder.disabled = rekaSelect && value != null
        if (rekaSelect) temporaryOptions.add(placeholder)
        // 插入新占位项会移动当前占位项，重置监听器仍应读到原有的无效状态。
        const validationMessage = placeholder.disabled && selected?.value === ''
            && select.validity.valueMissing && !select.validity.customError ? select.validationMessage : ''
        if (validationMessage) select.setCustomValidity(validationMessage)
        select.add(placeholder, 0)
        option = placeholder
        afterResetDispatch(event, () => {
            void nextTick(() => {
                const selected = select.selectedOptions[0]
                placeholder.remove()
                if (!rekaSelect) return
                if (validationMessage && select.validationMessage === validationMessage) select.setCustomValidity('')
                if (selected === placeholder && !placeholder.disabled) select.value = ''
                else if (!selected || selected === placeholder) select.selectedIndex = -1
            })
        })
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
    if (input.hasAttribute('data-hidden')) positionNativeFormProxy(input)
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
