import { createApp, defineComponent, h, inject, nextTick, onMounted, onUnmounted, provide, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { showDialog } from '../components/dialog/functional'
import { showMessageBox } from '../components/message-box/functional'
import { destroyBrutxUI } from '../composables/destroyFallbacks'
import { useDialog } from '../composables/useDialog'
import { LOCALE_INJECTION_KEY, useLocale } from '../composables/useLocale'
import { useMessageBox } from '../composables/useMessageBox'
import { en } from '../locales/en'
import { zhCN } from '../locales/zh-CN'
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

    it('在 runWithContext 内直接调用或捕获组合式接口时跟随对应应用卸载', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const identity = Symbol('identity')
        const root = { render: () => null }
        const first = createApp(root).provide(identity, 'first').use(BrutxUIPlugin)
        const second = createApp(root).provide(identity, 'second').use(BrutxUIPlugin, { locale: en })
        first.mount(document.createElement('div'))
        second.mount(document.createElement('div'))
        const ReadIdentity = defineComponent(() => {
            const value = inject<string>(identity)
            return () => h('output', value)
        })

        try {
            const direct = first.runWithContext(() => showDialog({
                title: 'Direct', description: 'App context', content: ReadIdentity,
            }))
            const dialog = first.runWithContext(useDialog).show({
                title: 'Captured', description: 'App context', content: ReadIdentity,
            })
            const message = first.runWithContext(useMessageBox).show({ title: 'Captured message' })
            const otherMessage = first.runWithContext(() => showMessageBox({
                title: 'Explicit message', appContext: second._context,
            }))
            const other = first.runWithContext(() => showDialog({
                title: 'Explicit', description: 'App context', content: ReadIdentity, appContext: second._context,
            }))
            await vi.waitFor(() => {
                expect(Array.from(document.querySelectorAll('output'), element => element.textContent).sort()).toEqual([
                    'first', 'first', 'second',
                ])
                const explicitMessage = Array.from(document.querySelectorAll('[role="dialog"]'))
                    .find(element => element.textContent?.includes('Explicit message'))
                expect(explicitMessage?.textContent).toContain(en.messageBox.confirm)
            })

            first.unmount()
            for (const overlay of [direct, dialog, message]) {
                await expect(overlay.promise).resolves.toEqual({ action: 'destroy' })
            }
            expect(document.body.textContent).not.toContain('Captured message')
            expect(Array.from(document.querySelectorAll('output'), element => element.textContent)).toEqual(['second'])
            second.unmount()
            await expect(other.promise).resolves.toEqual({ action: 'destroy' })
            await expect(otherMessage.promise).resolves.toEqual({ action: 'destroy' })
            expect(document.querySelector('output')).toBeNull()
        } finally {
            if (getGlobalAppContext() === second._context) second.unmount()
            if (getGlobalAppContext() === first._context) first.unmount()
        }
    })

    it('在应用上下文回调中卸载时直接结算待挂载浮层', async () => {
        const app = createApp({ render: () => null }).use(BrutxUIPlugin)
        app.mount(document.createElement('div'))
        const render = vi.fn(() => h('output', 'Queued overlay'))
        const handle = app.runWithContext(() => {
            const dialog = showDialog({ title: 'Queued dialog', description: 'Unmount before render', content: render })
            app.unmount()
            return dialog
        })

        await expect(handle.promise).resolves.toEqual({ action: 'destroy' })
        expect(render).not.toHaveBeenCalled()
        expect(document.body.textContent).not.toContain('Queued dialog')
    })

    it('嵌套调用按显式上下文或当前应用归属，并保留浮层内部注入', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const identity = Symbol('identity')
        const innerIdentity = Symbol('overlay-provider')
        const second = createApp({ render: () => null }).provide(identity, 'B').use(BrutxUIPlugin)
        const Reader = defineComponent(() => {
            const owner = inject<string>(identity)
            const provided = inject<string>(innerIdentity)
            return () => h('output', [owner, provided].join('/'))
        })
        const Overlay = defineComponent(() => {
            provide(innerIdentity, 'overlay')
            return () => h(Reader)
        })
        const settlements: Array<Promise<unknown>> = []
        const Component = defineComponent(() => {
            const local = useDialog()
            settlements.push(second.runWithContext(() => {
                const handle = mountOverlay(Overlay, {}, { modal: false })
                settlements.push(first.runWithContext(() => mountOverlay(Overlay, {}, { modal: false })).promise)
                return handle
            }).promise)
            settlements.push(first.runWithContext(() =>
                mountOverlay(Overlay, {}, { appContext: second._context, modal: false })).promise)
            settlements.push(second.runWithContext(() => local.show({
                title: 'B through A composable', description: 'B owns this dialog', content: Overlay,
            })).promise)
            return () => null
        })
        const first = createApp(Component).provide(identity, 'A').use(BrutxUIPlugin)
        second.mount(document.createElement('div'))
        first.mount(document.createElement('div'))

        const values = () => Array.from(document.querySelectorAll('output'), element => element.textContent).sort()
        try {
            await vi.waitFor(() => expect(values()).toEqual(['A/overlay', 'B/overlay', 'B/overlay', 'B/overlay']))
            first.unmount()
            expect(values()).toEqual(['B/overlay', 'B/overlay', 'B/overlay'])
            expect(document.body.textContent).toContain('B through A composable')
        } finally {
            if (getGlobalAppContext() === first._context) first.unmount()
            second.unmount()
        }
        await expect(Promise.all(settlements)).resolves.toEqual([
            undefined, undefined, undefined, { action: 'destroy' },
        ])
        expect(values()).toEqual([])
    })

    it('最外层应用上下文返回前挂载，并同步结算回调内关闭或销毁的句柄', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const root = { render: () => null }
        const app = createApp(root).use(BrutxUIPlugin)
        const nested = createApp(root).use(BrutxUIPlugin)
        app.mount(document.createElement('div'))
        nested.mount(document.createElement('div'))
        const state = ref('initial')
        const factory = vi.fn(() => ({ value: state.value }))
        const Overlay = defineComponent({
            props: { value: { type: String, required: true } },
            setup: props => () => h('output', props.value),
        })
        const open = () => mountOverlay(Overlay, factory, {
            defaultResults: { close: 'closed', destroy: 'destroyed' }, modal: false,
        })

        try {
            const result = app.runWithContext(() => {
                const live = nested.runWithContext(open)
                const closed = open()
                const destroyed = open()
                closed.close()
                destroyed.destroy()
                expect(factory).not.toHaveBeenCalled()
                expect(document.querySelector('output')).toBeNull()
                state.value = 'at end of callback'
                return { live, closed, destroyed }
            })
            expect(document.querySelector('output')?.textContent).toBe('at end of callback')
            expect(factory).toHaveBeenCalledTimes(1)
            state.value = 'after return'
            await nextTick()
            expect(document.querySelector('output')?.textContent).toBe('after return')
            await expect(result.closed.promise).resolves.toBe('closed')
            await expect(result.destroyed.promise).resolves.toBe('destroyed')
            result.live.destroy()
            expect(document.querySelector('output')).toBeNull()
        } finally {
            nested.unmount()
            app.unmount()
        }
    })

    it('普通组件调用保留祖先语言，同应用 runWithContext 选择应用语言', async () => {
        const LocaleReader = defineComponent(() => {
            const { t } = useLocale()
            return () => h('output', t('messageBox.confirm'))
        })
        const Child = defineComponent(() => {
            mountOverlay(LocaleReader, {}, { modal: false })
            app.runWithContext(() => mountOverlay(LocaleReader, {}, { modal: false }))
            return () => null
        })
        const Parent = defineComponent(() => {
            provide(LOCALE_INJECTION_KEY, en)
            return () => h(Child)
        })
        const app = createApp(Parent).use(BrutxUIPlugin, { locale: zhCN })
        app.mount(document.createElement('div'))
        try {
            expect(Array.from(document.querySelectorAll('output'), element => element.textContent))
                .toEqual([en.messageBox.confirm, zhCN.messageBox.confirm])
        } finally {
            app.unmount()
        }
    })

    it('挂载失败仍刷新同栈浮层，并保留回调异常和后续调用', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const app = createApp({ render: () => null }).use(BrutxUIPlugin)
        app.mount(document.createElement('div'))
        const renderError = new Error('mount failure')
        const callbackError = new Error('callback failure')
        const onDestroy = vi.fn()
        const Broken = defineComponent(() => { throw renderError })
        const Working = defineComponent(() => () => h('output', 'mounted'))
        const options = { modal: false }
        try {
            let failed: ReturnType<typeof mountOverlay> | undefined
            expect(() => app.runWithContext(() => {
                failed = mountOverlay(Broken, {}, { ...options, onDestroy })
                mountOverlay(Working, {}, options)
            })).toThrow(renderError)
            await expect(failed?.promise).rejects.toBe(renderError)
            expect(onDestroy).toHaveBeenCalledOnce()
            expect(document.querySelectorAll('output')).toHaveLength(1)

            expect(() => app.runWithContext(() => {
                mountOverlay(Working, () => { throw renderError }, { ...options, onDestroy })
                mountOverlay(Working, {}, options)
                throw callbackError
            })).toThrow(callbackError)
            expect(onDestroy).toHaveBeenCalledTimes(2)
            expect(document.querySelectorAll('output')).toHaveLength(2)
            const last = app.runWithContext(() => mountOverlay(Working, {}, options))
            expect(document.querySelectorAll('output')).toHaveLength(3)
            last.destroy()
        } finally {
            app.unmount()
        }
        expect(document.querySelectorAll('output')).toHaveLength(0)
    })

    it('挂载与清理均抛错时保留首因并完成后继浮层的生命周期', async () => {
        const app = createApp({ render: () => null }).use(BrutxUIPlugin)
        app.config.throwUnhandledErrorInProduction = true
        app.mount(document.createElement('div'))
        const mountError = new Error('mount failure')
        const cleanupError = new Error('cleanup failure')
        const events: string[] = []
        const Broken = defineComponent(() => {
            onMounted(() => { throw mountError })
            onUnmounted(() => {
                events.push('broken unmounted')
                throw cleanupError
            })
            return () => h('output', 'broken')
        })
        const Healthy = defineComponent(() => {
            onMounted(() => events.push('healthy mounted'))
            onUnmounted(() => events.push('healthy unmounted'))
            return () => h('output', 'healthy')
        })
        const options = { modal: false }
        try {
            let broken: ReturnType<typeof mountOverlay> | undefined
            let healthy: ReturnType<typeof mountOverlay> | undefined
            expect(() => app.runWithContext(() => {
                broken = mountOverlay(Broken, {}, options)
                healthy = mountOverlay(Healthy, {}, options)
            })).toThrow(mountError)
            await expect(broken?.promise).rejects.toBe(mountError)
            expect(events).toEqual(['broken unmounted', 'healthy mounted'])
            expect(document.querySelector('output')?.textContent).toBe('healthy')
            healthy?.destroy()
            await expect(healthy?.promise).resolves.toBeUndefined()
            expect(events).toEqual(['broken unmounted', 'healthy mounted', 'healthy unmounted'])
        } finally {
            app.unmount()
        }
    })

    it('外层 mounted 推迟浮层挂载钩子时由句柄报告失败并清理', async () => {
        const mountError = new Error('deferred mounted failure')
        const cleanup = vi.fn()
        const Broken = defineComponent(() => {
            onMounted(() => { throw mountError })
            onUnmounted(cleanup)
            return () => h('output', 'broken')
        })
        let handle: ReturnType<typeof mountOverlay> | undefined
        const Root = defineComponent(() => {
            onMounted(() => {
                handle = app.runWithContext(() => mountOverlay(Broken, {}, { modal: false }))
                expect(document.querySelector('output')?.textContent).toBe('broken')
            })
            return () => null
        })
        const app = createApp(Root).use(BrutxUIPlugin)
        app.config.throwUnhandledErrorInProduction = true
        app.mount(document.createElement('div'))
        try {
            await expect(handle?.promise).rejects.toBe(mountError)
            await nextTick()
            expect(cleanup).toHaveBeenCalledOnce()
            expect(document.querySelector('output')).toBeNull()
        } finally {
            app.unmount()
        }
    })

    it('保留应用自定义错误处理器与正常的浮层结算', async () => {
        const app = createApp({ render: () => null }).use(BrutxUIPlugin)
        const errorHandler = vi.fn()
        app.config.errorHandler = errorHandler
        app.mount(document.createElement('div'))
        const mountError = new Error('mount handled by the app')
        const cleanupError = new Error('cleanup handled by the app')
        const Consumer = defineComponent(() => {
            onMounted(() => { throw mountError })
            onUnmounted(() => { throw cleanupError })
            return () => h('output', 'consumer')
        })
        try {
            const handle = app.runWithContext(() => mountOverlay(Consumer, {}, { modal: false }))
            expect(document.querySelector('output')?.textContent).toBe('consumer')
            handle.destroy()
            await expect(handle.promise).resolves.toBeUndefined()
            expect(errorHandler.mock.calls.map(([error]) => error)).toEqual([mountError, cleanupError])
            expect(document.querySelector('output')).toBeNull()
        } finally {
            app.unmount()
        }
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
            expect(getGlobalAppContext()).toBe(latest._context)
            await vi.waitFor(() => expect(document.body.textContent).toContain('Latest app message box'))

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
