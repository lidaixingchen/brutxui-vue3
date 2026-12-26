import type { InjectionKey } from 'vue'
import type { injectDialogRootContext } from 'reka-ui'

/** 同一根组件内由面板统一管理初始焦点。独立组合 Reka 面板时仍由原语管理。 */
export const alertDialogPanelKey: InjectionKey<ReturnType<typeof injectDialogRootContext>> = Symbol('alert-dialog-panel')
