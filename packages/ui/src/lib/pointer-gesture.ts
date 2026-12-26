const MAIN_BUTTON = 0
const MAIN_BUTTON_MASK = 1

/** 每个实例同时只跟踪一次操作，移动、松开和取消都归属于发起操作的指针。 */
export function createPointerGesture() {
    let finish: (() => void) | undefined

    function stop() {
        finish?.()
    }

    function start(
        doc: Document,
        event: MouseEvent,
        move: (event: PointerEvent) => void,
        end: () => void,
    ) {
        if (finish || event.button !== MAIN_BUTTON) return false
        const pointer = 'pointerId' in event ? event as PointerEvent : undefined
        if (pointer?.pointerType && !pointer.isPrimary) return false
        const view = doc.defaultView
        const pressed = event.buttons & MAIN_BUTTON_MASK
        const owns = (next: PointerEvent) => pointer
            ? pointer.pointerId === next.pointerId
            : !next.pointerType || next.pointerType === 'mouse'

        function handleMove(next: PointerEvent) {
            if (!owns(next)) return
            // 在窗口外松开后重新移入时，文档可能没有收到 pointerup。
            if (pressed && !(next.buttons & MAIN_BUTTON_MASK)) stop()
            else move(next)
        }

        function handleEnd(next: PointerEvent) {
            if (owns(next)) stop()
        }

        finish = () => {
            finish = undefined
            doc.removeEventListener('pointermove', handleMove, true)
            doc.removeEventListener('pointerup', handleEnd, true)
            doc.removeEventListener('pointercancel', handleEnd, true)
            view?.removeEventListener('blur', stop)
            end()
        }
        doc.addEventListener('pointermove', handleMove, true)
        doc.addEventListener('pointerup', handleEnd, true)
        doc.addEventListener('pointercancel', handleEnd, true)
        view?.addEventListener('blur', stop)
        event.preventDefault()
        return true
    }

    return { start, stop }
}
