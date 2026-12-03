import {
    createVNode,
    render,
    ref,
    defineComponent,
    h,
    getCurrentInstance,
    inject,
    onErrorCaptured,
    onMounted,
    onUnmounted,
    provide,
    type App,
    type Component,
    type AppContext,
    type Ref,
} from 'vue'
import { canUseDocumentBody, getDocument } from './env'
import {
    DEFAULT_DIALOG_TRANSITION_MS,
    DEFAULT_OVERLAY_Z_INDEX,
    OVERLAY_Z_INDEX_STEP,
} from './defaults'
import { getGlobalAppContext, getRunningAppContext, mountAfterAppContext } from './app-context'
import {
    addActiveModalLayer,
    imperativeOverlayContextKey,
    nextModalLayerOrder,
    readHighestModalLayer,
} from './modal-layer-stack'
import { FALLBACK_LOCALE_INJECTION_KEY, LOCALE_INJECTION_KEY } from '../composables/useLocale'

interface OverlayHostOptions {
    /** 注入的 AppContext，默认继承应用运行上下文、当前组件实例或全局 AppContext */
    appContext?: AppContext
    /** 共享宿主可独立于提供注入上下文的应用存活。 */
    scope?: 'app' | 'global'
    /** 过渡离场动画持续时间（毫秒），用于守护自动物理 GC */
    transitionDuration?: number
    /** 自定义基准或指定 z-index（若不指定则按栈层级自动步进） */
    zIndex?: number
    /** 是否作为独占模态浮层参与全局层级栈调度（默认 true；通知架等常驻宿主可设为 false） */
    modal?: boolean
    /** 关闭时的回调（触发关闭动效时调用） */
    onClose?: () => void
    /** 完全销毁/GC 移除时的回调 */
    onDestroy?: () => void
}

interface OverlayOptionsWithDefaults<R> extends OverlayHostOptions {
    /** 无参关闭（含 SSR）及销毁的终态。 */
    defaultResults: { close: R; destroy: R }
    /** 客户端首次结算时调用。 */
    onSettle?: (result: R | undefined) => void
}

/** 使用结果类型参数时须同时提供关闭和销毁的默认值。 */
export type MountOverlayOptions<R = never> = [R] extends [never]
    ? OverlayHostOptions & { defaultResults?: undefined }
    : OverlayOptionsWithDefaults<R>

export interface OverlayInstanceHandle<R = unknown> {
    /** 触发受控关闭：置 open 为 false 播放离场动效并在动画结束后自动 GC */
    close: (result?: R) => void
    /** 强制物理销毁：立即卸载组件并从 DOM 移除容器 */
    destroy: (result?: R) => void
    /** 确定性终态 Promise，在弹层关闭或销毁时兑现 */
    promise: Promise<R>
}

export type OverlayPropsFactory<P extends object = Record<string, unknown>, R = unknown> = (context: {
    isOpen: Ref<boolean>
    zIndex: number
    close: (result?: R) => void
    destroy: (result?: R) => void
    resolve: (result: R) => void
}) => P

const activeOverlays = new Set<() => void>()
const overlayOwners = new WeakMap<App, { unmounted: boolean; overlays: Set<() => void> }>()

export function trackOverlayOwner(app: App) {
    const existing = overlayOwners.get(app)
    if (existing) return existing

    const lifetime = { unmounted: false, overlays: new Set<() => void>() }
    overlayOwners.set(app, lifetime)
    app.onUnmount(() => {
        lifetime.unmounted = true
        destroyOverlays(lifetime.overlays)
    })
    return lifetime
}

/**
 * 销毁当前所有活跃的命令式弹层容器（供测试沙箱 afterEach 或全局清理使用）
 */
export function destroyAllOverlays(): void {
    destroyOverlays(activeOverlays)
}

function destroyOverlays(overlays: Set<() => void>): void {
    const toDestroy = Array.from(overlays)
    overlays.clear()
    for (const destroyFn of toDestroy) {
        try {
            destroyFn()
        } catch {
            // 防御销毁步骤抛错
        }
    }
}

export function captureImperativeAppContext(): AppContext | undefined {
    const runningContext = getRunningAppContext()
    if (runningContext) return runningContext

    const appContext = getCurrentInstance()?.appContext
    if (!appContext) return

    const locale = inject(LOCALE_INJECTION_KEY, undefined)
    const fallbackLocale = inject(FALLBACK_LOCALE_INJECTION_KEY, undefined)
    const appProvides = appContext.provides
    if (locale === appProvides[LOCALE_INJECTION_KEY] &&
        fallbackLocale === appProvides[FALLBACK_LOCALE_INJECTION_KEY]) {
        return appContext
    }

    // 独立挂载的弹层以应用上下文作为注入起点，保留调用方继承的语言引用。
    const provides: AppContext['provides'] = Object.create(appProvides)
    provides[LOCALE_INJECTION_KEY] = locale
    provides[FALLBACK_LOCALE_INJECTION_KEY] = fallbackLocale
    return { ...appContext, provides }
}

/**
 * 全生命周期命令式弹层宿主控制器（Imperative Overlay Host）
 * 
 * 核心特性：
 * 1. 两阶段受控关闭（Two-Phase Controlled Closing）：Phase A 置 open 为 false 驱动 Leave 动画，
 *    Phase B 在动画窗口结束后执行 render(null) 与 DOM 节点 GC 清理，杜绝离场动效被提前切断。
 * 2. 模态栈与 Z-Index 调度：独占模态弹层按入栈顺序递增 z-index，非模态（通知架等）可声明 modal: false 隔离。
 * 3. 自动继承应用上下文和调用组件祖先提供的语言配置，可通过显式 appContext 覆盖。
 * 4. 确定性非拒绝 Promise 契约与 SSR 安全守卫。
 */
export function mountOverlay<P extends object = Record<string, unknown>, R = unknown>(
    component: Component,
    propsOrFactory: P | OverlayPropsFactory<P, R> | undefined,
    options: OverlayOptionsWithDefaults<R>,
): OverlayInstanceHandle<R>
export function mountOverlay<P extends object = Record<string, unknown>, R = unknown>(
    component: Component,
    propsOrFactory?: P | OverlayPropsFactory<P, R>,
    options?: MountOverlayOptions | OverlayOptionsWithDefaults<R>,
): OverlayInstanceHandle<R | undefined>
export function mountOverlay<P extends object = Record<string, unknown>, R = unknown>(
    component: Component,
    propsOrFactory?: P | OverlayPropsFactory<P, R>,
    options: MountOverlayOptions | OverlayOptionsWithDefaults<R> = {},
): OverlayInstanceHandle<R | undefined> {
    const { defaultResults } = options
    const defaultCloseResult = defaultResults?.close
    if (!canUseDocumentBody()) {
        return {
            close: () => {},
            destroy: () => {},
            promise: Promise.resolve(defaultCloseResult),
        }
    }

    const resolvedAppContext = options.appContext ?? captureImperativeAppContext() ?? getGlobalAppContext()
    const app = resolvedAppContext?.app
    const owner = app && options.scope !== 'global' ? trackOverlayOwner(app) : undefined
    if (owner?.unmounted) {
        return {
            close: () => {},
            destroy: () => {},
            promise: Promise.resolve(defaultResults?.destroy),
        }
    }

    const doc = getDocument()!
    const container = doc.createElement('div')
    const isOpen = ref(true)
    const invokingElement = doc.activeElement
    const order = nextModalLayerOrder()

    const isModal = options.modal ?? true
    const previousLayer = readHighestModalLayer(doc)
    const calculatedZIndex = options.zIndex ?? (previousLayer === null
        ? DEFAULT_OVERLAY_Z_INDEX
        : Math.max(DEFAULT_OVERLAY_Z_INDEX, previousLayer + OVERLAY_Z_INDEX_STEP))
    const releaseModalLayer = isModal
        ? addActiveModalLayer(doc, { readOrder: () => order, readZIndex: () => calculatedZIndex })
        : undefined

    let isResolved = false
    let isClosed = false
    let isDestroyed = false
    let isMounting = false
    let mountCompleted = false
    let unmountCompleted = false
    let mountFailure: { error: unknown } | undefined
    let destroyTimer: ReturnType<typeof setTimeout> | undefined

    let resolvePromise!: (val: R | undefined) => void
    let rejectPromise!: (err: unknown) => void

    const promise = new Promise<R | undefined>((resolve, reject) => {
        resolvePromise = (val) => {
            if (!isResolved) {
                isResolved = true
                resolve(val)
                if ('onSettle' in options) {
                    try {
                        options.onSettle?.(val)
                    } catch {
                        // 外部回调抛错时仍完成浮层的离场和清理。
                    }
                }
            }
        }
        rejectPromise = (err) => {
            if (!isResolved) {
                isResolved = true
                reject(err)
            }
        }
    })

    const handleClose = (result = defaultCloseResult): void => {
        if (isClosed || isDestroyed) return
        isClosed = true
        resolvePromise(result)
        isOpen.value = false

        releaseModalLayer?.()

        try {
            options.onClose?.()
        } catch {
            // 防御外部 onClose 抛错打断销毁流程
        }

        if (isDestroyed) return

        const transitionMs = container.parentNode ? options.transitionDuration ?? DEFAULT_DIALOG_TRANSITION_MS : 0
        if (transitionMs > 0) {
            destroyTimer = setTimeout(handleDestroy, transitionMs)
        } else {
            handleDestroy()
        }
    }

    const handleDestroy = (result = defaultResults?.destroy): void => {
        if (isDestroyed) return
        isDestroyed = true
        isClosed = true
        resolvePromise(result)

        if (destroyTimer) {
            clearTimeout(destroyTimer)
            destroyTimer = undefined
        }

        releaseModalLayer?.()
        activeOverlays.delete(handleDestroy)
        owner?.overlays.delete(handleDestroy)

        try {
            options.onDestroy?.()
        } catch {
            // 防御外部 onDestroy 抛错
        }

        if (!isMounting) unmount()
    }

    function unmount() {
        try {
            render(null, container)
        } catch (error) {
            if (!mountFailure) throw error
        } finally {
            container.remove()
        }
    }

    function failMount(error: unknown): unknown {
        mountFailure ??= { error }
        rejectPromise(mountFailure.error)
        void promise.catch(() => {})
        handleDestroy()
        return mountFailure.error
    }

    activeOverlays.add(handleDestroy)
    owner?.overlays.add(handleDestroy)

    const OverlayContent = () => {
        const context = {
            isOpen,
            zIndex: calculatedZIndex,
            close: handleClose,
            destroy: handleDestroy,
            resolve: resolvePromise,
        }

        const resolvedProps = typeof propsOrFactory === 'function'
            ? (propsOrFactory as OverlayPropsFactory<P, R>)(context)
            : {
                ...propsOrFactory,
                open: isOpen.value,
                'onUpdate:open': (val: boolean) => {
                    if (!val) handleClose()
                },
                zIndex: calculatedZIndex,
                onClose: () => handleClose(),
                onDestroy: () => handleDestroy(),
            }

        return h(component, resolvedProps)
    }
    const WrapperComponent = defineComponent({
        name: 'ImperativeOverlayWrapper',
        setup() {
            provide(imperativeOverlayContextKey, {
                anchor: invokingElement instanceof HTMLElement ? invokingElement : null,
                order,
            })
            onErrorCaptured((error) => {
                if (isDestroyed && mountFailure && !unmountCompleted) return false
                const config = resolvedAppContext?.config
                const throwsUnhandledError = import.meta.env.DEV || config?.throwUnhandledErrorInProduction
                if (mountCompleted || isDestroyed || config?.errorHandler || !throwsUnhandledError) return undefined
                mountFailure ??= { error }
                return false
            })
            onMounted(() => {
                mountCompleted = true
                // 外层生命周期队列可能在 render 返回后才执行浮层的挂载钩子。
                if (!isMounting && mountFailure) failMount(mountFailure.error)
            })
            onUnmounted(() => { unmountCompleted = true })
            return () => h(OverlayContent)
        },
    })

    const vnode = createVNode(WrapperComponent)
    if (resolvedAppContext) {
        vnode.appContext = resolvedAppContext
    }

    mountAfterAppContext(() => {
        if (isClosed) return
        try {
            isMounting = true
            doc.body!.appendChild(container)
            render(vnode, container)
            // 先让 Vue 退出组件的 setup，再传播首次渲染错误。
            if (mountFailure) throw mountFailure.error
        } catch (err) {
            throw failMount(err)
        } finally {
            isMounting = false
            if (isDestroyed) unmount()
        }
    })

    return {
        close: handleClose,
        destroy: handleDestroy,
        promise,
    }
}
