import { computed, nextTick, onUnmounted, shallowReactive, shallowRef, watch, type Ref } from 'vue'
import { getHighestModalLayer } from '@/lib/modal-layer-stack'

const documentScopes = new WeakMap<Document, { active: symbol[]; pointerEvents: string }>()

function getScopes(owner: Document) {
    let scopes = documentScopes.get(owner)
    if (!scopes) {
        scopes = { active: shallowReactive<symbol[]>([]), pointerEvents: '' }
        documentScopes.set(owner, scopes)
    }
    return scopes
}

/** 同一文档只由最上方的 Dialog 原语持有模态隔离。 */
export function useDialogModalOwner(owner: Ref<Document | undefined>, eligible: () => boolean, modal: () => boolean) {
    const scope = Symbol()
    const scopes = computed(() => owner.value ? getScopes(owner.value) : undefined)
    const ownsModal = shallowRef(false)
    const top = computed(() => eligible() && !!scopes.value && (!modal() || scopes.value.active.at(-1) === scope))
    let lastDocument: Document | undefined

    watch([owner, eligible, modal], ([document, active, isModal], _, onCleanup) => {
        if (!document || !active || !isModal) return

        lastDocument = document
        const state = getScopes(document)
        if (!state.active.length) state.pointerEvents = document.body.style.pointerEvents
        state.active.push(scope)
        onCleanup(() => {
            const index = state.active.indexOf(scope)
            if (index >= 0) state.active.splice(index, 1)
        })
    }, { immediate: true })

    watch(top, (owns, _, onCleanup) => {
        ownsModal.value = false
        if (!owns) return

        // 先卸载上一层的原语，归还它管理的外部节点，再接管焦点和隔离。
        let cancelled = false
        onCleanup(() => { cancelled = true })
        void nextTick(() => {
            if (!cancelled) ownsModal.value = true
        })
    }, { immediate: true })

    function restorePointerEvents() {
        if (!lastDocument) return
        const state = getScopes(lastDocument)
        if (!state.active.length && !getHighestModalLayer(lastDocument)
            && lastDocument.body.style.pointerEvents === 'none') {
            lastDocument.body.style.pointerEvents = state.pointerEvents
        }
    }

    watch(ownsModal, (active) => {
        if (!active) restorePointerEvents()
    }, { flush: 'post' })
    onUnmounted(restorePointerEvents)
    return ownsModal
}
