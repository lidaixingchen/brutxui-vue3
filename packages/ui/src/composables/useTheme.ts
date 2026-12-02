import {
    computed,
    getCurrentInstance,
    getCurrentScope,
    inject,
    onMounted,
    onUnmounted,
    provide,
    readonly,
    ref,
    type ComputedRef,
    type EffectScope,
    type InjectionKey,
    type Ref,
} from 'vue'
import {
    hasDocument,
    isClient,
    safeGetStorageItem,
    safeSetStorageItem,
    getDocument,
    matchMedia,
} from '../lib/env'
import { createFallbackManager } from '../lib/fallback-manager'
import { VALID_THEMES, type ThemeName } from '../lib/theme-names'

export { VALID_THEMES } from '../lib/theme-names'
export type { ThemeName } from '../lib/theme-names'

export type ColorMode = 'light' | 'dark' | 'system'
export type ResolvedColorMode = 'light' | 'dark'

export interface ThemeSnapshot {
    theme: ThemeName
    colorMode: ColorMode
    resolvedColorMode: ResolvedColorMode
}

export interface ThemeOptions {
    initialState?: ThemeSnapshot
    initialization?: 'mounted' | 'manual'
    defaultTheme?: ThemeName
    defaultColorMode?: ColorMode
}

export interface UseThemeReturn {
    theme: Readonly<Ref<ThemeName>>
    colorMode: Readonly<Ref<ColorMode>>
    resolvedColorMode: ComputedRef<ResolvedColorMode>
    isSystemDark: Readonly<Ref<boolean>>
    setTheme: (name: ThemeName) => void
    setCustomVariable: (name: `--${string}`, value: string) => void
    removeCustomVariable: (name: `--${string}`) => void
    toggleColorMode: () => void
    applyColorMode: (mode: ColorMode) => void
    initTheme: () => void
    getSnapshot: () => ThemeSnapshot
    destroy: () => void
}

export const THEME_KEY: InjectionKey<UseThemeReturn> = Symbol('brutx-theme')

const VALID_MODES: readonly ColorMode[] = ['light', 'dark', 'system'] as const

function isValidTheme(value: string | null): value is ThemeName {
    return value !== null && (VALID_THEMES as readonly string[]).includes(value)
}

function isValidColorMode(value: string | null): value is ColorMode {
    return value !== null && (VALID_MODES as readonly string[]).includes(value)
}

function getThemeClass(name: ThemeName): string {
    return `theme-${name}`
}

export function createTheme(options?: ThemeOptions): UseThemeReturn {
    return createThemeInstance(options)
}

function createThemeInstance(options?: ThemeOptions, fallbackScope?: EffectScope): UseThemeReturn {
    const initialization = options?.initialization ?? 'mounted'
    const defaultTheme: ThemeName = options?.initialState?.theme ?? options?.defaultTheme ?? 'classic'
    const defaultColorMode: ColorMode = options?.initialState?.colorMode ?? options?.defaultColorMode ?? 'light'
    const defaultIsSystemDark = options?.initialState
        ? options.initialState.resolvedColorMode === 'dark'
        : false

    const theme = ref<ThemeName>(defaultTheme)
    const colorMode = ref<ColorMode>(defaultColorMode)
    const isSystemDark = ref<boolean>(defaultIsSystemDark)
    let mediaQuery: MediaQueryList | undefined
    let initialized = false

    let explicitThemeSet = false
    let explicitColorModeSet = false
    const pendingCustomVariables = new Map<`--${string}`, string | null>()

    const resolvedColorMode = computed<ResolvedColorMode>(() => {
        if (colorMode.value === 'system') {
            return isSystemDark.value ? 'dark' : 'light'
        }
        return colorMode.value as ResolvedColorMode
    })

    function applyThemeToDom(name: ThemeName) {
        if (!hasDocument || !isClient) return
        const root = getDocument()?.documentElement
        if (!root) return
        for (const themeName of VALID_THEMES) {
            root.classList.remove(getThemeClass(themeName))
        }
        root.classList.add(getThemeClass(name))
    }

    function canApplyPreferences() {
        return hasDocument && isClient && fallbackScope?.active !== false && (initialized || initialization !== 'manual')
    }

    function setTheme(name: ThemeName) {
        if (fallbackScope?.active === false) return
        theme.value = name
        explicitThemeSet = true
        if (canApplyPreferences()) {
            applyThemeToDom(name)
            safeSetStorageItem('brutx-theme', name)
        }
    }

    function applyResolvedMode(mode: ResolvedColorMode) {
        if (!hasDocument || !isClient) return
        const root = getDocument()?.documentElement
        if (!root) return
        if (mode === 'dark') {
            root.classList.add('dark')
        } else {
            root.classList.remove('dark')
        }
    }

    function applyColorMode(mode: ColorMode) {
        if (fallbackScope?.active === false) return
        colorMode.value = mode
        explicitColorModeSet = true
        if (canApplyPreferences()) {
            safeSetStorageItem('brutx-color-mode', mode)
            applyResolvedMode(resolvedColorMode.value)
        }
    }

    function toggleColorMode() {
        const newMode: ResolvedColorMode = resolvedColorMode.value === 'light' ? 'dark' : 'light'
        applyColorMode(newMode)
    }

    function setCustomVariable(name: `--${string}`, value: string) {
        if (!hasDocument || !isClient || fallbackScope?.active === false) return
        if (!canApplyPreferences()) {
            pendingCustomVariables.set(name, value)
            return
        }
        getDocument()?.documentElement.style.setProperty(name, value)
    }

    function removeCustomVariable(name: `--${string}`) {
        if (!hasDocument || !isClient || fallbackScope?.active === false) return
        if (!canApplyPreferences()) {
            pendingCustomVariables.set(name, null)
            return
        }
        getDocument()?.documentElement.style.removeProperty(name)
    }

    function onSystemDarkChange(e: MediaQueryListEvent) {
        if (fallbackScope?.active === false) return
        isSystemDark.value = e.matches
        if (colorMode.value === 'system') {
            applyResolvedMode(e.matches ? 'dark' : 'light')
        }
    }

    function initTheme() {
        if (!isClient || initialized || fallbackScope?.active === false) return
        initialized = true

        mediaQuery = matchMedia('(prefers-color-scheme: dark)')
        if (mediaQuery) {
            isSystemDark.value = mediaQuery.matches
            mediaQuery.addEventListener('change', onSystemDarkChange)
        }

        if (!explicitThemeSet && !options?.initialState?.theme) {
            const savedTheme = safeGetStorageItem('brutx-theme')
            if (isValidTheme(savedTheme)) theme.value = savedTheme
        }

        if (!explicitColorModeSet && !options?.initialState?.colorMode) {
            const savedMode = safeGetStorageItem('brutx-color-mode')
            colorMode.value = isValidColorMode(savedMode) ? savedMode : 'system'
        }

        applyThemeToDom(theme.value)
        applyResolvedMode(resolvedColorMode.value)

        if (initialization === 'manual' && hasDocument) {
            if (explicitThemeSet) safeSetStorageItem('brutx-theme', theme.value)
            if (explicitColorModeSet) safeSetStorageItem('brutx-color-mode', colorMode.value)
        }

        for (const [name, value] of pendingCustomVariables) {
            if (value === null) {
                removeCustomVariable(name)
            } else {
                setCustomVariable(name, value)
            }
        }
        pendingCustomVariables.clear()
    }

    function getSnapshot(): ThemeSnapshot {
        return {
            theme: theme.value,
            colorMode: colorMode.value,
            resolvedColorMode: resolvedColorMode.value,
        }
    }

    function destroy() {
        mediaQuery?.removeEventListener('change', onSystemDarkChange)
        mediaQuery = undefined
        initialized = false
    }

    const returnObj: UseThemeReturn = {
        theme: readonly(theme),
        colorMode: readonly(colorMode),
        resolvedColorMode,
        isSystemDark: readonly(isSystemDark),
        setTheme,
        setCustomVariable,
        removeCustomVariable,
        toggleColorMode,
        applyColorMode,
        initTheme,
        getSnapshot,
        destroy,
    }

    Object.defineProperty(returnObj, '__initialization', {
        value: initialization,
        enumerable: false,
        writable: false,
    })

    return returnObj
}

const fallbackManager = createFallbackManager<UseThemeReturn>({
    name: 'useTheme',
    isClient,
    createInstance: () => createThemeInstance(undefined, isClient ? getCurrentScope() : undefined),
    destroyInstance: (instance) => instance.destroy(),
})

export function provideTheme(options?: ThemeOptions): UseThemeReturn {
    const theme = createTheme(options)
    provide(THEME_KEY, theme)

    if (isClient && getCurrentInstance()) {
        if (options?.initialization !== 'manual') onMounted(() => theme.initTheme())
        onUnmounted(() => theme.destroy())
    }

    return theme
}

export function useTheme(): UseThemeReturn {
    const theme = inject(THEME_KEY, null)
    const currentInstance = getCurrentInstance()

    if (!theme && isClient && typeof console !== 'undefined') {
        console.warn('[BrutxUI] useTheme() called without provideTheme(). Using an app-scoped or browser-scoped fallback. Call provideTheme() in your root component.')
    }

    const resolved = theme ?? fallbackManager.acquire()

    if (isClient && currentInstance && (resolved as unknown as { __initialization?: string }).__initialization !== 'manual') {
        onMounted(() => {
            resolved.initTheme()
        })
    }

    return resolved
}

export function destroyFallback() {
    fallbackManager.destroy()
}
