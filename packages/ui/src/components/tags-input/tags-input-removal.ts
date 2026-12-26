import { injectTagsInputRootContext, Slot, type AcceptableInputValue } from 'reka-ui'
import { defineComponent, h, inject, nextTick, toRaw, type Ref } from 'vue'

interface RekaTagCollection {
    collectionRef: Ref<HTMLElement | undefined>
    itemMap: Ref<Map<HTMLElement, { value: AcceptableInputValue }>>
}

const collectionKey = 'CollectionProvider'
const itemSelector = '[data-reka-collection-item]'

export function useTagRemoval(asChild: () => boolean | undefined, onRemove: (value: AcceptableInputValue) => void) {
    let clickedItem: HTMLElement | null = null
    function trackClick(event: MouseEvent) {
        clickedItem = event.target instanceof Element ? event.target.closest<HTMLElement>(itemSelector) : null
    }

    const TagCollection = defineComponent((_, { slots }) => {
        const root = injectTagsInputRootContext(null)
        const collection = inject<RekaTagCollection | null>(collectionKey, null)
        if (root && collection) {
            const { itemMap, collectionRef } = collection
            const { modelValue, selectedElement, onInputKeydown } = root
            const items = () => Array.from(collectionRef.value?.querySelectorAll<HTMLElement>(itemSelector) ?? [])
                .filter(item => itemMap.value.has(item))
            const isEnabled = (item: HTMLElement) => !item.hasAttribute('data-disabled')

            // 导航只经过可用标签，模型还包含禁用项。同值标签以展示中的出现次序区分。
            function modelIndex(target: HTMLElement, ordered: HTMLElement[]) {
                const value = toRaw(itemMap.value.get(target)?.value)
                const occurrence = ordered.filter(item => toRaw(itemMap.value.get(item)?.value) === value).indexOf(target)
                let current = 0
                for (const [index, candidate] of modelValue.value.entries()) {
                    if (toRaw(candidate) !== value) continue
                    if (current === occurrence) return index
                    current++
                }
                return -1
            }

            function remove(index: number) {
                if (index < 0) return
                const value = modelValue.value[index]!
                modelValue.value = modelValue.value.filter((_, i) => i !== index)
                onRemove(value)
            }

            root.onRemoveValue = (index) => {
                const target = clickedItem
                clickedItem = null
                const position = target && itemMap.value.has(target) ? modelIndex(target, items()) : -1
                const removed = position < 0 ? index : position
                if (removed < 0) return
                remove(removed)
                void nextTick(() => {
                    const field = collectionRef.value
                    if (!field || !target) return
                    const doc = field.ownerDocument
                    if (doc.activeElement === doc.body || target.contains(doc.activeElement)) {
                        field.querySelector<HTMLInputElement>('input[data-tags-input-control]:enabled')?.focus({ preventScroll: true })
                    }
                })
            }

            root.onInputKeydown = (event) => {
                const selected = selectedElement.value
                const input = event.target as HTMLInputElement
                if (!selected || (event.key !== 'Backspace' && event.key !== 'Delete')
                    || input.selectionStart !== 0 || input.selectionEnd !== 0) {
                    onInputKeydown(event)
                    return
                }
                if (event.isComposing || event.defaultPrevented) return
                event.preventDefault()
                const ordered = items()
                const enabled = ordered.filter(isEnabled)
                const index = enabled.indexOf(selected)
                selectedElement.value = undefined
                if (index < 0) return
                remove(modelIndex(selected, ordered))
                // 按序号作为 key 时，删除后的相邻标签可能复用原有元素。
                void nextTick(() => {
                    if (input.ownerDocument.activeElement !== input || selectedElement.value) return
                    const remaining = items().filter(isEnabled)
                    selectedElement.value = remaining[index] ?? remaining.at(-1)
                })
            }
        }
        return () => asChild() ? h(Slot, null, slots) : slots.default?.()
    })
    return { TagCollection, trackClick }
}
