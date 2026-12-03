import { nextTick } from 'vue'
import { getMutationObserverCtor } from '@/lib/env'

const ariaHidden = 'aria-hidden'
// Reka 的 aria-hidden 原语为直接接管的节点标记隔离所有权。
const rekaMarker = 'data-aria-hidden'
const pendingRestores = new WeakMap<Document, Map<Element, string>>()

function restoreReleasedAria(document: Document) {
    const pending = pendingRestores.get(document)
    if (!pending) return
    pendingRestores.delete(document)

    for (const [node, value] of pending) {
        // 上游只删除它接管的属性。若还有隔离所有者或后续写入，保留现场值。
        if (!node.hasAttribute(rekaMarker) && !node.hasAttribute(ariaHidden)) {
            node.setAttribute(ariaHidden, value)
        }
    }
}

/** 保留本次 Reka 模态隔离所覆盖节点上的应用属性。 */
export function captureDialogAria(document: Document) {
    // 叠层交接时，先归还上一层覆盖的值，再读取下一层进入前的状态。
    restoreReleasedAria(document)
    const original = new Map(
        [...document.body.querySelectorAll(`[${ariaHidden}], [${rekaMarker}]`)]
            .map(node => [node, { value: node.getAttribute(ariaHidden), alreadyMarked: node.hasAttribute(rekaMarker) }]),
    )
    const written = new Set<Element>()
    let touched: Element[] | undefined
    let observer: MutationObserver | undefined
    let released = false

    function rememberWrites(records: MutationRecord[]) {
        for (const record of records) written.add(record.target as Element)
    }

    function acquire() {
        if (released || touched) return
        touched = [...document.body.querySelectorAll(`[${rekaMarker}]`)]
            .filter(node => !original.get(node)?.alreadyMarked)
        const Observer = getMutationObserverCtor()
        if (!Observer || !touched.length) return

        observer = new Observer(rememberWrites)
        // 只观察原语实际接管的节点及属性。应用重复写入相同值也会产生记录。
        for (const node of touched) observer.observe(node, { attributeFilter: [ariaHidden] })
    }

    function release() {
        if (released) return
        acquire()
        released = true
        if (observer) {
            rememberWrites(observer.takeRecords())
            observer.disconnect()
        }

        const pending = new Map<Element, string>()
        for (const node of touched ?? []) {
            const current = node.getAttribute(ariaHidden)
            const value = written.has(node) || current !== 'true' ? current : original.get(node)?.value
            if (value != null) pending.set(node, value)
        }
        if (pending.size) {
            pendingRestores.set(document, pending)
            void nextTick(() => restoreReleasedAria(document))
        }
    }

    return { acquire, release }
}
