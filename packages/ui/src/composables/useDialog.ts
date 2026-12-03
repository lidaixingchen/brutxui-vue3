import { ref, readonly, onUnmounted, getCurrentInstance, type Ref } from 'vue'
import { getRunningAppContext } from '@/lib/app-context'
import { captureImperativeAppContext } from '@/lib/render-imperative'
import {
    showDialog,
    type ShowDialogOptions,
    type DialogInstance,
    type DialogAction,
    type DialogResult,
} from '@/components/dialog/functional'

export type { ShowDialogOptions, DialogInstance, DialogAction, DialogResult }

export interface UseDialogReturn {
    show: <T = unknown>(options?: ShowDialogOptions<T>) => DialogInstance<T>
    open: <T = unknown>(options?: ShowDialogOptions<T>) => DialogInstance<T>
    close: (result?: DialogResult) => void
    isOpen: Readonly<Ref<boolean>>
}

/**
 * 组合式 Dialog 管理接口
 */
export function useDialog(): UseDialogReturn {
    const component = getRunningAppContext() ? null : getCurrentInstance()
    const instanceContext = captureImperativeAppContext()
    const isOpen = ref(false)
    let currentInstance: DialogInstance<unknown> | null = null
    let closeOnUnmount = false

    const show = <T = unknown>(options?: ShowDialogOptions<T>): DialogInstance<T> => {
        if (currentInstance) {
            currentInstance.close()
        }
        const appContext = options?.appContext ?? getRunningAppContext() ?? instanceContext
        let instance: DialogInstance<T>
        try {
            instance = showDialog<T>({ ...options, appContext })
        } catch (error) {
            // showDialog 同步抛错时恢复状态
            currentInstance = null
            isOpen.value = false
            throw error
        }
        currentInstance = instance as DialogInstance<unknown>
        closeOnUnmount = component !== null && appContext?.app === component.appContext.app
        isOpen.value = true
        const cleanup = () => {
            if (currentInstance === instance) {
                isOpen.value = false
                currentInstance = null
            }
        }
        instance.promise.then(cleanup, cleanup)
        return instance
    }

    const close = (result?: DialogResult): void => {
        if (currentInstance) {
            isOpen.value = false
            currentInstance.close(result)
        }
    }

    if (component) {
        onUnmounted(() => {
            if (closeOnUnmount) currentInstance?.close()
        })
    }

    return {
        show,
        open: show,
        close,
        isOpen: readonly(isOpen),
    }
}
