import { computed, nextTick, onBeforeUnmount, onUnmounted, shallowReactive, shallowRef, watch, type Ref } from 'vue'
import type { NativeElementAttributes } from '@/lib/native-element-attributes'
import { getMutationObserverCtor } from '@/lib/env'
import { getHighestModalLayer } from '@/lib/modal-layer-stack'

const pointerEvents = 'pointer-events'

interface PointerDeclaration {
    value: string
    priority: string
}

const documentScopes = new WeakMap<Document, {
    active: symbol[]
    pointer?: PointerDeclaration
    acquired?: PointerDeclaration
}>()

function getScopes(owner: Document) {
    let scopes = documentScopes.get(owner)
    if (!scopes) {
        scopes = { active: shallowReactive<symbol[]>([]) }
        documentScopes.set(owner, scopes)
    }
    return scopes
}

function readPointer(document: Document): PointerDeclaration {
    return {
        value: document.body.style.getPropertyValue(pointerEvents),
        priority: document.body.style.getPropertyPriority(pointerEvents),
    }
}

function samePointer(left: PointerDeclaration, right: PointerDeclaration) {
    return left.value === right.value && left.priority === right.priority
}

function restorePointerEvents(document: Document) {
    const state = getScopes(document)
    const pointer = state.pointer
    if (!pointer || state.active.length) return

    const apply = () => {
        if (getHighestModalLayer(document)) return
        const current = readPointer(document)
        // Reka 可能归还进入时的值，也可能在叠层移交后留下 none 或空声明。
        if ((!current.priority && (current.value === 'none' || !current.value))
            || (state.acquired && samePointer(current, state.acquired))) {
            document.body.style.setProperty(pointerEvents, pointer.value, pointer.priority)
        }
    }

    apply()
    // 遮罩独立播放退场动画。最后一个遮罩释放滚动锁后才能结束记录。
    void nextTick(() => {
        if (state.active.length || state.pointer !== pointer || document.querySelector('[data-dialog-backdrop]')) return
        apply()
        state.pointer = undefined
        state.acquired = undefined
    })
}

export function dialogBackdropAttrs(inert?: boolean) {
    return {
        'data-dialog-backdrop': '',
        onAfterLeave: releaseDialogBackdrop,
        inert,
    } satisfies NativeElementAttributes & { onAfterLeave: (event: Event) => void }
}

function releaseDialogBackdrop(event: Event) {
    const backdrop = event.target as Element | null
    if (backdrop) void nextTick(() => restorePointerEvents(backdrop.ownerDocument))
}

/** 同一文档只由最上方的 Dialog 原语持有模态隔离。 */
export function useDialogModalOwner(
    owner: Ref<Document | undefined>,
    eligible: () => boolean,
    modal: () => boolean,
    open: () => boolean,
) {
    const scope = Symbol()
    const scopes = computed(() => owner.value ? getScopes(owner.value) : undefined)
    const ownsModal = shallowRef(false)
    const top = computed(() => eligible() && !!scopes.value && (!modal() || scopes.value.active.at(-1) === scope))
    let lastDocument: Document | undefined

    watch([owner, eligible, modal], ([document, active, isModal], _, onCleanup) => {
        if (!document || !active || !isModal) return

        lastDocument = document
        const state = getScopes(document)
        state.pointer ??= readPointer(document)
        state.active.push(scope)
        onCleanup(() => {
            const index = state.active.indexOf(scope)
            if (index >= 0) state.active.splice(index, 1)
        })
    }, { immediate: true })

    function rememberPointerChange(beforeClose: boolean) {
        if (!lastDocument || !ownsModal.value || !modal()) return
        const state = getScopes(lastDocument)
        const current = readPointer(lastDocument)
        if (current.value === 'none' && !current.priority) return
        if (!beforeClose && !open() && (!current.value || state.acquired && samePointer(current, state.acquired))) return
        state.pointer = current
    }

    watch(top, (owns, _, onCleanup) => {
        if (open()) rememberPointerChange(false)
        ownsModal.value = false
        if (!owns) return

        // 先卸载上一层的原语，归还它管理的外部节点，再接管焦点和隔离。
        let cancelled = false
        onCleanup(() => { cancelled = true })
        void nextTick(() => {
            if (cancelled) return
            if (lastDocument && modal()) getScopes(lastDocument).acquired = readPointer(lastDocument)
            ownsModal.value = true
        })
    }, { immediate: true })

    watch(open, (active) => {
        if (!active) rememberPointerChange(true)
    }, { flush: 'sync' })

    watch(ownsModal, (active, _, onCleanup) => {
        if (!active) {
            if (lastDocument) restorePointerEvents(lastDocument)
            return
        }

        const document = lastDocument
        const Observer = getMutationObserverCtor()
        if (!document || !Observer || !modal()) return

        // 只跟踪 body 的行内声明。关闭前同步记录应用的最后一次写入。
        const observer = new Observer(() => rememberPointerChange(false))
        observer.observe(document.body, { attributeFilter: ['style'] })
        onCleanup(() => observer.disconnect())
    }, { flush: 'post' })
    onBeforeUnmount(() => {
        if (open()) rememberPointerChange(true)
    })
    onUnmounted(() => {
        if (lastDocument) restorePointerEvents(lastDocument)
    })
    return ownsModal
}
