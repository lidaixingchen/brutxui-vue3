import { createApp, defineComponent, h, inject, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { showDialog } from '../components/dialog/functional'
import { showMessageBox } from '../components/message-box/functional'
import { destroyBrutxUI } from '../composables/destroyFallbacks'
import { BrutxUIPlugin } from '../plugin'
import { getGlobalAppContext, setGlobalApp } from './app-context'
import { mountOverlay } from './render-imperative'

afterEach(() => {
    destroyBrutxUI()
    vi.restoreAllMocks()
})

describe('应用上下文归属', () => {
    it('提供当前应用上下文并在应用卸载时释放', () => {
        const app = createApp({ render: () => null })
        const key = Symbol('consumer-context')
        const value = { locale: 'zh-CN' }
        app.provide(key, value)
        app.mount(document.createElement('div'))
        setGlobalApp(app)
        expect(getGlobalAppContext()?.provides[key]).toBe(value)
        app.unmount()
        expect(getGlobalAppContext()).toBeNull()
    })

    it('较早应用卸载不清理当前应用上下文', () => {
        const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const first = createApp({ render: () => null })
        const second = createApp({ render: () => null })
        first.mount(document.createElement('div'))
        second.mount(document.createElement('div'))
        setGlobalApp(first)
        setGlobalApp(second)
        const current = getGlobalAppContext()
        first.unmount()
        expect(getGlobalAppContext()).toBe(current)
        second.unmount()
        expect(getGlobalAppContext()).toBeNull()
        warning.mockRestore()
    })

    it('卸载最近安装的应用时销毁其浮层并恢复存活应用的上下文', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const root = { render: () => null }
        const injectionKey = Symbol('app-provide')
        const earlier = createApp(root).provide(injectionKey, 'earlier').use(BrutxUIPlugin)
        const latest = createApp(root).provide(injectionKey, 'latest').use(BrutxUIPlugin)
        earlier.mount(document.createElement('div'))
        latest.mount(document.createElement('div'))

        const explicit = showDialog({
            title: 'Earlier app dialog',
            description: 'Explicit owner',
            appContext: earlier._context,
        })
        const implicit = showMessageBox({ title: 'Latest app message box', message: 'Implicit owner' })

        try {
            await nextTick()
            expect(getGlobalAppContext()).toBe(latest._context)
            expect(document.body.textContent).toContain('Latest app message box')

            latest.unmount()
            await expect(implicit.promise).resolves.toEqual({ action: 'destroy' })
            expect(document.body.textContent).not.toContain('Latest app message box')
            expect(document.body.textContent).toContain('Earlier app dialog')
            expect(getGlobalAppContext()).toBe(earlier._context)

            const Probe = defineComponent(() => {
                const appName = inject<string>(injectionKey, 'missing')
                return () => h('output', appName)
            })
            const fallback = mountOverlay(Probe)
            expect(document.querySelector('output')?.textContent).toBe('earlier')

            const disposed = showMessageBox({ appContext: latest._context, title: 'Disposed owner' })
            await expect(disposed.promise).resolves.toEqual({ action: 'destroy' })
            expect(document.body.textContent).not.toContain('Disposed owner')

            destroyBrutxUI()
            await expect(explicit.promise).resolves.toEqual({ action: 'destroy' })
            await expect(fallback.promise).resolves.toBeUndefined()
            await nextTick()
            expect(document.body.textContent).not.toContain('Earlier app dialog')
            expect(document.querySelector('output')).toBeNull()
            expect(getGlobalAppContext()).toBe(earlier._context)
        } finally {
            if (getGlobalAppContext() === latest._context) latest.unmount()
            earlier.unmount()
        }
        expect(getGlobalAppContext()).toBeNull()
    })
})
