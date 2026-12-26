import { onTestFinished } from 'vitest'

export function recordResizeObserverErrors(): readonly string[] {
    const messages: string[] = []
    function collect(event: ErrorEvent) {
        if (event.message.includes('ResizeObserver loop')) messages.push(event.message)
    }
    window.addEventListener('error', collect)
    onTestFinished(() => window.removeEventListener('error', collect))
    return messages
}
