import { type DeepReadonly, type Ref, computed, getCurrentScope, onScopeDispose, readonly, shallowRef, watch } from 'vue'
import { normalizeColor } from '../lib/color'
import { getLocalStorage, isClient } from '../lib/env'

export interface UseColorHistoryOptions {
    storageKey?: string
    maxItems?: number
    enabled?: boolean
}

export interface UseColorHistoryReturn {
    history: DeepReadonly<Ref<string[]>>
    addToHistory: (color: string) => void
    clearHistory: () => void
}

const DEFAULT_MAX_ITEMS = 8

interface HistoryState {
    colors: Ref<string[]>
    limits: Set<() => number>
    storedValue?: string | null
    pendingWrite?: 'merge' | 'replace'
}

function createHistoryState(): HistoryState {
    return {
        colors: shallowRef([]),
        limits: new Set<() => number>(),
    }
}

const browserHistories = new Map<string, HistoryState>()

function releaseHistory(storageKey: string | undefined, current: HistoryState) {
    if (isClient && storageKey && current.limits.size === 0 && !current.pendingWrite && browserHistories.get(storageKey) === current) {
        browserHistories.delete(storageKey)
    }
}

function copyHistory(target: HistoryState, source: HistoryState, limit: number) {
    target.storedValue = source.storedValue
    target.pendingWrite = source.pendingWrite
    target.colors.value = source.colors.value.slice(0, limit)
}

function readStorage(storage: Storage | undefined, storageKey: string | undefined): string | null | undefined {
    if (!storageKey) return undefined
    try {
        return storage?.getItem(storageKey)
    } catch {
        return undefined
    }
}

function parseHistory(raw: string | null): string[] {
    if (!raw) return []
    try {
        const parsed: unknown = JSON.parse(raw)
        if (!Array.isArray(parsed)) return []
        const colors = parsed
            .filter((item): item is string => typeof item === 'string')
            .map(normalizeColor)
            .filter((item): item is string => item !== null)
        return [...new Set(colors)]
    } catch {
        return []
    }
}

function currentHistory(current: HistoryState, storedValue: string | null | undefined) {
    if (storedValue === undefined) return current.colors.value
    const previousValue = current.storedValue
    current.storedValue = storedValue
    if (current.pendingWrite) {
        if (storedValue === previousValue) return current.colors.value
        // 首次读取存储时，清空覆盖旧记录，新增则与存储中的颜色合并。
        if (previousValue === undefined) {
            if (current.pendingWrite === 'replace') return current.colors.value
            return [...new Set([...current.colors.value, ...parseHistory(storedValue)])]
        }
        current.pendingWrite = undefined
    }
    return parseHistory(storedValue)
}

export function useColorHistory(options: UseColorHistoryOptions = {}): UseColorHistoryReturn {
    const getStorageKey = () => options.storageKey
    const getMaxItems = () => Math.max(0, Math.floor(options.maxItems ?? DEFAULT_MAX_ITEMS)) || 0
    const isEnabled = () => options.enabled ?? true
    const localHistory = createHistoryState()
    const state = shallowRef(localHistory)
    const history = computed(() => state.value.colors.value.slice(0, getMaxItems()))
    let loadedKey = getStorageKey()
    const scope = getCurrentScope()

    function detachHistory() {
        const shared = state.value
        if (shared === localHistory) return
        shared.limits.delete(getMaxItems)
        releaseHistory(loadedKey, shared)
        copyHistory(localHistory, shared, getMaxItems())
        state.value = localHistory
    }

    function configureHistory(storageKey: string | undefined, enabled: boolean) {
        if (storageKey !== loadedKey) {
            detachHistory()
            loadedKey = storageKey
            localHistory.storedValue = undefined
            localHistory.pendingWrite = undefined
            localHistory.colors.value = []
        }
        if (!enabled) detachHistory()
        if (!enabled || !isClient || !scope?.active || !storageKey || state.value !== localHistory) return

        const shared = historyForKey(storageKey)
        browserHistories.set(storageKey, shared)
        shared.limits.add(getMaxItems)
        state.value = shared
    }

    function historyForKey(storageKey: string | undefined) {
        if (!isClient || !storageKey) return localHistory
        const shared = browserHistories.get(storageKey)
        if (shared) return shared

        const transient = createHistoryState()
        // 待写记录由键对应的共享状态管理，失效的命令快照不能重新进入合并路径。
        if (!localHistory.pendingWrite) copyHistory(transient, localHistory, getMaxItems())
        return transient
    }

    function retentionLimit(current: HistoryState) {
        if (current.limits.size === 0) return getMaxItems()
        let limit = 0
        for (const getLimit of current.limits) limit = Math.max(limit, getLimit())
        return limit
    }

    function publishHistory(current: HistoryState, colors: string[], storageKey: string | undefined) {
        if (isClient && storageKey && current.pendingWrite) browserHistories.set(storageKey, current)
        else releaseHistory(storageKey, current)
        current.colors.value = colors
        if (current !== state.value) copyHistory(localHistory, current, getMaxItems())
    }

    function saveHistory(current: HistoryState, colors: string[], storageKey: string | undefined, storage: Storage | undefined, clear = false) {
        const next = colors.slice(0, retentionLimit(current))
        if (storageKey) {
            const pendingWrite = clear ? 'replace' : current.pendingWrite ?? 'merge'
            current.pendingWrite = pendingWrite
            try {
                if (storage) {
                    const raw = JSON.stringify(next)
                    storage.setItem(storageKey, raw)
                    current.storedValue = raw
                    current.pendingWrite = undefined
                }
            } catch {
                // 存储不可用时，后续操作继续使用内存记录。
            }
        }
        publishHistory(current, next, storageKey)
    }

    function mutateHistory(color?: string) {
        if (!isEnabled()) return
        const storageKey = getStorageKey()
        configureHistory(storageKey, true)
        const current = historyForKey(storageKey)
        const storage = storageKey ? getLocalStorage() : undefined
        const colors = currentHistory(current, readStorage(storage, storageKey))
        const next = color ? [color, ...colors.filter(item => item !== color)] : []
        saveHistory(current, next, storageKey, storage, color === undefined)
    }

    function addToHistory(color: string) {
        const normalized = normalizeColor(color)
        if (normalized) mutateHistory(normalized)
    }

    function clearHistory() {
        mutateHistory()
    }

    watch([getStorageKey, getMaxItems, isEnabled], ([storageKey, maxItems, enabled], [previousKey, previousMax = maxItems, wasEnabled]) => {
        configureHistory(storageKey, enabled)
        if (!enabled) return
        const current = historyForKey(storageKey)
        const storage = storageKey ? getLocalStorage() : undefined
        const colors = currentHistory(current, readStorage(storage, storageKey))
        if ((current === state.value || current.limits.size === 0) && storageKey === previousKey && wasEnabled
            && maxItems < previousMax && colors.length > retentionLimit(current)) {
            saveHistory(current, colors, storageKey, storage)
            return
        }
        publishHistory(current, current === localHistory ? colors.slice(0, maxItems) : colors, storageKey)
    }, { immediate: true })

    if (scope) onScopeDispose(detachHistory)

    return {
        history: readonly(history),
        addToHistory,
        clearHistory,
    }
}
