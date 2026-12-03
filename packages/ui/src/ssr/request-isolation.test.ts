import { describe, it, expect, expectTypeOf } from 'vitest'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { useToast, provideToast, createToast } from '../composables/useToast'
import { useTheme, provideTheme, createTheme } from '../composables/useTheme'
import { useMessage } from '../composables/useMessage'
import { showDialog, type DialogResult } from '../components/dialog/functional'
import { showMessageBox, type MessageBoxResult } from '../components/message-box/functional'
import { mountOverlay, type MountOverlayOptions } from '../lib/render-imperative'
import { BrutxUIPlugin, getGlobalAppContext } from '../plugin'
import { renderToStringChecked, withSsrDiagnostics } from '../test/ssr-render'

describe('SSR Request Isolation & Context Guards', () => {
    it('sequential SSR requests must not leak toast state across applications', async () => {
        const AppA = defineComponent({
            setup() {
                const toast = useToast()
                toast.addToast({ title: 'Request-A-Token' })
                return () => h('div', { class: 'app-a' }, toast.toasts.value.map(t => t.title).join(','))
            },
        })

        const AppB = defineComponent({
            setup() {
                const toast = useToast()
                return () => h('div', { class: 'app-b' }, toast.toasts.value.map(t => t.title).join(',') || 'empty')
            },
        })

        const appA = createSSRApp(AppA)
        const htmlA = await renderToStringChecked(appA)
        expect(htmlA).toContain('Request-A-Token')

        const appB = createSSRApp(AppB)
        const htmlB = await renderToStringChecked(appB)
        expect(htmlB).not.toContain('Request-A-Token')
        expect(htmlB).toContain('empty')
    })

    it('concurrent interleaved SSR requests must isolate state without cross-talk', async () => {
        let releaseBarrierA: () => void
        const barrierA = new Promise<void>((resolve) => {
            releaseBarrierA = resolve
        })

        const AppA = defineComponent({
            async setup() {
                const toast = useToast()
                toast.addToast({ title: 'Concurrent-A' })
                await barrierA
                return () => h('div', { id: 'a' }, toast.toasts.value.map(t => t.title).join(','))
            },
        })

        const AppB = defineComponent({
            setup() {
                const toast = useToast()
                toast.addToast({ title: 'Concurrent-B' })
                return () => h('div', { id: 'b' }, toast.toasts.value.map(t => t.title).join(','))
            },
        })

        const appA = createSSRApp(AppA)
        const appB = createSSRApp(AppB)

        const htmlA = await withSsrDiagnostics([appA, appB], async () => {
            const promiseA = renderToString(appA)
            const htmlB = await renderToString(appB)
            expect(htmlB).toContain('Concurrent-B')
            expect(htmlB).not.toContain('Concurrent-A')

            releaseBarrierA!()
            const htmlA = await promiseA
            return htmlA
        })

        expect(htmlA).toContain('Concurrent-A')
        expect(htmlA).not.toContain('Concurrent-B')
    })

    it('sibling components in the same request must share the default owner instance', async () => {
        const Writer = defineComponent({
            setup() {
                const toast = useToast()
                toast.addToast({ title: 'Shared-Sibling' })
                return () => h('span', 'writer')
            },
        })

        const Reader = defineComponent({
            setup() {
                const toast = useToast()
                return () => h('span', { class: 'reader' }, toast.toasts.value.map(t => t.title).join(','))
            },
        })

        const App = defineComponent({
            setup() {
                return () => h('div', [h(Writer), h(Reader)])
            },
        })

        const app = createSSRApp(App)
        const html = await renderToStringChecked(app)
        expect(html).toContain('Shared-Sibling')
    })

    it('calling useToast outside of Vue setup or inject context in SSR must throw diagnostic error', () => {
        expect(() => {
            useToast()
        }).toThrow(/\[BrutxUI\] \[ERR_SSR_MISSING_CONTEXT\]/)
    })

    it('calling useTheme outside of Vue setup or inject context in SSR must throw diagnostic error', () => {
        expect(() => {
            useTheme()
        }).toThrow(/\[BrutxUI\] \[ERR_SSR_MISSING_CONTEXT\]/)
    })

    it('explicit factory functions createToast and createTheme can be called without context on server', () => {
        const toast = createToast()
        expect(toast.toasts.value).toEqual([])
        toast.addToast({ title: 'explicit' })
        expect(toast.toasts.value).toHaveLength(1)

        const theme = createTheme()
        expect(theme.theme.value).toBe('classic')
        theme.setTheme('mono')
        expect(theme.theme.value).toBe('mono')
    })

    it('sequential SSR requests must isolate theme state between independent apps', async () => {
        const AppA = defineComponent({
            setup() {
                const { theme, setTheme } = useTheme()
                setTheme('mono')
                return () => h('div', { class: 'theme' }, theme.value)
            },
        })

        const AppB = defineComponent({
            setup() {
                const { theme } = useTheme()
                return () => h('div', { class: 'theme' }, theme.value)
            },
        })

        const appA = createSSRApp(AppA)
        const htmlA = await renderToStringChecked(appA)
        expect(htmlA).toContain('mono')

        const appB = createSSRApp(AppB)
        const htmlB = await renderToStringChecked(appB)
        expect(htmlB).toContain('classic')
        expect(htmlB).not.toContain('mono')
    })

    it('local provider takes precedence over application default instance in SSR', async () => {
        const ChildWithOverride = defineComponent({
            setup() {
                const localToast = provideToast()
                localToast.addToast({ title: 'Local-Override' })
                return () => h('div', { class: 'local' }, localToast.toasts.value.map(t => t.title).join(','))
            },
        })

        const RootReader = defineComponent({
            setup() {
                const toast = useToast()
                return () => h('div', { class: 'root' }, toast.toasts.value.map(t => t.title).join(',') || 'empty-root')
            },
        })

        const App = defineComponent({
            setup() {
                return () => h('div', [h(ChildWithOverride), h(RootReader)])
            },
        })

        const app = createSSRApp(App)
        const html = await renderToStringChecked(app)
        expect(html).toContain('Local-Override')
        expect(html).toContain('empty-root')
    })

    it('BrutxUIPlugin provides scoped per-app instances and avoids global server leak', async () => {
        const App = defineComponent({
            setup() {
                const toast = useToast()
                toast.addToast({ title: 'Plugin-Toast' })
                const { theme } = useTheme()
                return () => h('div', `${toast.toasts.value[0]?.title}-${theme.value}`)
            },
        })

        const app1 = createSSRApp(App)
        app1.use(BrutxUIPlugin, { theme: { defaultTheme: 'pastel' } })
        const html1 = await renderToStringChecked(app1)
        expect(html1).toContain('Plugin-Toast-pastel')

        // Server guard: globalAppContext must remain null in SSR
        expect(getGlobalAppContext()).toBeNull()

        // runWithContext can retrieve the plugin provided instance synchronously
        const retrievedToast = app1.runWithContext(() => useToast())
        expect(retrievedToast.toasts.value[0]?.title).toBe('Plugin-Toast')
    })

    it('ThemeSnapshot and manual mode provide deterministic initial state in SSR', async () => {
        const theme = createTheme({
            initialState: {
                theme: 'pastel',
                colorMode: 'dark',
                resolvedColorMode: 'dark',
            },
            initialization: 'manual',
        })

        const snapshot = theme.getSnapshot()
        expect(snapshot).toEqual({
            theme: 'pastel',
            colorMode: 'dark',
            resolvedColorMode: 'dark',
        })

        const Child = defineComponent({
            setup() {
                const { theme: currentTheme, resolvedColorMode } = useTheme()
                return () => h('div', `${currentTheme.value}:${resolvedColorMode.value}`)
            },
        })

        const App = defineComponent({
            setup() {
                const local = provideTheme({
                    target: null,
                    initialState: snapshot,
                    initialization: 'manual',
                })
                local.initTheme()
                return () => h('section', {
                    class: `theme-${local.theme.value}`,
                    'data-brutx-color-mode': local.resolvedColorMode.value,
                }, [h(Child)])
            },
        })

        const app = createSSRApp(App)
        const html = await renderToStringChecked(app)
        expect(html).toContain('<section class="theme-pastel" data-brutx-color-mode="dark"><div>pastel:dark</div></section>')
    })

    it('useMessage and mountOverlay are inert in SSR without side effects', async () => {
        const App = defineComponent({
            setup() {
                const msg = useMessage()
                const close = msg.info('hello')
                close()

                const overlay = mountOverlay(defineComponent({ render: () => h('div', 'overlay') }))
                overlay.close()

                return () => h('div', 'rendered')
            },
        })

        const app = createSSRApp(App)
        const html = await renderToStringChecked(app)
        expect(html).toContain('rendered')
    })

    it('resolves the overlay, Dialog and MessageBox SSR results', async () => {
        const Modal = defineComponent({ render: () => h('div', 'overlay') })
        const props = { title: 'SSR Modal' }
        const sharedOptions: MountOverlayOptions = { modal: false }
        const typedOptions: MountOverlayOptions<string> = {
            ...sharedOptions,
            defaultResults: { close: 'closed', destroy: 'destroyed' },
        }
        const overlay = mountOverlay<typeof props, string>(Modal, props, sharedOptions)
        const typedOverlay = mountOverlay(Modal, props, typedOptions)
        const dialog = showDialog()
        const messageBox = showMessageBox()

        expectTypeOf(overlay.promise).toEqualTypeOf<Promise<string | undefined>>()
        expectTypeOf(typedOverlay.promise).toEqualTypeOf<Promise<string>>()
        expectTypeOf(dialog.promise).toEqualTypeOf<Promise<DialogResult | undefined>>()
        expectTypeOf(messageBox.promise).toEqualTypeOf<Promise<MessageBoxResult>>()
        await expect(overlay.promise).resolves.toBeUndefined()
        await expect(typedOverlay.promise).resolves.toBe('closed')
        await expect(dialog.promise).resolves.toBeUndefined()
        await expect(messageBox.promise).resolves.toEqual({ action: 'cancel' })
    })
})
