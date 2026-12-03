import type { App, AppContext } from 'vue'
import { isClient } from './env'

interface AppContextRun {
    appContext: AppContext
    pendingMounts: Array<() => void>
}

const installedApps = new Set<App>()
let globalApp: App | undefined
let currentRun: AppContextRun | undefined

export function trackAppContextRuns(app: App): void {
    const runWithContext = app.runWithContext.bind(app)
    app.runWithContext = (fn) => {
        const parent = currentRun
        const pendingMounts = parent?.pendingMounts ?? []
        currentRun = { appContext: app._context, pendingMounts }
        let callbackCompleted = false
        try {
            const result = runWithContext(fn)
            callbackCompleted = true
            return result
        } finally {
            currentRun = parent
            // Vue 优先读取 runWithContext 的注入，在最外层恢复后渲染浮层的组件树。
            if (!parent) flushMounts(pendingMounts, callbackCompleted)
        }
    }
}

function flushMounts(pendingMounts: Array<() => void>, callbackCompleted: boolean): void {
    let firstFailure: { error: unknown } | undefined
    for (const mount of pendingMounts) {
        try {
            mount()
        } catch (error) {
            firstFailure ??= { error }
        }
    }
    if (callbackCompleted && firstFailure) throw firstFailure.error
}

export function getRunningAppContext(): AppContext | undefined {
    return currentRun?.appContext
}

export function mountAfterAppContext(mount: () => void): void {
    if (currentRun) currentRun.pendingMounts.push(mount)
    else mount()
}

export function setGlobalApp(app: App): void {
    if (!isClient) return
    if (globalApp && globalApp !== app) {
        console.warn('[BrutxUI] 检测到多个 App 安装 BrutxUIPlugin，最近安装的 App 将作为命令式 API 的默认应用。')
    }
    installedApps.delete(app)
    installedApps.add(app)
    globalApp = app
    app.onUnmount(() => {
        installedApps.delete(app)
        if (globalApp === app) {
            globalApp = Array.from(installedApps).at(-1)
        }
    })
}

export function getGlobalAppContext(): AppContext | null {
    return isClient ? globalApp?._context ?? null : null
}

