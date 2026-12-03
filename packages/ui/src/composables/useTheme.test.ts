import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { effectScope, defineComponent, h, ref, nextTick } from 'vue'
import { createTheme, provideTheme, useTheme, destroyFallback } from './useTheme'
import type { ThemeName, ColorMode } from './useTheme'

// Mock env module
vi.mock('../lib/env', () => ({
    hasDocument: true,
    isClient: true,
    safeGetStorageItem: vi.fn(() => null),
    safeSetStorageItem: vi.fn(),
    getDocument: () => document,
    getMutationObserverCtor: () => MutationObserver,
    getWindow: () => window,
    matchMedia: (q: string) => window.matchMedia(q),
}))

const envModule = await import('../lib/env')
const mockSafeGetStorageItem = vi.mocked(envModule.safeGetStorageItem)
const mockSafeSetStorageItem = vi.mocked(envModule.safeSetStorageItem)

// Mock window.matchMedia
const mockAddEventListener = vi.fn()
const mockRemoveEventListener = vi.fn()
const mockMatchMedia = vi.fn()

function cleanDomClasses() {
    const root = document.documentElement
    // Remove all theme-* classes
    Array.from(root.classList).forEach((cls) => {
        if (cls.startsWith('theme-') || cls === 'dark') {
            root.classList.remove(cls)
        }
    })
}

describe('useTheme', () => {
    let scope: ReturnType<typeof effectScope>

    beforeEach(() => {
        scope = effectScope(true)
        vi.clearAllMocks()
        cleanDomClasses()

        // Reset matchMedia mock
        mockMatchMedia.mockReturnValue({
            matches: false,
            addEventListener: mockAddEventListener,
            removeEventListener: mockRemoveEventListener,
        })
        Object.defineProperty(window, 'matchMedia', {
            writable: true,
            value: mockMatchMedia,
        })
    })

    afterEach(() => {
        scope.stop()
        destroyFallback()
    })

    describe('createTheme', () => {
        it('should initialize with default values', () => {
            const theme = scope.run(() => createTheme())!
            expect(theme.theme.value).toBe('classic')
            expect(theme.colorMode.value).toBe('light')
            expect(theme.isSystemDark.value).toBe(false)
        })

        it('should set theme and update DOM class', () => {
            const theme = scope.run(() => createTheme())!
            theme.setTheme('mono')
            expect(theme.theme.value).toBe('mono')
            expect(document.documentElement.classList.contains('theme-mono')).toBe(true)
        })

        it('should remove old theme class when changing theme', () => {
            const theme = scope.run(() => createTheme())!
            const removeSpy = vi.spyOn(document.documentElement.classList, 'remove')

            theme.setTheme('pastel')
            theme.setTheme('mono')

            expect(removeSpy).toHaveBeenCalledWith('theme-pastel')
            expect(theme.theme.value).toBe('mono')
            expect(document.documentElement.classList.contains('theme-mono')).toBe(true)
            expect(document.documentElement.classList.contains('theme-pastel')).toBe(false)
        })

        it('should sync theme class when setting to the same theme', () => {
            // Pre-add the class
            document.documentElement.classList.add('theme-classic')
            const theme = scope.run(() => createTheme())!
            theme.setTheme('classic')
            // 始终同步 DOM：同值设置也清理其他主题类残留，避免 theme-* 类堆积
            expect(document.documentElement.classList.contains('theme-classic')).toBe(true)
            expect(document.documentElement.classList.contains('theme-warm')).toBe(false)
        })

        it('should save theme to localStorage', () => {
            const theme = scope.run(() => createTheme())!
            theme.setTheme('pastel')
            expect(mockSafeSetStorageItem).toHaveBeenCalledWith('brutx-theme', 'pastel')
        })

        describe('colorMode', () => {
            it('should set color mode and save to storage', () => {
                const theme = scope.run(() => createTheme())!
                theme.applyColorMode('dark')
                expect(theme.colorMode.value).toBe('dark')
                expect(mockSafeSetStorageItem).toHaveBeenCalledWith('brutx-color-mode', 'dark')
            })

            it('should sync DOM when applying the same color mode', () => {
                const theme = scope.run(() => createTheme())!
                // 制造 dark 类残留，验证同值 applyColorMode 也会同步移除
                document.documentElement.classList.add('dark')
                mockSafeSetStorageItem.mockClear()

                theme.applyColorMode('light')
                expect(theme.colorMode.value).toBe('light')
                expect(mockSafeSetStorageItem).toHaveBeenCalledWith('brutx-color-mode', 'light')
                expect(document.documentElement.classList.contains('dark')).toBe(false)
            })

            it('should apply system mode based on isSystemDark', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                const callback = mockAddEventListener.mock.calls[0]?.[1] as (e: MediaQueryListEvent) => void
                callback({ matches: true } as MediaQueryListEvent)
                theme.applyColorMode('system')
                expect(document.documentElement.classList.contains('dark')).toBe(true)
            })

            it('should apply light mode (remove dark class)', () => {
                // Pre-add dark class to simulate being in dark mode
                document.documentElement.classList.add('dark')
                const theme = scope.run(() => createTheme())!
                // First switch to dark so that applyColorMode('light') actually executes
                theme.applyColorMode('dark')
                expect(document.documentElement.classList.contains('dark')).toBe(true)
                theme.applyColorMode('light')
                expect(document.documentElement.classList.contains('dark')).toBe(false)
            })
        })

        describe('toggleColorMode', () => {
            it('should toggle from light to dark', () => {
                const theme = scope.run(() => createTheme())!
                theme.toggleColorMode()
                expect(theme.colorMode.value).toBe('dark')
            })

            it('should toggle from dark to light', () => {
                const theme = scope.run(() => createTheme())!
                theme.applyColorMode('dark')
                theme.toggleColorMode()
                expect(theme.colorMode.value).toBe('light')
            })
        })

        describe('resolvedColorMode', () => {
            it('should return light when colorMode is light', () => {
                const theme = scope.run(() => createTheme())!
                expect(theme.resolvedColorMode.value).toBe('light')
            })

            it('should return dark when colorMode is dark', () => {
                const theme = scope.run(() => createTheme())!
                theme.applyColorMode('dark')
                expect(theme.resolvedColorMode.value).toBe('dark')
            })

            it('should return dark when system + isSystemDark', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                const callback = mockAddEventListener.mock.calls[0]?.[1] as (e: MediaQueryListEvent) => void
                callback({ matches: true } as MediaQueryListEvent)
                theme.applyColorMode('system')
                expect(theme.resolvedColorMode.value).toBe('dark')
            })

            it('should return light when system + not isSystemDark', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                theme.applyColorMode('system')
                expect(theme.resolvedColorMode.value).toBe('light')
            })
        })

        describe('setCustomVariable', () => {
            it('should set CSS custom property', () => {
                const theme = scope.run(() => createTheme())!
                const setPropertySpy = vi.spyOn(
                    document.documentElement.style,
                    'setProperty',
                )
                theme.setCustomVariable('--primary-color', '#ff0000')
                expect(setPropertySpy).toHaveBeenCalledWith('--primary-color', '#ff0000')
            })
        })

        describe('removeCustomVariable', () => {
            it('should remove CSS custom property', () => {
                const theme = scope.run(() => createTheme())!
                const removePropertySpy = vi.spyOn(
                    document.documentElement.style,
                    'removeProperty',
                )
                theme.removeCustomVariable('--primary-color')
                expect(removePropertySpy).toHaveBeenCalledWith('--primary-color')
            })
        })

        describe('initTheme', () => {
            it('commits manual changes and starts watching system color mode at initialization', () => {
                const retainedVariable = '--theme-test-retained'
                const removedVariable = '--theme-test-removed'
                const style = document.documentElement.style
                style.setProperty(removedVariable, 'old')
                const theme = createTheme({ initialization: 'manual' })
                theme.setTheme('mono')
                theme.applyColorMode('system')
                theme.setCustomVariable(retainedVariable, 'new')
                theme.removeCustomVariable(removedVariable)

                expect(theme.theme.value).toBe('mono')
                expect(theme.colorMode.value).toBe('system')
                expect(document.documentElement.classList.contains('theme-mono')).toBe(false)
                expect(style.getPropertyValue(retainedVariable)).toBe('')
                expect(style.getPropertyValue(removedVariable)).toBe('old')
                expect(mockSafeSetStorageItem).not.toHaveBeenCalled()
                expect(mockAddEventListener).not.toHaveBeenCalled()

                theme.initTheme()
                theme.initTheme()
                expect(style.getPropertyValue(retainedVariable)).toBe('new')
                expect(style.getPropertyValue(removedVariable)).toBe('')
                expect(mockSafeSetStorageItem.mock.calls).toEqual([
                    ['brutx-theme', 'mono'],
                    ['brutx-color-mode', 'system'],
                ])
                expect(mockAddEventListener).toHaveBeenCalledTimes(1)
                const systemChange = mockAddEventListener.mock.calls[0]?.[1]
                systemChange({ matches: true })
                expect(theme.resolvedColorMode.value).toBe('dark')
                expect(document.documentElement.classList.contains('dark')).toBe(true)

                theme.destroy()
                expect(mockRemoveEventListener).toHaveBeenCalledWith('change', systemChange)
                style.removeProperty(retainedVariable)
            })

            it('should load saved theme from localStorage', () => {
                mockSafeGetStorageItem.mockImplementation((key: string) => {
                    if (key === 'brutx-theme') return 'warm'
                    return null
                })

                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                expect(theme.theme.value).toBe('warm')
            })

            it('should use default theme if saved theme is invalid', () => {
                mockSafeGetStorageItem.mockImplementation((key: string) => {
                    if (key === 'brutx-theme') return 'invalid-theme'
                    return null
                })

                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                expect(theme.theme.value).toBe('classic')
            })

            it('should load saved color mode from localStorage', () => {
                mockSafeGetStorageItem.mockImplementation((key: string) => {
                    if (key === 'brutx-color-mode') return 'dark'
                    return null
                })

                const theme = scope.run(() => createTheme({ defaultColorMode: 'light' }))!
                theme.initTheme()
                expect(theme.colorMode.value).toBe('dark')
            })

            it('should ignore invalid saved color mode', () => {
                mockSafeGetStorageItem.mockImplementation((key: string) => {
                    if (key === 'brutx-color-mode') return 'invalid-mode'
                    return null
                })

                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                // 无有效保存值：按 system 语义处理（跟随系统，不持久化）
                expect(theme.colorMode.value).toBe('system')
            })

            it.each([null, 'invalid-mode'])('uses the configured mode without a valid stored preference (%s)', (stored) => {
                mockSafeGetStorageItem.mockReturnValue(stored)
                const theme = scope.run(() => createTheme({ defaultColorMode: 'dark' }))!

                theme.initTheme()

                expect(theme.colorMode.value).toBe('dark')
                expect(document.documentElement.classList.contains('dark')).toBe(true)
                expect(mockSafeSetStorageItem).not.toHaveBeenCalled()
            })

            it('should apply system mode if system is dark and no saved mode', () => {
                mockMatchMedia.mockReturnValue({
                    matches: true,
                    addEventListener: mockAddEventListener,
                    removeEventListener: mockRemoveEventListener,
                })

                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                expect(theme.colorMode.value).toBe('system')
            })

            it('should use system mode and clean dark class when system is not dark', () => {
                mockMatchMedia.mockReturnValue({
                    matches: false,
                    addEventListener: mockAddEventListener,
                    removeEventListener: mockRemoveEventListener,
                })

                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                // 无保存值统一按 system 语义处理（与暗色分支对称），亮色系统不残留 dark 类
                expect(theme.colorMode.value).toBe('system')
                expect(document.documentElement.classList.contains('dark')).toBe(false)
            })

            it('should register system dark mode listener', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                expect(mockAddEventListener).toHaveBeenCalledWith(
                    'change',
                    expect.any(Function),
                )
            })

            it('should not initialize twice', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                theme.initTheme()
                // matchMedia should only be called once
                expect(mockMatchMedia).toHaveBeenCalledTimes(1)
            })

            it('should handle null saved values (no localStorage data)', () => {
                mockSafeGetStorageItem.mockReturnValue(null)

                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                expect(theme.theme.value).toBe('classic')
                // 无保存值：colorMode 按 system 语义处理（跟随系统，不持久化）
                expect(theme.colorMode.value).toBe('system')
            })

            it('should handle empty string saved values as invalid', () => {
                mockSafeGetStorageItem.mockReturnValue('')

                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                // '' is not a valid theme or color mode, so defaults are used
                expect(theme.theme.value).toBe('classic')
                // 无保存值：colorMode 按 system 语义处理（跟随系统，不持久化）
                expect(theme.colorMode.value).toBe('system')
            })
        })

        describe('onSystemDarkChange', () => {
            it('should update isSystemDark on media query change', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()

                const callback = mockAddEventListener.mock.calls[0]?.[1] as (e: MediaQueryListEvent) => void

                callback({ matches: true } as MediaQueryListEvent)
                expect(theme.isSystemDark.value).toBe(true)

                callback({ matches: false } as MediaQueryListEvent)
                expect(theme.isSystemDark.value).toBe(false)
            })

            it('should apply resolved mode when colorMode is system', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                theme.applyColorMode('system')

                const callback = mockAddEventListener.mock.calls[0]?.[1] as (e: MediaQueryListEvent) => void

                callback({ matches: true } as MediaQueryListEvent)
                expect(document.documentElement.classList.contains('dark')).toBe(true)

                callback({ matches: false } as MediaQueryListEvent)
                expect(document.documentElement.classList.contains('dark')).toBe(false)
            })

            it('should not apply resolved mode when colorMode is not system', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                // 显式退出 system 语义（initTheme 无保存值时会置为 'system'），
                // 验证非 system 模式下系统暗色变化只更新 isSystemDark、不应用 DOM
                theme.applyColorMode('light')

                const callback = mockAddEventListener.mock.calls[0]?.[1] as (e: MediaQueryListEvent) => void

                callback({ matches: true } as MediaQueryListEvent)
                // isSystemDark should still update
                expect(theme.isSystemDark.value).toBe(true)
                // But dark class should NOT be applied since mode is not 'system'
                expect(document.documentElement.classList.contains('dark')).toBe(false)
            })
        })

        describe('destroy', () => {
            it('should remove event listener', () => {
                const theme = scope.run(() => createTheme())!
                theme.initTheme()
                theme.destroy()
                expect(mockRemoveEventListener).toHaveBeenCalledWith(
                    'change',
                    expect.any(Function),
                )
            })

            it('restores the previous owner when two instances use the same element', () => {
                const target = document.createElement('section')
                target.className = 'theme-warm'
                const first = scope.run(() => createTheme({ target, defaultTheme: 'pastel' }))!
                const second = scope.run(() => createTheme({ target, defaultTheme: 'classic' }))!
                first.initTheme()
                first.setCustomVariable('--brutal-radius', '12px')
                second.initTheme()

                first.setTheme('mono')
                expect(target.className).toBe('theme-classic')
                expect(target.style.getPropertyValue('--brutal-radius')).toBe('')

                second.destroy()
                expect(target.className).toBe('theme-mono')
                expect(target.style.getPropertyValue('--brutal-radius')).toBe('12px')

                first.destroy()
                expect(target.className).toBe('theme-warm')
                expect(target.style.getPropertyValue('--brutal-radius')).toBe('')
            })

            it('keeps host updates when the owners release out of creation order', async () => {
                const target = document.createElement('section')
                const variable = '--brutal-radius'
                target.className = 'host theme-warm'
                target.style.setProperty(variable, '12px', 'important')
                const first = scope.run(() => createTheme({ target, defaultTheme: 'pastel' }))!
                const second = scope.run(() => createTheme({ target, defaultTheme: 'classic', defaultColorMode: 'dark' }))!
                first.initTheme()
                second.initTheme()
                second.setCustomVariable(variable, '19px')

                target.classList.add('extra')
                await Promise.resolve()
                expect(target.classList.contains('theme-classic')).toBe(true)
                first.destroy()
                expect(target.classList.contains('theme-classic')).toBe(true)

                target.className = 'host-updated theme-mono'
                target.style.cssText = `${variable}: 11px !important; width: 37px;`
                second.destroy()
                expect(target.className).toBe('host-updated theme-mono')
                expect(target.style.getPropertyValue(variable)).toBe('11px')
                expect(target.style.getPropertyPriority(variable)).toBe('important')
                expect(target.style.width).toBe('37px')
            })

            it('preserves host declarations across unrelated classList and CSSOM writes', async () => {
                const target = document.createElement('section')
                const variable = '--brutal-radius'
                target.className = 'layout theme-mono'
                target.style.setProperty(variable, '12px', 'important')
                const theme = scope.run(() => createTheme({ target, defaultTheme: 'warm' }))!
                theme.initTheme()
                theme.setCustomVariable(variable, '13px')

                target.classList.add('additional')
                target.style.width = '230px'
                await Promise.resolve()
                expect(target.classList.contains('theme-warm')).toBe(true)
                expect(target.style.getPropertyValue(variable)).toBe('13px')

                theme.destroy()
                expect([...target.classList]).toEqual(['layout', 'additional', 'theme-mono'])
                expect(target.style.getPropertyValue(variable)).toBe('12px')
                expect(target.style.getPropertyPriority(variable)).toBe('important')
                expect(target.style.width).toBe('230px')
            })

            it('retains equal whole-attribute assignments across owner handoff and release', () => {
                const target = document.createElement('section')
                const variable = '--brutal-radius'
                target.className = 'layout theme-mono'
                target.style.setProperty(variable, '19px', 'important')
                const first = scope.run(() => createTheme({ target, defaultTheme: 'pastel' }))!
                const second = scope.run(() => createTheme({ target, defaultTheme: 'warm' }))!
                first.initTheme()
                second.initTheme()
                second.setCustomVariable(variable, '13px')

                target.className = 'layout-matches theme-warm'
                target.style.cssText = `width: 230px; ${variable}: 13px;`
                first.destroy()
                second.destroy()

                expect(target.className).toBe('layout-matches theme-warm')
                expect(target.style.getPropertyValue(variable)).toBe('13px')
                expect(target.style.getPropertyPriority(variable)).toBe('')
                expect(target.style.width).toBe('230px')
                expect(Object.hasOwn(target, 'className')).toBe(false)
                expect(Object.hasOwn(target, 'removeAttribute')).toBe(false)
            })

            it('restores host removal of an entire theme attribute', async () => {
                const target = document.createElement('section')
                const variable = '--brutal-radius'
                target.className = 'theme-mono'
                target.style.setProperty(variable, '19px', 'important')
                const theme = scope.run(() => createTheme({ target, defaultTheme: 'warm' }))!
                theme.initTheme()
                theme.setCustomVariable(variable, '13px')
                target.removeAttribute('class')
                target.removeAttribute('style')
                await Promise.resolve()

                expect(target.className).toBe('theme-warm')
                expect(target.style.getPropertyValue(variable)).toBe('13px')
                theme.destroy()
                expect(target.className).toBe('')
                expect(target.style.getPropertyValue(variable)).toBe('')
            })

            it('should handle destroy without init (no mediaQuery)', () => {
                const theme = scope.run(() => createTheme())!
                // Should not throw - mediaQuery is null
                expect(() => theme.destroy()).not.toThrow()
            })
        })
    })

    describe('provideTheme and useTheme', () => {
        it('should provide theme via provideTheme()', () => {
            const provided = scope.run(() => provideTheme())!
            expect(provided).toBeDefined()
            expect(provided.theme.value).toBe('classic')
            expect(provided.colorMode.value).toBe('light')
        })

        it('should inject theme when provider exists', () => {
            scope.run(() => {
                provideTheme()
                const theme = useTheme()
                expect(theme).toBeDefined()
                expect(theme.theme.value).toBe('classic')
            })
        })

        it('should use fallback singleton when no provider', () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

            const theme = scope.run(() => useTheme())!
            expect(theme).toBeDefined()
            expect(theme.theme.value).toBe('classic')
            expect(consoleSpy).toHaveBeenCalledWith(
                expect.stringContaining('Call provideTheme() in your root component.'),
            )

            consoleSpy.mockRestore()
        })

        it('should reuse fallback instance on subsequent calls', () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

            const theme1 = scope.run(() => useTheme())!
            const theme2 = scope.run(() => useTheme())!
            expect(theme1).toBe(theme2)

            consoleSpy.mockRestore()
        })

        it('should destroy fallback instance via destroyFallback()', () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

            const theme = scope.run(() => useTheme())!
            const destroySpy = vi.spyOn(theme, 'destroy')

            destroyFallback()
            expect(destroySpy).toHaveBeenCalled()

            consoleSpy.mockRestore()
        })

        it('should handle destroyFallback when no fallback exists', () => {
            expect(() => destroyFallback()).not.toThrow()
        })

        it('should create new fallback after destroyFallback is called', () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

            const theme1 = scope.run(() => useTheme())!
            destroyFallback()
            const theme2 = scope.run(() => useTheme())!
            expect(theme1).not.toBe(theme2)

            consoleSpy.mockRestore()
        })

        it('ref-counts component-level cleanup: destroy only when last component unmounts', async () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

            const showChild1 = ref(true)
            const showChild2 = ref(true)
            let capturedTheme: ReturnType<typeof useTheme> | null = null

            const Consumer = defineComponent({
                setup() {
                    const theme = useTheme()
                    capturedTheme = theme
                    return () => h('div', theme.theme.value)
                },
            })

            const Parent = defineComponent({
                setup() {
                    return () => h('div', [
                        showChild1.value ? h(Consumer) : null,
                        showChild2.value ? h(Consumer) : null,
                    ])
                },
            })

            const wrapper = mount(Parent)
            expect(capturedTheme).toBeDefined()
            const destroySpy = vi.spyOn(capturedTheme!, 'destroy')

            // 卸载第一个：同 App 内仍有第二个组件在用，不应触发 destroy
            showChild1.value = false
            await nextTick()
            expect(destroySpy).not.toHaveBeenCalled()

            // 卸载第二个：引用计数归零，应触发 destroy
            showChild2.value = false
            await nextTick()
            expect(destroySpy).toHaveBeenCalled()

            wrapper.unmount()
            consoleSpy.mockRestore()
        })

        it('ref-counts cleanup: destroying first component does not break second component', async () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

            const showChild1 = ref(true)
            let capturedTheme: ReturnType<typeof useTheme> | null = null

            const Consumer = defineComponent({
                setup() {
                    const theme = useTheme()
                    capturedTheme = theme
                    return () => h('div', theme.theme.value)
                },
            })

            const Parent = defineComponent({
                setup() {
                    return () => h('div', [
                        showChild1.value ? h(Consumer) : null,
                        h(Consumer),
                    ])
                },
            })

            const wrapper = mount(Parent)
            expect(capturedTheme).toBeDefined()
            expect(capturedTheme!.theme.value).toBe('classic')

            showChild1.value = false
            await nextTick()

            expect(capturedTheme!.theme.value).toBe('classic')
            capturedTheme!.setTheme('mono')
            expect(capturedTheme!.theme.value).toBe('mono')

            wrapper.unmount()
            consoleSpy.mockRestore()
        })

        it('isolates fallback state between independent apps', () => {
            const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

            let theme1: ReturnType<typeof useTheme> | null = null
            let theme2: ReturnType<typeof useTheme> | null = null

            const Consumer1 = defineComponent({
                setup() {
                    theme1 = useTheme()
                    return () => h('div')
                },
            })
            const Consumer2 = defineComponent({
                setup() {
                    theme2 = useTheme()
                    return () => h('div')
                },
            })

            const w1 = mount(Consumer1)
            const w2 = mount(Consumer2)

            expect(theme1).not.toBe(theme2)
            theme1!.setTheme('pastel')
            expect(theme1!.theme.value).toBe('pastel')
            expect(theme2!.theme.value).toBe('classic')

            w1.unmount()
            expect(theme2!.theme.value).toBe('classic')
            w2.unmount()

            consoleSpy.mockRestore()
        })
    })

    describe('SSR compatibility (hasDocument: false, isClient: false)', () => {
        it('should skip DOM operations and not throw', async () => {
            vi.resetModules()
            vi.doMock('../lib/env', () => ({
                hasDocument: false,
                isClient: false,
                safeGetStorageItem: vi.fn(() => null),
                safeSetStorageItem: vi.fn(),
            }))

            const { createTheme: createThemeSSR } = await import('./useTheme')
            const theme = scope.run(() => createThemeSSR())!

            // Should not throw even without document
            expect(() => {
                theme.setTheme('mono')
                theme.applyColorMode('dark')
                expect(theme.colorMode.value).toBe('dark')
                theme.setCustomVariable('--test', 'value')
                theme.removeCustomVariable('--test')
                theme.initTheme()
                theme.destroy()
            }).not.toThrow()

            expect(theme.colorMode.value).toBe('dark')
            expect(theme.theme.value).toBe('mono')

            const freshTheme = scope.run(() => createThemeSSR())!
            freshTheme.initTheme()
            expect(freshTheme.colorMode.value).toBe('light')
            expect(freshTheme.theme.value).toBe('classic')
        })
    })

    describe('edge cases', () => {
        it('should handle all valid theme names', () => {
            const theme = scope.run(() => createTheme())!
            const validThemes: ThemeName[] = ['classic', 'pastel', 'mono', 'warm']

            validThemes.forEach((name) => {
                theme.setTheme(name)
                expect(theme.theme.value).toBe(name)
            })
        })

        it('should handle all valid color modes', () => {
            const theme = scope.run(() => createTheme())!
            const validModes: ColorMode[] = ['light', 'dark', 'system']

            validModes.forEach((mode) => {
                theme.applyColorMode(mode)
                expect(theme.colorMode.value).toBe(mode)
            })
        })

        it('should toggle through multiple cycles', () => {
            const theme = scope.run(() => createTheme())!

            theme.toggleColorMode()
            expect(theme.colorMode.value).toBe('dark')

            theme.toggleColorMode()
            expect(theme.colorMode.value).toBe('light')

            theme.toggleColorMode()
            expect(theme.colorMode.value).toBe('dark')
        })

        it('should clean up stale theme classes when setting to the same value', () => {
            const theme = scope.run(() => createTheme())!
            // 制造残留主题类，验证同值设置也会清理
            document.documentElement.classList.add('theme-warm')
            document.documentElement.classList.add('theme-mono')
            const removeSpy = vi.spyOn(document.documentElement.classList, 'remove')

            // Default is 'classic', set to same
            theme.setTheme('classic')
            // 始终同步 DOM：移除所有旧主题类，避免残留
            expect(removeSpy).toHaveBeenCalledWith('theme-warm')
            expect(removeSpy).toHaveBeenCalledWith('theme-mono')
            expect(theme.theme.value).toBe('classic')
            expect(document.documentElement.classList.contains('theme-classic')).toBe(true)
            expect(document.documentElement.classList.contains('theme-warm')).toBe(false)
        })

        it('should set theme class on init with saved theme', () => {
            mockSafeGetStorageItem.mockImplementation((key: string) => {
                if (key === 'brutx-theme') return 'warm'
                return null
            })

            const theme = scope.run(() => createTheme())!
            theme.initTheme()
            expect(theme.theme.value).toBe('warm')
            expect(document.documentElement.classList.contains('theme-warm')).toBe(true)
        })

        it('should apply system dark mode on init when isSystemDark and no saved mode', () => {
            mockMatchMedia.mockReturnValue({
                matches: true,
                addEventListener: mockAddEventListener,
                removeEventListener: mockRemoveEventListener,
            })

            const theme = scope.run(() => createTheme())!
            theme.initTheme()
            expect(theme.colorMode.value).toBe('system')
            expect(document.documentElement.classList.contains('dark')).toBe(true)
        })

        it('should prefer saved mode over system detection', () => {
            mockMatchMedia.mockReturnValue({
                matches: true,
                addEventListener: mockAddEventListener,
                removeEventListener: mockRemoveEventListener,
            })
            mockSafeGetStorageItem.mockImplementation((key: string) => {
                if (key === 'brutx-color-mode') return 'light'
                return null
            })

            const theme = scope.run(() => createTheme())!
            theme.initTheme()
            // Saved mode 'light' takes priority over system dark
            expect(theme.colorMode.value).toBe('light')
            expect(document.documentElement.classList.contains('dark')).toBe(false)
        })
    })

    describe('pagehide listener cleanup', () => {
        it('destroyFallback removes the lazily registered pagehide listener', async () => {
            vi.resetModules()
            vi.doMock('../lib/env', () => ({
                hasDocument: true,
                isClient: true,
                safeGetStorageItem: vi.fn(() => null),
                safeSetStorageItem: vi.fn(),
                getDocument: () => document,
                getMutationObserverCtor: () => MutationObserver,
                getWindow: () => window,
                matchMedia: (q: string) => window.matchMedia(q),
            }))

            const { destroyFallback: freshDestroyFallback, useTheme: freshUseTheme } = await import('./useTheme')
            const removeSpy = vi.spyOn(window, 'removeEventListener')
            const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
            freshUseTheme()
            freshDestroyFallback()
            expect(removeSpy).toHaveBeenCalledWith('pagehide', expect.any(Function))
            warnSpy.mockRestore()
        })
    })

    describe('readonly boundary', () => {
        it('theme and colorMode are exposed as readonly refs', () => {
            const themeInstance = createTheme()
            const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
            // @ts-expect-error - testing runtime readonly guard
            themeInstance.theme.value = 'pastel'
            // @ts-expect-error - testing runtime readonly guard
            themeInstance.colorMode.value = 'dark'
            expect(warnSpy).toHaveBeenCalled()
            warnSpy.mockRestore()
        })
    })
})
