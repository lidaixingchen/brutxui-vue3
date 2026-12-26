const trackers = new WeakMap<Document, ReturnType<typeof trackPointer>>()
const stationaryMoves = new WeakSet<PointerEvent>()

function trackPointer(doc: Document) {
    let x: number | undefined
    let y: number | undefined

    // 布局变化可能补发指针事件。挂载前已静止的鼠标没有历史坐标，需区分实际移动采样。
    function stationary(event: PointerEvent) {
        if (event.pointerType !== 'mouse' || event.buttons) return false
        if (x !== undefined) return event.clientX === x && event.clientY === y
        return !event.movementX && !event.movementY && !event.getCoalescedEvents?.().length
            && doc.activeElement?.matches('[role="option"]:focus-visible')
    }

    function record(event: PointerEvent) {
        if (event.pointerType !== 'mouse') return
        if (stationary(event)) stationaryMoves.add(event)
        x = event.clientX
        y = event.clientY
    }
    function reset(event: PointerEvent) {
        if (event.pointerType === 'mouse') x = y = undefined
    }
    doc.addEventListener('pointermove', record, { capture: true, passive: true })
    doc.addEventListener('pointerleave', reset)
    return {
        count: 0,
        stationary,
        stop() {
            doc.removeEventListener('pointermove', record, true)
            doc.removeEventListener('pointerleave', reset)
        },
    }
}

export function observeSelectPointer(doc: Document) {
    let tracker = trackers.get(doc)
    if (!tracker) {
        tracker = trackPointer(doc)
        trackers.set(doc, tracker)
    }
    tracker.count += 1
    return () => {
        tracker.count -= 1
        if (tracker.count > 0) return
        tracker.stop()
        trackers.delete(doc)
    }
}

export function handleScrollButtonMove(event: PointerEvent) {
    if (stationaryMoves.has(event)) event.stopPropagation()
}

export function handleOptionMove(event: PointerEvent) {
    if (stationaryMoves.has(event) && (event.target as Element).closest('[role="option"]')) event.preventDefault()
}

export function handleOptionLeave(event: PointerEvent) {
    const doc = (event.currentTarget as HTMLElement).ownerDocument
    if (event.target !== doc.activeElement || !doc.activeElement?.matches('[role="option"]')) return
    if (trackers.get(doc)?.stationary(event)) event.stopPropagation()
}
