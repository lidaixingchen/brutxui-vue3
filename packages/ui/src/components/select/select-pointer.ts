import { isStationaryPointer } from '@/lib/pointer-position'

export function handleScrollButtonMove(event: PointerEvent) {
    if (isStationaryPointer(event)) event.stopPropagation()
}

export function handleOptionMove(event: PointerEvent) {
    if (isStationaryPointer(event) && (event.target as Element).closest('[role="option"]')) event.preventDefault()
}

export function handleOptionLeave(event: PointerEvent) {
    const doc = (event.currentTarget as HTMLElement).ownerDocument
    if (event.target !== doc.activeElement || !doc.activeElement?.matches('[role="option"]')) return
    if (isStationaryPointer(event)) event.stopPropagation()
}
