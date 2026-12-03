import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { createApp, createSSRApp, defineComponent, h, nextTick, shallowRef } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { BrutxUIPlugin } from '../plugin'
import { createTheme, provideTheme, useTheme, destroyFallback, THEME_KEY, type ThemeOptions, type ThemeSnapshot, type UseThemeReturn } from './useTheme'

describe('Theme App Initialization and Hydration', () => {
    let host: HTMLDivElement | null = null

    beforeEach(() => {
        destroyFallback()
        localStorage.clear()
        const root = document.documentElement
        Array.from(root.classList).forEach((cls) => {
            if (cls.startsWith('theme-') || cls === 'dark') {
                root.classList.remove(cls)
            }
        })
    })

    afterEach(() => {
        if (host && host.parentNode) {
            host.parentNode.removeChild(host)
            host = null
        }
        destroyFallback()
        localStorage.clear()
        const root = document.documentElement
        Array.from(root.classList).forEach((cls) => {
            if (cls.startsWith('theme-') || cls === 'dark') {
                root.classList.remove(cls)
            }
        })
    })

    it('restores preferences before mounting the client app and shares them with components', async () => {
        localStorage.setItem('brutx-theme', 'pastel')
        localStorage.setItem('brutx-color-mode', 'dark')

        let componentTheme!: UseThemeReturn
        const App = defineComponent({
            setup() {
                componentTheme = useTheme()
                return () => h('div', `${componentTheme.theme.value}/${componentTheme.resolvedColorMode.value}`)
            },
        })
        host = document.createElement('div')
        document.body.appendChild(host)

        const app = createApp(App)
        app.use(BrutxUIPlugin)
        app.runWithContext(() => useTheme().initTheme())
        const root = document.documentElement
        const rootClassesBeforeMount = Array.from(root.classList)

        app.mount(host)
        try {
            expect(rootClassesBeforeMount).toEqual(expect.arrayContaining(['theme-pastel', 'dark']))
            expect(app.runWithContext(() => useTheme())).toBe(componentTheme)
            expect(host.textContent).toBe('pastel/dark')

            componentTheme.applyColorMode('light')
            await nextTick()

            expect(host.textContent).toBe('pastel/light')
            expect(root.classList.contains('dark')).toBe(false)
            expect(localStorage.getItem('brutx-color-mode')).toBe('light')
        } finally {
            app.unmount()
        }
    })

    it('hydrates smoothly from server snapshot matching rendered HTML', async () => {
        const serverOptions = {
            initialState: {
                theme: 'pastel' as const,
                colorMode: 'dark' as const,
                resolvedColorMode: 'dark' as const,
            },
            initialization: 'manual' as const,
        }
        const serverTheme = createTheme(serverOptions)
        const serverSnapshot = serverTheme.getSnapshot()

        const Consumer = defineComponent({
            setup() {
                const theme = useTheme()
                return () => h('div', { id: 'theme-box', class: `theme-${theme.theme.value} ${theme.resolvedColorMode.value}` }, `Current: ${theme.theme.value}`)
            },
        })

        const ServerRoot = defineComponent({
            setup() {
                provideTheme(serverOptions)
                return () => h(Consumer)
            },
        })

        const serverApp = createSSRApp(ServerRoot)
        const serverHtml = await renderToString(serverApp)

        expect(serverHtml).toContain('Current: pastel')
        expect(serverHtml).toContain('theme-pastel dark')

        host = document.createElement('div')
        host.innerHTML = serverHtml
        document.body.appendChild(host)

        let clientTheme: UseThemeReturn | null = null
        const ClientConsumer = defineComponent({
            setup() {
                clientTheme = useTheme()
                return () => h('div', { id: 'theme-box', class: `theme-${clientTheme!.theme.value} ${clientTheme!.resolvedColorMode.value}` }, `Current: ${clientTheme!.theme.value}`)
            },
        })

        const ClientRoot = defineComponent({
            setup() {
                provideTheme({
                    initialState: serverSnapshot,
                    initialization: 'manual',
                })
                return () => h(ClientConsumer)
            },
        })

        const clientApp = createSSRApp(ClientRoot)
        clientApp.mount(host)
        await nextTick()

        expect(clientTheme).toBeDefined()
        expect(clientTheme!.theme.value).toBe('pastel')
        expect(clientTheme!.resolvedColorMode.value).toBe('dark')

        const box = host.querySelector('#theme-box')
        expect(box?.textContent).toBe('Current: pastel')
        expect(box?.classList.contains('theme-pastel')).toBe(true)
        expect(box?.classList.contains('dark')).toBe(true)

        clientApp.unmount()
    })

    it('preserves initial frame and snapshot even if localStorage contains conflicting preferences', async () => {
        localStorage.setItem('brutx-theme', 'mono')
        localStorage.setItem('brutx-color-mode', 'light')

        const serverSnapshot: ThemeSnapshot = {
            theme: 'warm',
            colorMode: 'dark',
            resolvedColorMode: 'dark',
        }

        const Consumer = defineComponent({
            setup() {
                const theme = useTheme()
                return () => h('div', { id: 'conflict-box' }, theme.theme.value)
            },
        })

        const ServerRoot = defineComponent({
            setup() {
                provideTheme({
                    initialState: serverSnapshot,
                    initialization: 'manual',
                })
                return () => h(Consumer)
            },
        })
        const serverHtml = await renderToString(createSSRApp(ServerRoot))

        host = document.createElement('div')
        host.innerHTML = serverHtml
        document.body.appendChild(host)

        let clientTheme: UseThemeReturn | null = null
        const ClientConsumer = defineComponent({
            setup() {
                clientTheme = useTheme()
                return () => h('div', { id: 'conflict-box' }, clientTheme!.theme.value)
            },
        })

        const ClientRoot = defineComponent({
            setup() {
                provideTheme({
                    initialState: serverSnapshot,
                    initialization: 'manual',
                })
                return () => h(ClientConsumer)
            },
        })

        const clientApp = createSSRApp(ClientRoot)
        clientApp.mount(host)
        await nextTick()

        expect(clientTheme!.theme.value).toBe('warm')
        expect(clientTheme!.colorMode.value).toBe('dark')
        expect(host.querySelector('#conflict-box')?.textContent).toBe('warm')

        clientTheme!.initTheme()
        expect(document.documentElement.classList.contains('theme-warm')).toBe(true)

        clientApp.unmount()
    })

    it('applies explicitly selected preferences only after manual initialization', async () => {
        let clientTheme!: UseThemeReturn
        const snapshot: ThemeSnapshot = {
            theme: 'pastel',
            colorMode: 'light',
            resolvedColorMode: 'light',
        }

        const root = document.documentElement
        root.classList.add('theme-pastel')
        localStorage.setItem('brutx-theme', 'warm')
        localStorage.setItem('brutx-color-mode', 'system')
        const readPreferences = () => ({
            pastel: root.classList.contains('theme-pastel'),
            mono: root.classList.contains('theme-mono'),
            dark: root.classList.contains('dark'),
            storedTheme: localStorage.getItem('brutx-theme'),
            storedMode: localStorage.getItem('brutx-color-mode'),
        })
        const beforeHydration = readPreferences()
        let duringHydration: ReturnType<typeof readPreferences> | undefined

        const buildApp = (onSetup?: (theme: UseThemeReturn) => void) => {
            const app = createSSRApp(defineComponent({
                setup() {
                    const theme = useTheme()
                    theme.setTheme('mono')
                    theme.toggleColorMode()
                    onSetup?.(theme)
                    return () => h('div', `${theme.theme.value}/${theme.resolvedColorMode.value}`)
                },
            }))
            const options: ThemeOptions = { initialState: snapshot, initialization: 'manual' }
            if (onSetup) {
                app.use(BrutxUIPlugin, { theme: options })
            } else {
                app.provide(THEME_KEY, createTheme(options))
            }
            return app
        }

        host = document.createElement('div')
        host.innerHTML = await renderToString(buildApp())
        expect(readPreferences()).toEqual(beforeHydration)
        const serverNode = host.firstChild
        document.body.appendChild(host)

        const clientApp = buildApp((theme) => {
            clientTheme = theme
            duringHydration = readPreferences()
        })
        clientApp.mount(host)
        await nextTick()

        expect(host.firstChild).toBe(serverNode)
        expect(host.textContent).toBe('mono/dark')
        expect(duringHydration).toEqual(beforeHydration)
        expect(readPreferences()).toEqual(beforeHydration)

        expect(clientApp.runWithContext(() => useTheme())).toBe(clientTheme)
        clientApp.runWithContext(() => useTheme().initTheme())
        expect(readPreferences()).toEqual({
            pastel: false,
            mono: true,
            dark: true,
            storedTheme: 'mono',
            storedMode: 'dark',
        })

        clientApp.unmount()
    })

    it('hydrates a targeted subtree and attaches its theme after manual initialization', async () => {
        const snapshot: ThemeSnapshot = { theme: 'classic', colorMode: 'light', resolvedColorMode: 'light' }
        const root = document.documentElement
        root.classList.add('theme-pastel', 'dark')
        localStorage.setItem('brutx-theme', 'warm')
        localStorage.setItem('brutx-color-mode', 'dark')
        const buildApp = () => {
            let localTheme!: UseThemeReturn
            const app = createSSRApp(defineComponent({
                setup() {
                    const target = shallowRef<HTMLElement | null>(null)
                    localTheme = provideTheme({ target, initialState: snapshot, initialization: 'manual' })
                    return () => h('section', {
                        ref: target,
                        class: `theme-${snapshot.theme}`,
                        'data-brutx-color-mode': snapshot.resolvedColorMode,
                    }, `${localTheme.theme.value}/${localTheme.resolvedColorMode.value}`)
                },
            }))
            return { app, getTheme: () => localTheme }
        }

        const server = buildApp()
        const ssr = await renderToString(server.app)
        expect(ssr).toContain('data-brutx-color-mode="light"')
        expect(ssr).toContain('classic/light')
        host = document.body.appendChild(document.createElement('div'))
        host.innerHTML = ssr
        const serverSection = host.firstElementChild!
        const client = buildApp()
        client.app.mount(host)
        try {
            expect(host.firstElementChild).toBe(serverSection)
            const theme = client.getTheme()
            expect(theme.getSnapshot()).toEqual(snapshot)
            theme.setTheme('mono')
            expect(serverSection.classList.contains('theme-classic')).toBe(true)
            theme.initTheme()
            expect(serverSection.classList.contains('theme-mono')).toBe(true)
            expect(serverSection.getAttribute('data-brutx-color-mode')).toBe('light')
            expect(theme.colorMode.value).toBe('light')
            expect(root.classList.contains('theme-pastel')).toBe(true)
            expect(root.classList.contains('dark')).toBe(true)
            expect(localStorage.getItem('brutx-theme')).toBe('warm')
            expect(localStorage.getItem('brutx-color-mode')).toBe('dark')
        } finally {
            client.app.unmount()
        }
        expect(serverSection.classList.contains('theme-classic')).toBe(true)
        expect(serverSection.classList.contains('theme-mono')).toBe(false)
    })

})
