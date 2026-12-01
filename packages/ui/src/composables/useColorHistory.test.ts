import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { effectScope, nextTick, reactive } from 'vue'
import { useColorHistory } from './useColorHistory'

// Mock localStorage
const localStorageMock = (() => {
    let store: Record<string, string> = {}
    return {
        getItem: vi.fn((key: string) => store[key] ?? null),
        setItem: vi.fn((key: string, value: string) => { store[key] = value }),
        removeItem: vi.fn((key: string) => { delete store[key] }),
        clear: vi.fn(() => { store = {} }),
    }
})()

describe('useColorHistory', () => {
    let scope: ReturnType<typeof effectScope>

    beforeEach(() => {
        scope = effectScope()
        vi.stubGlobal('localStorage', localStorageMock)
        localStorageMock.clear()
    })

    afterEach(() => {
        scope.stop()
        vi.restoreAllMocks()
        vi.unstubAllGlobals()
    })

    it('addToHistory adds a color to history', () => {
        const { history, addToHistory } = useColorHistory()
        addToHistory('#ff0000')
        expect(history.value).toContain('#ff0000')
    })

    it('addToHistory normalizes colors', () => {
        const { history, addToHistory } = useColorHistory()
        addToHistory('#ff0000')
        addToHistory('#FF0000')
        // Both should normalize to the same color
        expect(history.value.length).toBe(1)
    })

    it('addToHistory deduplicates colors', () => {
        const { history, addToHistory } = useColorHistory()
        addToHistory('#ff0000')
        addToHistory('#ff0000')
        addToHistory('#ff0000')
        expect(history.value.length).toBe(1)
    })

    it('addToHistory moves duplicate to front', () => {
        const { history, addToHistory } = useColorHistory()
        addToHistory('#ff0000')
        addToHistory('#00ff00')
        addToHistory('#ff0000')
        expect(history.value[0]).toBe('#ff0000')
        expect(history.value.length).toBe(2)
    })

    it('addToHistory respects maxItems', () => {
        const { history, addToHistory } = useColorHistory({ maxItems: 3 })
        addToHistory('#ff0000')
        addToHistory('#00ff00')
        addToHistory('#0000ff')
        addToHistory('#ffff00')
        expect(history.value.length).toBe(3)
        expect(history.value[0]).toBe('#ffff00')
        expect(history.value).not.toContain('#ff0000')
    })

    it('clearHistory empties the history', () => {
        const { history, addToHistory, clearHistory } = useColorHistory()
        addToHistory('#ff0000')
        addToHistory('#00ff00')
        expect(history.value.length).toBe(2)
        clearHistory()
        expect(history.value.length).toBe(0)
    })

    it('persists to localStorage when storageKey is provided', () => {
        const { addToHistory } = useColorHistory({ storageKey: 'test-colors' })
        addToHistory('#ff0000')
        expect(localStorageMock.setItem).toHaveBeenCalledWith(
            'test-colors',
            expect.any(String)
        )
    })

    it('loads from localStorage when storageKey is provided', () => {
        localStorageMock.setItem('test-colors', JSON.stringify(['#ff0000', '#00ff00']))

        const { history } = useColorHistory({ storageKey: 'test-colors' })
        expect(history.value).toEqual(['#ff0000', '#00ff00'])
    })

    it('uses the new storage key when adding a color in the same tick', async () => {
        const oldKey = 'old-colors'
        const newKey = 'new-colors'
        localStorageMock.setItem(oldKey, JSON.stringify(['#0056ff']))
        localStorageMock.setItem(newKey, JSON.stringify(['#0057ff']))
        const options = reactive({ storageKey: oldKey })
        const { history, addToHistory } = useColorHistory(options)

        options.storageKey = newKey
        addToHistory('#ffffff')
        await nextTick()

        expect(history.value).toEqual(['#ffffff', '#0057ff'])
        expect(JSON.parse(localStorageMock.getItem(oldKey)!)).toEqual(['#0056ff'])
        expect(JSON.parse(localStorageMock.getItem(newKey)!)).toEqual(['#ffffff', '#0057ff'])
    })

    it('uses the persisted history after another instance clears the same key', () => {
        const storageKey = 'shared-colors'
        localStorageMock.setItem(storageKey, JSON.stringify(['#0056ff', '#0057ff']))
        const first = useColorHistory({ storageKey })
        const second = useColorHistory({ storageKey })

        first.clearHistory()
        second.addToHistory('#ffffff')
        first.addToHistory('#ff0000')

        const expected = ['#ff0000', '#ffffff']
        expect(first.history.value).toEqual(expected)
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(expected)
    })

    it('does not reintroduce entries trimmed by another instance', async () => {
        const storageKey = 'limited-colors'
        localStorageMock.setItem(storageKey, JSON.stringify(['#0056ff', '#0057ff']))
        const options = reactive({ storageKey, maxItems: 2 })
        useColorHistory(options)
        const second = useColorHistory({ storageKey })

        options.maxItems = 1
        await nextTick()
        second.addToHistory('#ffffff')

        expect(second.history.value).toEqual(['#ffffff', '#0056ff'])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(['#ffffff', '#0056ff'])
    })

    it('retains recent selections in memory while persistence fails', () => {
        const storageKey = 'unwritable-colors'
        const { history, addToHistory } = useColorHistory({ storageKey })
        localStorageMock.setItem.mockImplementationOnce(() => { throw new Error('Storage unavailable') })
        localStorageMock.setItem.mockImplementationOnce(() => { throw new Error('Storage unavailable') })

        addToHistory('#0056ff')
        addToHistory('#0057ff')
        expect(history.value).toEqual(['#0057ff', '#0056ff'])
        expect(localStorageMock.getItem(storageKey)).toBeNull()

        addToHistory('#ffffff')
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(['#ffffff', '#0057ff', '#0056ff'])
    })

    it('projects the shared history to each active limit and retains the larger list on writes', async () => {
        const storageKey = 'shared-limits'
        const original = ['#0056ff', '#0057ff']
        localStorageMock.setItem(storageKey, JSON.stringify(original))
        const options = reactive({ storageKey, maxItems: 2 })
        const [short, long] = scope.run(() => [
            useColorHistory(options),
            useColorHistory({ storageKey, maxItems: 3 }),
        ])!

        options.maxItems = 1
        await nextTick()
        expect(short.history.value).toEqual(original.slice(0, 1))
        expect(long.history.value).toEqual(original)

        short.addToHistory('#ffffff')
        short.addToHistory('#FFFFFF')
        expect(short.history.value).toEqual(['#ffffff'])
        expect(long.history.value).toEqual(['#ffffff', ...original])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(long.history.value)

        long.clearHistory()
        expect(short.history.value).toEqual([])
        expect(long.history.value).toEqual([])
    })

    it('switches live keys in the same tick and detaches stopped consumers', async () => {
        const originalKey = 'live-original'
        const otherKey = 'live-other'
        const options = reactive({ storageKey: originalKey })
        const [original, moved, other] = scope.run(() => [
            useColorHistory({ storageKey: originalKey }),
            useColorHistory(options),
            useColorHistory({ storageKey: otherKey }),
        ])!
        const secondScope = effectScope()
        const stopped = secondScope.run(() => useColorHistory({ storageKey: otherKey }))!

        try {
            original.addToHistory('#0056ff')
            expect(moved.history.value).toEqual(['#0056ff'])
            expect(other.history.value).toEqual([])

            options.storageKey = otherKey
            moved.addToHistory('#ffffff')
            await nextTick()
            expect(original.history.value).toEqual(['#0056ff'])
            expect(other.history.value).toEqual(['#ffffff'])
            expect(stopped.history.value).toEqual(['#ffffff'])

            secondScope.stop()
            original.clearHistory()
            expect(moved.history.value).toEqual(['#ffffff'])
            other.clearHistory()
            expect(moved.history.value).toEqual([])
            expect(stopped.history.value).toEqual(['#ffffff'])
        } finally {
            secondScope.stop()
        }
    })

    it('shares a failed clear and merges the next confirmation from memory', () => {
        const storageKey = 'shared-failed-clear'
        localStorageMock.setItem(storageKey, JSON.stringify(['#0056ff']))
        const [first, second] = scope.run(() => [
            useColorHistory({ storageKey }),
            useColorHistory({ storageKey }),
        ])!
        localStorageMock.setItem.mockImplementationOnce(() => { throw new Error('Storage write failed') })

        first.clearHistory()
        expect(first.history.value).toEqual([])
        expect(second.history.value).toEqual([])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(['#0056ff'])

        second.addToHistory('#ffffff')
        expect(first.history.value).toEqual(['#ffffff'])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(['#ffffff'])
    })

    it('applies commands outside a Vue scope to active consumers of the same key', () => {
        const storageKey = 'imperative-history'
        const original = ['#0056ff', '#0057ff']
        localStorageMock.setItem(storageKey, JSON.stringify(original))
        const [long, short] = scope.run(() => [
            useColorHistory({ storageKey, maxItems: 3 }),
            useColorHistory({ storageKey, maxItems: 1 }),
        ])!
        const command = useColorHistory({ storageKey })

        expect(command.history.value).toEqual(original)
        command.clearHistory()
        expect(long.history.value).toEqual([])
        expect(short.history.value).toEqual([])
        expect(command.history.value).toEqual([])

        long.addToHistory('#ffffff')
        expect(command.history.value).toEqual([])
        command.addToHistory('#00ff00')
        expect(command.history.value).toEqual(['#00ff00', '#ffffff'])
        expect(long.history.value).toEqual(['#00ff00', '#ffffff'])
        expect(short.history.value).toEqual(['#00ff00'])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(long.history.value)
    })

    it('preserves an imperative clear and subsequent additions when the storage getter throws', () => {
        const storageKey = 'blocked-storage-history'
        const persisted = ['#0056ff']
        localStorageMock.setItem(storageKey, JSON.stringify(persisted))
        const first = scope.run(() => useColorHistory({ storageKey }))!
        let storageBlocked = true
        Object.defineProperty(window, 'localStorage', {
            configurable: true,
            get() {
                if (storageBlocked) throw new Error('Storage access blocked')
                return localStorageMock
            },
        })

        const command = useColorHistory({ storageKey })
        expect(command.history.value).toEqual(persisted)
        command.clearHistory()
        expect(first.history.value).toEqual([])
        first.addToHistory('#ffffff')
        expect(first.history.value).toEqual(['#ffffff'])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(persisted)

        storageBlocked = false
        command.addToHistory('#00ff00')
        expect(first.history.value).toEqual(['#00ff00', '#ffffff'])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(first.history.value)
    })

    it.each([
        { clear: false, expected: ['#00ff00', '#ffffff', '#0056ff'] },
        { clear: true, expected: ['#00ff00', '#ffffff'] },
    ])('reconciles pending choices on the first successful read (clear: $clear)', ({ clear, expected }) => {
        const storageKey = 'first-read-recovery'
        localStorageMock.setItem(storageKey, JSON.stringify(['#0056ff']))
        vi.stubGlobal('localStorage', undefined)
        const first = scope.run(() => useColorHistory({ storageKey }))!
        if (clear) first.clearHistory()
        first.addToHistory('#ffffff')
        expect(first.history.value).toEqual(['#ffffff'])

        vi.stubGlobal('localStorage', localStorageMock)
        const second = scope.run(() => useColorHistory({ storageKey }))!
        second.addToHistory('#00ff00')
        expect(first.history.value).toEqual(expected)
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(expected)
    })

    it('uses a changed persisted value when recovering from a write failure', () => {
        const storageKey = 'external-history-update'
        localStorageMock.setItem(storageKey, JSON.stringify(['#0056ff']))
        const first = scope.run(() => useColorHistory({ storageKey }))!
        localStorageMock.setItem.mockImplementationOnce(() => { throw new Error('Storage write failed') })

        first.addToHistory('#ffffff')
        expect(first.history.value).toEqual(['#ffffff', '#0056ff'])
        localStorageMock.setItem(storageKey, JSON.stringify(['#0057ff']))
        useColorHistory({ storageKey }).addToHistory('#00ff00')
        expect(first.history.value).toEqual(['#00ff00', '#0057ff'])
    })

    it('recovers additions made without storage after the last scope stops', () => {
        vi.stubGlobal('localStorage', undefined)
        const storageKey = 'shared-unavailable'
        const [first, second] = scope.run(() => [
            useColorHistory({ storageKey }),
            useColorHistory({ storageKey }),
        ])!

        first.addToHistory('#0056ff')
        second.addToHistory('#ffffff')
        expect(first.history.value).toEqual(['#ffffff', '#0056ff'])

        scope.stop()
        scope = effectScope()
        const reopened = scope.run(() => useColorHistory({ storageKey }))!
        expect(reopened.history.value).toEqual(['#ffffff', '#0056ff'])

        vi.stubGlobal('localStorage', localStorageMock)
        reopened.addToHistory('#00ff00')
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual(['#00ff00', '#ffffff', '#0056ff'])
    })

    it.each([
        { resumeFromRemount: true, storageKey: 'remounted-clear' },
        { resumeFromRemount: false, storageKey: 'retained-command-clear' },
    ])('recovers a pending clear after the last scope stops (remount: $resumeFromRemount)', ({ resumeFromRemount, storageKey }) => {
        const original = '#111111'
        const replacement = '#222222'
        localStorageMock.setItem(storageKey, JSON.stringify([original]))
        const mounted = scope.run(() => useColorHistory({ storageKey }))!
        const command = useColorHistory({ storageKey })

        vi.stubGlobal('localStorage', undefined)
        command.clearHistory()
        expect(mounted.history.value).toEqual([])
        scope.stop()
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual([original])

        vi.stubGlobal('localStorage', localStorageMock)
        scope = effectScope()
        const resumed = resumeFromRemount ? scope.run(() => useColorHistory({ storageKey }))! : command
        expect(resumed.history.value).toEqual([])
        resumed.addToHistory(replacement)
        expect(resumed.history.value).toEqual([replacement])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual([replacement])
    })

    it('retains a failed write across a key switch and releases the key after a successful retry', async () => {
        const storageKey = 'pending-original-key'
        const otherKey = 'pending-other-key'
        const original = '#111111'
        const pending = '#222222'
        const replacement = '#333333'
        localStorageMock.setItem(storageKey, JSON.stringify([original]))
        const options = reactive({ storageKey })
        const mounted = scope.run(() => useColorHistory(options))!
        localStorageMock.setItem.mockImplementationOnce(() => { throw new Error('Storage write failed') })

        mounted.addToHistory(pending)
        options.storageKey = otherKey
        await nextTick()
        expect(mounted.history.value).toEqual([])
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual([original])

        const command = useColorHistory({ storageKey })
        expect(command.history.value).toEqual([pending, original])
        command.addToHistory(replacement)
        expect(JSON.parse(localStorageMock.getItem(storageKey)!)).toEqual([replacement, pending, original])

        vi.stubGlobal('localStorage', undefined)
        options.storageKey = storageKey
        await nextTick()
        expect(mounted.history.value).toEqual([])
    })

    it('handles invalid localStorage data gracefully', () => {
        localStorageMock.setItem('test-colors', 'invalid json')

        const { history } = useColorHistory({ storageKey: 'test-colors' })
        expect(history.value).toEqual([])
    })

    it('history is readonly', () => {
        const { history, addToHistory } = useColorHistory()
        addToHistory('#ff0000')
        const originalLength = history.value.length
        // @ts-expect-error testing readonly
        history.value = []
        // Readonly refs don't throw, they just don't update
        expect(history.value.length).toBe(originalLength)
    })
})
