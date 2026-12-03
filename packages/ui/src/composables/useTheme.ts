import {
    computed,
    getCurrentInstance,
    getCurrentScope,
    inject,
    onMounted,
    onScopeDispose,
    provide,
    readonly,
    ref,
    unref,
    watch,
    type ComputedRef,
    type EffectScope,
    type InjectionKey,
    type MaybeRef,
    type Ref,
    type WatchHandle,
} from 'vue'
import {
    hasDocument,
    isClient,
    safeGetStorageItem,
    safeSetStorageItem,
    getDocument,
    getMutationObserverCtor,
    matchMedia,
} from '../lib/env'
import { createFallbackManager } from '../lib/fallback-manager'
import { THEME_MODE_ATTRIBUTE, VALID_THEMES, type ThemeName } from '../lib/theme-names'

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
    /** 局部主题容器或模板 ref。省略时使用文档根元素及全页偏好存储。 */
    target?: MaybeRef<HTMLElement | null | undefined>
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

const THEME_STORAGE_KEY = 'brutx-theme'
const MODE_STORAGE_KEY = 'brutx-color-mode'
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

interface InlineVariable {
    value: string
    priority: string
}

interface ThemeAttributes {
    presets: string[]
    dark: boolean
    mode: string | null
}

interface OwnedVariable {
    host: InlineVariable
    applied: InlineVariable
    requested: string | null
}

const THEME_CLASSES = VALID_THEMES.map(getThemeClass)

function readThemeAttributes(root: HTMLElement): ThemeAttributes {
    return {
        presets: THEME_CLASSES.filter(name => root.classList.contains(name)),
        dark: root.classList.contains('dark'),
        mode: root.getAttribute(THEME_MODE_ATTRIBUTE),
    }
}

function readInlineVariable(root: HTMLElement, name: string): InlineVariable {
    return {
        value: root.style.getPropertyValue(name),
        priority: root.style.getPropertyPriority(name),
    }
}

function sameInlineVariable(left: InlineVariable, right: InlineVariable): boolean {
    return left.value === right.value && left.priority === right.priority
}

type HostDeclaration = 'class' | 'style'

function findPropertyDescriptor(target: object, name: string): PropertyDescriptor | undefined {
    for (let current: object | null = target; current; current = Object.getPrototypeOf(current)) {
        const descriptor = Object.getOwnPropertyDescriptor(current, name)
        if (descriptor) return descriptor
    }
    return undefined
}

function observeHostDeclarations(root: HTMLElement, readDeclaration: (name: HostDeclaration) => void): () => void {
    const restore: (() => void)[] = []
    let active = true

    function notify(name: string) {
        if (!active || typeof name !== 'string') return
        const attribute = name.toLowerCase()
        if (attribute === 'class' || attribute === 'style') readDeclaration(attribute)
    }

    function install(target: object, name: string, descriptor: PropertyDescriptor) {
        const previous = Object.getOwnPropertyDescriptor(target, name)
        if (!Reflect.defineProperty(target, name, { configurable: true, ...descriptor })) return
        restore.push(() => {
            const current = Object.getOwnPropertyDescriptor(target, name)
            if (current && (current.get !== descriptor.get || current.set !== descriptor.set || current.value !== descriptor.value)) return
            if (!previous) Reflect.deleteProperty(target, name)
            else if (current) Reflect.defineProperty(target, name, previous)
        })
    }

    function observeSetter(target: object, property: string, attribute: HostDeclaration) {
        const descriptor = findPropertyDescriptor(target, property)
        if (!descriptor?.set) return
        const set = descriptor.set
        install(target, property, {
            enumerable: descriptor.enumerable,
            get: descriptor.get,
            set(this: object, value: unknown) {
                set.call(this, value)
                notify(attribute)
            },
        })
    }

    // 整体属性赋值和 classList、单项 CSSOM 更新走不同的 DOM 入口。
    observeSetter(root, 'className', 'class')
    observeSetter(root.style, 'cssText', 'style')

    const { removeAttribute } = root
    install(root, 'removeAttribute', {
        writable: true,
        value(this: HTMLElement, name: string) {
            removeAttribute.call(this, name)
            if (this === root) notify(name)
        },
    })

    return () => {
        active = false
        for (const cleanup of restore) cleanup()
    }
}

interface ThemeOwner {
    apply: (element: HTMLElement) => void
    release: (element: HTMLElement) => void
}

const targetOwners = new WeakMap<HTMLElement, ThemeOwner[]>()

function takeTarget(element: HTMLElement, owner: ThemeOwner) {
    const owners = targetOwners.get(element) ?? []
    owners.at(-1)?.release(element)
    owners.push(owner)
    targetOwners.set(element, owners)
}

function releaseTarget(element: HTMLElement, owner: ThemeOwner) {
    const owners = targetOwners.get(element)
    if (!owners) return

    const wasActive = owners.at(-1) === owner
    owners.splice(owners.indexOf(owner), 1)
    if (wasActive) {
        owner.release(element)
        owners.at(-1)?.apply(element)
    }
    if (owners.length === 0) targetOwners.delete(element)
}

export function createTheme(options?: ThemeOptions): UseThemeReturn {
    const instance = createThemeInstance(options)
    if (isClient && getCurrentScope()) onScopeDispose(instance.destroy)
    return instance
}

function createThemeInstance(options?: ThemeOptions, fallbackScope?: EffectScope): UseThemeReturn {
    const { initialization = 'mounted', initialState, target } = options ?? {}
    const usesDocument = target === undefined
    const theme = ref<ThemeName>(initialState?.theme ?? options?.defaultTheme ?? 'classic')
    const colorMode = ref<ColorMode>(initialState?.colorMode ?? options?.defaultColorMode ?? 'light')
    const isSystemDark = ref(initialState?.resolvedColorMode === 'dark')
    let mediaQuery: MediaQueryList | undefined
    let initialized = false

    let explicitThemeSet = false
    let explicitColorModeSet = false
    let element: HTMLElement | null = null
    let stopWatchingTarget: WatchHandle | undefined
    let observer: MutationObserver | undefined
    let stopObservingDeclarations: (() => void) | undefined
    let writingInlineVariable = false
    let hostAttributes: ThemeAttributes | undefined
    let appliedAttributes: ThemeAttributes | undefined
    const customVariables = new Map<`--${string}`, string | null>()
    const ownedVariables = new Map<`--${string}`, OwnedVariable>()

    const resolvedColorMode = computed<ResolvedColorMode>(() =>
        colorMode.value === 'system' ? (isSystemDark.value ? 'dark' : 'light') : colorMode.value,
    )

    function captureHostUpdates(root: HTMLElement, current: ThemeAttributes) {
        if (hostAttributes && appliedAttributes) {
            // 宿主只改动普通类时，保留此前由主题覆盖的预设和模式。
            if (current.presets.join(' ') !== appliedAttributes.presets.join(' ')) hostAttributes.presets = current.presets
            if (current.dark !== appliedAttributes.dark) hostAttributes.dark = current.dark
            if (current.mode !== appliedAttributes.mode) hostAttributes.mode = current.mode
        }

        for (const [name, property] of ownedVariables) {
            const currentValue = readInlineVariable(root, name)
            if (!sameInlineVariable(currentValue, property.applied)) {
                property.host = currentValue
            }
        }
    }

    function applyAttributes(root: HTMLElement, attributes: ThemeAttributes, current: ThemeAttributes) {
        for (const name of THEME_CLASSES) {
            const shouldApply = attributes.presets.includes(name)
            if (shouldApply === current.presets.includes(name)) continue
            if (shouldApply) root.classList.add(name)
            else root.classList.remove(name)
        }
        if (attributes.dark !== current.dark) root.classList.toggle('dark', attributes.dark)
        if (attributes.mode !== current.mode) {
            if (attributes.mode === null) root.removeAttribute(THEME_MODE_ATTRIBUTE)
            else root.setAttribute(THEME_MODE_ATTRIBUTE, attributes.mode)
        }
    }

    function writeInlineVariable(root: HTMLElement, name: string, value: string | null, priority?: string) {
        writingInlineVariable = true
        try {
            if (value === null) root.style.removeProperty(name)
            else if (priority) root.style.setProperty(name, value, priority)
            else root.style.setProperty(name, value)
        } finally {
            writingInlineVariable = false
        }
    }

    function restoreVariable(root: HTMLElement, name: `--${string}`, previous: InlineVariable) {
        writeInlineVariable(root, name, previous.value || null, previous.priority)
        ownedVariables.delete(name)
    }

    const owner: ThemeOwner = {
        apply(root) {
            const current = readThemeAttributes(root)
            if (!hostAttributes) {
                const declarations = { ...current }
                hostAttributes = declarations
                stopObservingDeclarations = observeHostDeclarations(root, name => {
                    if (name === 'class') {
                        const { presets, dark } = readThemeAttributes(root)
                        declarations.presets = presets
                        declarations.dark = dark
                    } else if (!writingInlineVariable) {
                        for (const [property, variable] of ownedVariables) {
                            variable.host = readInlineVariable(root, property)
                        }
                    }
                })
                const Observer = getMutationObserverCtor()
                if (Observer) {
                    observer = new Observer(() => owner.apply(root))
                    observer.observe(root, { attributeFilter: ['class', 'style', THEME_MODE_ATTRIBUTE] })
                }
            }

            captureHostUpdates(root, current)
            appliedAttributes = {
                presets: [getThemeClass(theme.value)],
                dark: resolvedColorMode.value === 'dark',
                mode: resolvedColorMode.value,
            }
            applyAttributes(root, appliedAttributes, current)

            for (const [name, previous] of ownedVariables) {
                if (!customVariables.has(name)) restoreVariable(root, name, previous.host)
            }
            for (const [name, value] of customVariables) {
                const inline = readInlineVariable(root, name)
                const previous = ownedVariables.get(name)
                if (!previous || previous.requested !== value || !sameInlineVariable(inline, previous.applied)) {
                    writeInlineVariable(root, name, value)
                    ownedVariables.set(name, {
                        host: previous?.host ?? inline,
                        applied: readInlineVariable(root, name),
                        requested: value,
                    })
                }
            }
            // 上面已读取最新宿主状态，丢弃本次同步产生的变更回执。
            observer?.takeRecords()
        },
        release(root) {
            if (!hostAttributes) return

            const current = readThemeAttributes(root)
            captureHostUpdates(root, current)
            observer?.disconnect()
            observer = undefined
            stopObservingDeclarations?.()
            stopObservingDeclarations = undefined
            applyAttributes(root, hostAttributes, current)
            for (const [name, previous] of ownedVariables) restoreVariable(root, name, previous.host)
            hostAttributes = undefined
            appliedAttributes = undefined
        },
    }

    function readTarget() {
        return (usesDocument ? getDocument()?.documentElement : unref(target)) ?? null
    }

    function syncTarget(next = readTarget()) {
        if (element !== next) {
            if (element) releaseTarget(element, owner)
            element = next
            if (element) takeTarget(element, owner)
        }
        if (element && targetOwners.get(element)?.at(-1) === owner) owner.apply(element)
    }

    function canApplyPreferences() {
        return hasDocument && isClient && fallbackScope?.active !== false &&
            (initialized || (usesDocument && initialization !== 'manual'))
    }

    function setTheme(name: ThemeName) {
        if (fallbackScope?.active === false) return
        theme.value = name
        explicitThemeSet = true
        if (canApplyPreferences()) {
            syncTarget()
            if (usesDocument) safeSetStorageItem(THEME_STORAGE_KEY, name)
        }
    }

    function applyColorMode(mode: ColorMode) {
        if (fallbackScope?.active === false) return
        colorMode.value = mode
        explicitColorModeSet = true
        if (canApplyPreferences()) {
            if (usesDocument) safeSetStorageItem(MODE_STORAGE_KEY, mode)
            syncTarget()
        }
    }

    function toggleColorMode() {
        applyColorMode(resolvedColorMode.value === 'light' ? 'dark' : 'light')
    }

    function setCustomVariable(name: `--${string}`, value: string) {
        if (!hasDocument || !isClient || fallbackScope?.active === false) return
        customVariables.set(name, value)
        if (canApplyPreferences()) syncTarget()
    }

    function removeCustomVariable(name: `--${string}`) {
        if (!hasDocument || !isClient || fallbackScope?.active === false) return
        if (usesDocument) customVariables.set(name, null)
        else customVariables.delete(name)
        if (canApplyPreferences()) syncTarget()
    }

    function onSystemDarkChange(event: MediaQueryListEvent) {
        if (!initialized) return
        isSystemDark.value = event.matches
        if (colorMode.value === 'system') syncTarget()
    }

    function initTheme() {
        if (!isClient || !hasDocument || initialized || fallbackScope?.active === false) return
        initialized = true

        mediaQuery = matchMedia('(prefers-color-scheme: dark)')
        if (mediaQuery) {
            isSystemDark.value = mediaQuery.matches
            mediaQuery.addEventListener('change', onSystemDarkChange)
        }

        if (!explicitThemeSet && !initialState && usesDocument) {
            const savedTheme = safeGetStorageItem(THEME_STORAGE_KEY)
            if (isValidTheme(savedTheme)) theme.value = savedTheme
        }

        if (!explicitColorModeSet && !initialState) {
            const savedMode = usesDocument ? safeGetStorageItem(MODE_STORAGE_KEY) : null
            colorMode.value = isValidColorMode(savedMode) ? savedMode : options?.defaultColorMode ?? 'system'
        }

        if (initialization === 'manual' && usesDocument) {
            if (explicitThemeSet) safeSetStorageItem(THEME_STORAGE_KEY, theme.value)
            if (explicitColorModeSet) safeSetStorageItem(MODE_STORAGE_KEY, colorMode.value)
        }

        syncTarget()
        if (!usesDocument) stopWatchingTarget = watch(readTarget, next => syncTarget(next), { flush: 'post' })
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
        stopWatchingTarget?.()
        stopWatchingTarget = undefined
        if (element) releaseTarget(element, owner)
        element = null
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

    if (isClient && getCurrentInstance() && options?.initialization !== 'manual') {
        onMounted(() => theme.initTheme())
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
