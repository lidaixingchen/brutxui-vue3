import type { App, MaybeRef } from 'vue'
import type { Locale } from './locales/types'
import { LOCALE_INJECTION_KEY } from './composables/useLocale'
import { zhCN } from './locales/zh-CN'
import { vLoading } from './directives/loading'
import { isClient } from './lib/env'
import { setGlobalApp, trackAppContextRuns } from './lib/app-context'
import { trackOverlayOwner } from './lib/render-imperative'
export { getGlobalAppContext } from './lib/app-context'
import { installToast } from './composables/useToast'
import { createTheme, THEME_KEY, type ThemeOptions } from './composables/useTheme'

export interface BrutxUIPluginOptions {
    locale?: MaybeRef<Locale>
    toast?: { grouping?: boolean }
    theme?: ThemeOptions
}

export const BrutxUIPlugin = {
    install(app: App, options: BrutxUIPluginOptions = {}) {
        setGlobalApp(app)

        const locale = options.locale ?? zhCN
        app.provide(LOCALE_INJECTION_KEY, locale)

        installToast(app, options.toast)

        const theme = createTheme(options.theme)
        app.provide(THEME_KEY, theme)

        if (isClient) {
            trackAppContextRuns(app)
            trackOverlayOwner(app)
            app.onUnmount(theme.destroy)
            if (options.theme && options.theme.initialization !== 'manual') {
                const mount = app.mount.bind(app)
                app.mount = (...args) => {
                    const instance = mount(...args)
                    if (instance) theme.initTheme()
                    return instance
                }
            }
        }

        app.directive('loading', vLoading)
    },
}
