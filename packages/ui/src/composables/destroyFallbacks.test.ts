import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { provideToast, useToast } from './useToast'
import { provideTheme, useTheme } from './useTheme'
import { useMessage, messageStore } from './useMessage'
import { destroyBrutxFallbacks, destroyBrutxUI } from './destroyFallbacks'
import { getSharedAudioRuntime } from '../lib/shared-audio-runtime'

const mockMatchMedia = vi.fn()
const mockAddEventListener = vi.fn()
const mockRemoveEventListener = vi.fn()

enableAutoUnmount(afterEach)

describe('destroyBrutxFallbacks', () => {
    let warnSpy: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
        vi.useFakeTimers()
        vi.clearAllMocks()
        warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
        mockMatchMedia.mockReturnValue({
            matches: false,
            addEventListener: mockAddEventListener,
            removeEventListener: mockRemoveEventListener,
        })
        Object.defineProperty(window, 'matchMedia', {
            writable: true,
            value: mockMatchMedia,
        })
        destroyBrutxFallbacks()
    })

    afterEach(() => {
        destroyBrutxFallbacks()
        warnSpy.mockRestore()
        vi.useRealTimers()
    })

    it('clears toast, theme, and message singleton state together', () => {
        const toast = useToast()
        toast.addToast({ title: 'Toast', duration: 1000 })

        const theme = useTheme()
        const themeDestroySpy = vi.spyOn(theme, 'destroy')

        const message = useMessage()
        message.show({ title: 'Message', duration: 1000 })

        expect(toast.toasts.value).toHaveLength(1)
        expect(messageStore.value).toHaveLength(1)

        destroyBrutxFallbacks()

        expect(themeDestroySpy).toHaveBeenCalledOnce()
        expect(toast.toasts.value).toHaveLength(0)
        expect(messageStore.value).toHaveLength(0)

        vi.advanceTimersByTime(1000)

        expect(toast.toasts.value).toHaveLength(0)
        expect(messageStore.value).toHaveLength(0)

        const nextToast = useToast()
        const nextTheme = useTheme()

        expect(nextToast).not.toBe(toast)
        expect(nextToast.toasts.value).toHaveLength(0)
        expect(nextTheme).not.toBe(theme)
    })

    it('retires active toast fallbacks across apps and keeps the replacement when the old consumer unmounts', async () => {
        const consumers = ref(['original', 'sibling'])
        const toasts = new Map<string, ReturnType<typeof useToast>>()
        const Consumer = defineComponent({
            props: { name: { type: String, required: true } },
            setup(props) {
                toasts.set(props.name, useToast())
                return () => null
            },
        })
        mount(defineComponent({
            setup: () => () => consumers.value.map(name => h(Consumer, { key: name, name })),
        }))
        mount(Consumer, { props: { name: 'other-app' } })

        const original = toasts.get('original')!
        const otherApp = toasts.get('other-app')!
        expect(toasts.get('sibling')).toBe(original)
        expect(otherApp).not.toBe(original)
        let resolve!: (value: string) => void
        const deferred = new Promise<string>(complete => { resolve = complete })
        const success = vi.fn((value: string) => value)
        const result = original.promise(deferred, { loading: 'Loading', success, error: 'Failed' })
        otherApp.info('Other app')
        expect(original.toasts.value).toHaveLength(1)
        expect(otherApp.toasts.value).toHaveLength(1)

        destroyBrutxUI()
        destroyBrutxUI()
        expect(original.toasts.value).toEqual([])
        expect(otherApp.toasts.value).toEqual([])
        original.info('Retired')
        expect(original.toasts.value).toEqual([])

        consumers.value.push('replacement')
        await nextTick()
        const replacement = toasts.get('replacement')!
        expect(replacement).not.toBe(original)
        replacement.info('Current')
        resolve('Completed')
        await expect(result).resolves.toBe('Completed')
        expect(success).not.toHaveBeenCalled()
        expect(original.toasts.value).toEqual([])

        consumers.value = ['replacement']
        await nextTick()
        consumers.value.push('late')
        await nextTick()
        expect(toasts.get('late')).toBe(replacement)
        expect(replacement.toasts.value.map(toast => toast.title)).toEqual(['Current'])

        consumers.value = []
        await nextTick()
        expect(replacement.toasts.value).toEqual([])
    })

    it('removes active theme listeners and retires the old fallback', async () => {
        const consumers = ref(['original'])
        const themes = new Map<string, ReturnType<typeof useTheme>>()
        const Consumer = defineComponent({
            props: { name: { type: String, required: true } },
            setup(props) {
                themes.set(props.name, useTheme())
                return () => null
            },
        })
        mount(defineComponent({
            setup: () => () => consumers.value.map(name => h(Consumer, { key: name, name })),
        }))
        mount(Consumer, { props: { name: 'other-app' } })
        expect(mockAddEventListener).toHaveBeenCalledTimes(2)
        const original = themes.get('original')!
        const otherApp = themes.get('other-app')!
        const originalMode = original.colorMode.value
        const storedMode = localStorage.getItem('brutx-color-mode')

        destroyBrutxUI()
        destroyBrutxUI()
        expect(mockRemoveEventListener.mock.calls).toEqual(mockAddEventListener.mock.calls)

        original.initTheme()
        otherApp.initTheme()
        original.applyColorMode(originalMode === 'dark' ? 'light' : 'dark')
        expect(original.colorMode.value).toBe(originalMode)
        expect(localStorage.getItem('brutx-color-mode')).toBe(storedMode)
        expect(mockAddEventListener).toHaveBeenCalledTimes(2)

        consumers.value.push('replacement')
        await nextTick()
        const replacement = themes.get('replacement')!
        expect(replacement).not.toBe(original)
        expect(mockAddEventListener).toHaveBeenCalledTimes(3)

        consumers.value = ['replacement']
        await nextTick()
        consumers.value.push('late')
        await nextTick()
        expect(themes.get('late')).toBe(replacement)
        expect(mockRemoveEventListener).toHaveBeenCalledTimes(2)

        consumers.value = []
        await nextTick()
        expect(mockRemoveEventListener.mock.calls).toEqual(mockAddEventListener.mock.calls)
    })

    it('keeps fallbacks usable after a canceled navigation or bfcache restore and clears them on final pagehide', () => {
        const browserToast = useToast()
        const browserTheme = useTheme()
        browserToast.info('Browser toast')
        browserTheme.initTheme()

        const root = mount(defineComponent({
            setup: () => ({ toast: useToast(), theme: useTheme() }),
            render: () => null,
        }))
        const { toast, theme } = root.vm
        toast.info('App toast')
        theme.applyColorMode('light')

        window.addEventListener('beforeunload', event => event.preventDefault(), { once: true })
        expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false)
        expect(toast.info('After cancellation')).toBeTruthy()
        theme.applyColorMode('dark')
        expect(theme.colorMode.value).toBe('dark')
        expect(localStorage.getItem('brutx-color-mode')).toBe('dark')

        window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: true }))
        window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }))
        expect(toast.info('After restore')).toBeTruthy()
        theme.applyColorMode('light')
        expect(toast.toasts.value.map(item => item.title)).toEqual(['App toast', 'After cancellation', 'After restore'])
        expect(theme.colorMode.value).toBe('light')
        expect(browserToast.toasts.value.map(item => item.title)).toEqual(['Browser toast'])
        expect(useToast()).toBe(browserToast)
        expect(useTheme()).toBe(browserTheme)
        expect(mockRemoveEventListener).not.toHaveBeenCalled()

        window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted: false }))
        expect(toast.toasts.value).toEqual([])
        expect(browserToast.toasts.value).toEqual([])
        expect(mockRemoveEventListener).toHaveBeenCalledTimes(2)
        expect(mockRemoveEventListener.mock.calls).toEqual(expect.arrayContaining(mockAddEventListener.mock.calls))
    })

    it('preserves explicitly provided toast and theme instances', () => {
        const Consumer = defineComponent({
            setup() {
                return { toast: useToast(), theme: useTheme() }
            },
            render: () => null,
        })
        const root = mount(defineComponent({
            setup() {
                const toast = provideToast()
                const theme = provideTheme()
                toast.info('Provided')
                return { toast, theme }
            },
            render: () => h(Consumer),
        }))
        const provider = root.vm
        const consumer = root.getComponent(Consumer).vm

        destroyBrutxUI()

        expect(consumer.toast).toBe(provider.toast)
        expect(consumer.toast.toasts.value.map(toast => toast.title)).toEqual(['Provided'])
        expect(consumer.theme).toBe(provider.theme)
        expect(mockRemoveEventListener).not.toHaveBeenCalled()
    })

    it('resets shared audio runtime singleton', () => {
        const runtime1 = getSharedAudioRuntime()
        runtime1.acquireLease('test-lease')
        expect(runtime1.activeLeaseCount).toBe(1)

        destroyBrutxFallbacks()

        const runtime2 = getSharedAudioRuntime()
        expect(runtime2).not.toBe(runtime1)
        expect(runtime2.activeLeaseCount).toBe(0)
    })
})
