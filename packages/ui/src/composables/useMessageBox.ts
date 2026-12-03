import { getRunningAppContext } from '@/lib/app-context'
import { captureImperativeAppContext } from '@/lib/render-imperative'
import {
    showMessageBox,
    showConfirm,
    showAlert,
    showPrompt,
    type MessageBoxOptions,
    type MessageBoxResult,
    type MessageBoxInstance,
} from '@/components/message-box/functional'

export type { MessageBoxOptions, MessageBoxResult, MessageBoxInstance }

export interface UseMessageBoxReturn {
    show: (options?: MessageBoxOptions) => MessageBoxInstance
    confirm: (optionsOrMessage: string | MessageBoxOptions, options?: MessageBoxOptions) => Promise<boolean>
    alert: (optionsOrMessage: string | MessageBoxOptions, options?: MessageBoxOptions) => Promise<void>
    prompt: (optionsOrMessage: string | MessageBoxOptions, options?: MessageBoxOptions) => Promise<MessageBoxResult>
}

/**
 * 组合式 MessageBox 接口
 */
export function useMessageBox(): UseMessageBoxReturn {
    const instanceContext = captureImperativeAppContext()

    const mergeOptions = (opts?: MessageBoxOptions, defaults?: MessageBoxOptions): MessageBoxOptions => {
        return {
            ...defaults,
            ...opts,
            appContext: opts?.appContext ?? defaults?.appContext ?? getRunningAppContext() ?? instanceContext,
        }
    }

    const show = (options?: MessageBoxOptions): MessageBoxInstance => {
        return showMessageBox(mergeOptions(options))
    }

    const confirm = (optionsOrMessage: string | MessageBoxOptions, options?: MessageBoxOptions): Promise<boolean> => {
        return typeof optionsOrMessage === 'string'
            ? showConfirm(optionsOrMessage, mergeOptions(options))
            : showConfirm(mergeOptions(optionsOrMessage, options))
    }

    const alert = (optionsOrMessage: string | MessageBoxOptions, options?: MessageBoxOptions): Promise<void> => {
        return typeof optionsOrMessage === 'string'
            ? showAlert(optionsOrMessage, mergeOptions(options))
            : showAlert(mergeOptions(optionsOrMessage, options))
    }

    const prompt = (optionsOrMessage: string | MessageBoxOptions, options?: MessageBoxOptions): Promise<MessageBoxResult> => {
        return typeof optionsOrMessage === 'string'
            ? showPrompt(optionsOrMessage, mergeOptions(options))
            : showPrompt(mergeOptions(optionsOrMessage, options))
    }

    return {
        show,
        confirm,
        alert,
        prompt,
    }
}
