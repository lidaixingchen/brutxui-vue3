import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { effectScope, ref } from 'vue'
import { useClipboard, DEFAULT_COPIED_DURATION } from './useClipboard'
import type { UseClipboardReturn } from './useClipboard'

function deferredWrite() {
    let resolve!: () => void
    let reject!: (error: Error) => void
    const promise = new Promise<void>((onResolve, onReject) => {
        resolve = onResolve
        reject = onReject
    })
    return { promise, resolve, reject }
}

describe('useClipboard', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllGlobals()
        vi.restoreAllMocks()
    })

    it('isSupported returns true when clipboard API is available', () => {
        vi.stubGlobal('navigator', {
            clipboard: {
                writeText: vi.fn().mockResolvedValue(undefined),
            },
        })

        const { isSupported } = useClipboard()
        expect(isSupported.value).toBe(true)
    })

    it('isSupported returns false when clipboard API is not available', () => {
        vi.stubGlobal('navigator', {})

        const { isSupported } = useClipboard()
        expect(isSupported.value).toBe(false)
    })

    it('calls writeText with the clipboard receiver and shows success feedback', async () => {
        const clipboard = {
            writeText: vi.fn(function (this: unknown) {
                if (this !== clipboard) throw new TypeError('Illegal invocation')
                return Promise.resolve()
            }),
        }
        vi.stubGlobal('navigator', {
            clipboard,
        })

        const { copy, copied } = useClipboard()
        const result = await copy('Hello World')

        expect(result).toBe(true)
        expect(clipboard.writeText).toHaveBeenCalledWith('Hello World')
        expect(copied.value).toBe(true)
    })

    it('copied resets to false after duration', async () => {
        vi.stubGlobal('navigator', {
            clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
        })

        const { copy, copied } = useClipboard()
        await copy('Test')

        expect(copied.value).toBe(true)

        await vi.advanceTimersByTimeAsync(DEFAULT_COPIED_DURATION)
        expect(copied.value).toBe(false)
    })

    it('copied resets after custom duration', async () => {
        vi.stubGlobal('navigator', {
            clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
        })

        const { copy, copied } = useClipboard({ duration: 1000 })
        await copy('Test')

        expect(copied.value).toBe(true)

        await vi.advanceTimersByTimeAsync(999)
        expect(copied.value).toBe(true)

        await vi.advanceTimersByTimeAsync(1)
        expect(copied.value).toBe(false)
    })

    it('copy returns false when clipboard API is not supported', async () => {
        vi.stubGlobal('navigator', {})

        const { copy } = useClipboard()
        const result = await copy('Test')

        expect(result).toBe(false)
    })

    it('copy returns false when writeText fails', async () => {
        vi.stubGlobal('navigator', {
            clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Permission denied')) },
        })

        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
        const { copy, copied } = useClipboard()
        const result = await copy('Test')

        expect(result).toBe(false)
        expect(copied.value).toBe(false)
        consoleSpy.mockRestore()
    })

    it('expires failure feedback without reviving an earlier success', async () => {
        const writeText = vi.fn()
            .mockResolvedValueOnce(undefined)
            .mockRejectedValueOnce(new Error('Permission denied'))
        vi.stubGlobal('navigator', { clipboard: { writeText } })
        vi.spyOn(console, 'error').mockImplementation(() => {})

        const duration = ref(DEFAULT_COPIED_DURATION)
        const { copy, copied, state }: UseClipboardReturn = useClipboard({ duration })
        await expect(copy('first')).resolves.toBe(true)
        expect(copied.value).toBe(true)

        const failureDuration = 150
        duration.value = failureDuration
        await expect(copy('second')).resolves.toBe(false)
        expect(copied.value).toBe(false)
        expect(state.value).toBe('failed')
        expect(vi.getTimerCount()).toBe(1)
        await vi.advanceTimersByTimeAsync(failureDuration)
        expect(state.value).toBe('idle')
    })

    it.each([true, false])('keeps the latest attempt feedback when the older result is %s', async olderSucceeds => {
        const older = deferredWrite()
        const newer = deferredWrite()
        const writeText = vi.fn().mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
        vi.stubGlobal('navigator', { clipboard: { writeText } })
        vi.spyOn(console, 'error').mockImplementation(() => {})

        const { copy, state } = useClipboard()
        const first = copy('same text')
        const second = copy('same text')
        if (olderSucceeds) newer.reject(new Error('Permission denied'))
        else newer.resolve()
        await expect(second).resolves.toBe(!olderSucceeds)
        const latestFeedback = olderSucceeds ? 'failed' : 'copied'
        expect(state.value).toBe(latestFeedback)

        if (olderSucceeds) older.resolve()
        else older.reject(new Error('Permission denied'))
        await expect(first).resolves.toBe(olderSucceeds)
        expect(state.value).toBe(latestFeedback)
        expect(writeText.mock.calls).toEqual([['same text'], ['same text']])
        expect(vi.getTimerCount()).toBe(1)
    })

    it('disposes feedback independently from writes and other clipboard instances', async () => {
        const pending = deferredWrite()
        const writeText = vi.fn()
            .mockResolvedValueOnce(undefined)
            .mockReturnValueOnce(pending.promise)
            .mockResolvedValueOnce(undefined)
        vi.stubGlobal('navigator', { clipboard: { writeText } })

        const scope = effectScope()
        const first = scope.run(() => useClipboard())!
        const second = useClipboard()
        await expect(first.copy('first')).resolves.toBe(true)
        const completion = first.copy('pending')
        expect(first.copied.value).toBe(false)
        await expect(second.copy('')).resolves.toBe(true)
        scope.stop()
        pending.resolve()
        await expect(completion).resolves.toBe(true)
        expect(first.state.value).toBe('idle')
        expect(second.copied.value).toBe(true)
        expect(vi.getTimerCount()).toBe(1)
    })
})
