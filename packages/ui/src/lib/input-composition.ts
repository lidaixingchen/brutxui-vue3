import { watch } from 'vue'

export function createInputCompositionHandlers(
    modelValue: () => string | undefined,
    publish: (value: string, fromComposition: boolean) => void,
) {
    let isComposing = false
    let committedValue: string | undefined

    watch(modelValue, value => {
        if (value !== committedValue) committedValue = undefined
    })

    function onCompositionCancel() {
        isComposing = false
        committedValue = undefined
    }

    function onCompositionStart() {
        isComposing = true
        committedValue = undefined
    }

    function onCompositionEnd(event: CompositionEvent) {
        const input = event.currentTarget as HTMLInputElement
        isComposing = false
        committedValue = input.value
        publish(committedValue, true)
    }

    function onInput(event: Event) {
        if (isComposing || (event as InputEvent).isComposing) return

        const input = event.currentTarget as HTMLInputElement
        // 只有紧随组合结束且携带相同值的 input 事件属于重复提交。
        const isDuplicate = input.value === committedValue
        committedValue = undefined
        if (!isDuplicate) publish(input.value, false)
    }

    return { onCompositionStart, onCompositionEnd, onCompositionCancel, onInput }
}
