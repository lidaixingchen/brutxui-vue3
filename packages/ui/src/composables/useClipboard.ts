import { computed, getCurrentInstance, getCurrentScope, onMounted, onScopeDispose, readonly, ref, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { getNavigator } from '../lib/env'

export const DEFAULT_COPIED_DURATION = 2000
export const MIN_COPIED_DURATION = 100

type ClipboardFeedback = 'idle' | 'copied' | 'failed'

export interface UseClipboardReturn {
    copy: (text: string) => Promise<boolean>
    state: Readonly<Ref<ClipboardFeedback>>
    copied: Readonly<Ref<boolean>>
    /** 组件挂载后反映浏览器写入能力，组件外调用时立即检测。 */
    isSupported: Readonly<Ref<boolean>>
}

export function useClipboard(
    options: { duration?: MaybeRefOrGetter<number> } = {},
): UseClipboardReturn {
    const state = ref<ClipboardFeedback>('idle')
    const isSupported = ref(false)

    function detectSupport() {
        isSupported.value = !!getNavigator()?.clipboard?.writeText
    }

    // 组件首帧沿用服务端的禁用状态，挂载后再按浏览器能力更新按钮。
    if (getCurrentInstance()) onMounted(detectSupport)
    else detectSupport()

    let timeoutId: ReturnType<typeof setTimeout> | undefined
    let latestAttempt = 0
    let disposed = false

    function clearFeedback() {
        clearTimeout(timeoutId)
        timeoutId = undefined
        state.value = 'idle'
    }

    if (getCurrentScope()) {
        onScopeDispose(() => {
            disposed = true
            clearFeedback()
        })
    }

    async function copy(text: string) {
        const attempt = ++latestAttempt
        clearFeedback()

        const browserNavigator = getNavigator()
        if (!browserNavigator) return false

        const clipboard = browserNavigator.clipboard
        const writeText = clipboard?.writeText
        if (!disposed) isSupported.value = !!writeText

        let succeeded = false
        if (writeText) {
            try {
                await writeText.call(clipboard, text)
                succeeded = true
            } catch (err) {
                console.error('Failed to copy text: ', err)
            }
        }

        if (!disposed && attempt === latestAttempt) {
            const duration = Math.max(toValue(options.duration) ?? DEFAULT_COPIED_DURATION, MIN_COPIED_DURATION)
            timeoutId = setTimeout(clearFeedback, duration)
            state.value = succeeded ? 'copied' : 'failed'
        }
        return succeeded
    }

    return {
        copy,
        state: readonly(state),
        copied: computed(() => state.value === 'copied'),
        isSupported: readonly(isSupported),
    }
}
