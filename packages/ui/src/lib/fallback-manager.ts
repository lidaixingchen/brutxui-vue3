import {
    getCurrentInstance,
    onUnmounted,
    effectScope,
    type EffectScope,
    type AppContext,
} from 'vue'
import { getWindow } from './env'

export const SSR_MISSING_CONTEXT_CODE = 'ERR_SSR_MISSING_CONTEXT' as const

export interface FallbackManagerOptions<T> {
    name: string
    isClient: boolean
    createInstance: (context?: AppContext) => T
    initInstance?: (instance: T) => void
    destroyInstance: (instance: T) => void
}

export interface FallbackManager<T> {
    acquire: () => T
    destroy: () => void
}

interface Entry<T> {
    instance: T
    scope?: EffectScope
    clientRef?: WeakRef<Entry<T>>
    refCount: number
    disposed: boolean
}

export function createFallbackManager<T>(options: FallbackManagerOptions<T>): FallbackManager<T> {
    let appEntries = new WeakMap<AppContext, Entry<T>>()
    // 实例的响应式订阅可能持有组件，通过弱引用遍历客户端资源。
    const activeClientEntries = new Set<WeakRef<Entry<T>>>()
    const collectedEntries = options.isClient
        ? new FinalizationRegistry<WeakRef<Entry<T>>>(entryRef => activeClientEntries.delete(entryRef))
        : undefined
    let browserFallbackEntry: Entry<T> | null = null
    let pageHideHandler: ((event: PageTransitionEvent) => void) | null = null

    function registerPageHide(): void {
        if (!options.isClient || pageHideHandler) return
        pageHideHandler = (event) => {
            if (!event.persisted) destroy()
        }
        getWindow()?.addEventListener('pagehide', pageHideHandler)
    }

    function unregisterPageHide(): void {
        if (pageHideHandler) {
            getWindow()?.removeEventListener('pagehide', pageHideHandler)
            pageHideHandler = null
        }
    }

    function createScopedEntry(appContext?: AppContext): Entry<T> {
        if (options.isClient) {
            const scope = effectScope(true)
            const instance = scope.run(() => options.createInstance(appContext))!
            options.initInstance?.(instance)
            const entry: Entry<T> = {
                instance,
                scope,
                refCount: 0,
                disposed: false,
            }
            const entryRef = new WeakRef(entry)
            entry.clientRef = entryRef
            activeClientEntries.add(entryRef)
            collectedEntries?.register(entry, entryRef, entry)
            return entry
        }
        return {
            instance: options.createInstance(appContext),
            refCount: 0,
            disposed: false,
        }
    }

    function disposeEntry(entry: Entry<T>): void {
        if (entry.disposed) return
        entry.disposed = true
        if (entry.clientRef) {
            activeClientEntries.delete(entry.clientRef)
            collectedEntries?.unregister(entry)
        }
        try {
            options.destroyInstance(entry.instance)
        } finally {
            entry.scope?.stop()
        }
    }

    function acquire(): T {
        const currentInstance = getCurrentInstance()
        const appContext = currentInstance?.appContext

        if (appContext) {
            let entry = appEntries.get(appContext)
            if (!entry || entry.disposed) {
                entry = createScopedEntry(appContext)
                appEntries.set(appContext, entry)
            }

            if (options.isClient) {
                const capturedEntry = entry
                capturedEntry.refCount++
                onUnmounted(() => {
                    if (capturedEntry.disposed) return
                    capturedEntry.refCount--
                    if (capturedEntry.refCount === 0) {
                        if (appEntries.get(appContext) === capturedEntry) appEntries.delete(appContext)
                        disposeEntry(capturedEntry)
                    }
                })
            }

            return entry.instance
        }

        if (!options.isClient) {
            throw new Error(
                `[BrutxUI] [${SSR_MISSING_CONTEXT_CODE}] ${options.name}() was called on the server without an active Vue setup() or application context. ` +
                `To resolve this: ` +
                `1) Call ${options.name}() synchronously inside a component setup(), or ` +
                `2) Install BrutxUIPlugin on your app and retrieve the instance using app.runWithContext(() => ${options.name}()), or ` +
                `3) Create an explicit instance using create${options.name.replace(/^use/, '')}() and pass it directly.`
            )
        }

        if (!browserFallbackEntry || browserFallbackEntry.disposed) {
            browserFallbackEntry = createScopedEntry()
            registerPageHide()
        }

        return browserFallbackEntry.instance
    }

    function destroy(): void {
        unregisterPageHide()
        const entries = [...activeClientEntries].map(entryRef => entryRef.deref())
        activeClientEntries.clear()
        appEntries = new WeakMap<AppContext, Entry<T>>()
        browserFallbackEntry = null
        const errors: unknown[] = []
        for (const entry of entries) {
            if (!entry) continue
            try {
                disposeEntry(entry)
            } catch (error) {
                errors.push(error)
            }
        }
        if (errors.length) throw new AggregateError(errors, `[BrutxUI] Failed to destroy ${options.name} fallbacks.`)
    }

    return { acquire, destroy }
}
