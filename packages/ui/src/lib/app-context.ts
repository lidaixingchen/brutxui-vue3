import type { App, AppContext } from 'vue'
import { isClient } from './env'

const installedApps = new Set<App>()
let globalApp: App | undefined

export function setGlobalApp(app: App): void {
    if (!isClient) return
    if (globalApp && globalApp !== app) {
        console.warn('[BrutxUI] 检测到重复安装 BrutxUIPlugin，命令式 API 将绑定到最新的 App 实例。')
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
    if (!isClient || !globalApp) return null
    const ctx = (globalApp as unknown as { _context?: unknown })._context
    return typeof ctx === 'object' && ctx !== null ? (ctx as AppContext) : null
}

