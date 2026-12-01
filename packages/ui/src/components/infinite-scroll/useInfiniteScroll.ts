import { computed, ref, shallowRef, readonly, onMounted, onUnmounted, watch, type Ref } from 'vue'
import { hasIntersectionObserver, getIntersectionObserverCtor } from '@/lib/env'

export interface UseInfiniteScrollOptions {
    /** 触发距离阈值 (px) */
    distance?: number
    /** 防抖延迟 (ms) */
    delay?: number
    /** 是否禁用 */
    disabled?: boolean
    /** 是否立即检查 */
    immediate?: boolean
    /** 加载回调。同步或异步错误会记录，当前请求失败时释放加载锁。 */
    onLoad: () => void | Promise<void>
}

const DEFAULT_DISTANCE = 100
const DEFAULT_DELAY = 200

export function useInfiniteScroll(
    targetRef: Ref<HTMLElement | null>,
    options: UseInfiniteScrollOptions
): { isLoading: Readonly<Ref<boolean>>; resetLoading: () => void } {
    const getDistance = (): number => options.distance ?? DEFAULT_DISTANCE
    const getDelay = (): number => options.delay ?? DEFAULT_DELAY
    const getDisabled = (): boolean => options.disabled ?? false
    const getImmediate = (): boolean => options.immediate ?? true

    const activeLoad = shallowRef<{ target: HTMLElement | null }>()
    const isLoading = computed(() => activeLoad.value !== undefined)
    const refreshCount = ref(0)
    let pendingLoad: { timer: ReturnType<typeof setTimeout>; source: 'mount' | 'target' } | undefined

    function shouldLoad(): boolean {
        return !getDisabled() && !isLoading.value
    }

    function clearPendingLoad() {
        if (!pendingLoad) return
        clearTimeout(pendingLoad.timer)
        pendingLoad = undefined
    }

    function triggerLoad(source: 'mount' | 'target') {
        if (!shouldLoad() || pendingLoad?.source === 'mount') return

        clearPendingLoad()
        const timer = setTimeout(async () => {
            pendingLoad = undefined
            if (!shouldLoad()) return

            const load = { target: targetRef.value }
            activeLoad.value = load
            try {
                await options.onLoad()
            } catch (error) {
                if (activeLoad.value === load) {
                    activeLoad.value = undefined
                    const target = targetRef.value
                    if (target && target !== load.target && !getDisabled() && hasIntersectionObserver) {
                        // 新目标的初次相交报告可能出现在旧请求锁定期间。
                        refreshCount.value++
                    }
                }
                console.error('[useInfiniteScroll] onLoad 执行失败:', error)
            }
        }, getDelay())
        pendingLoad = { timer, source }
        return pendingLoad
    }

    function resetLoading() {
        activeLoad.value = undefined
        clearPendingLoad()
        if (targetRef.value && !getDisabled()) {
            // 新观察器会重新报告当前相交状态，并隔离复位前已排队的记录。
            refreshCount.value++
        }
    }

    onMounted(() => {
        const Ctor = hasIntersectionObserver ? getIntersectionObserverCtor() : undefined
        watch(
            [targetRef, getDisabled, () => Ctor ? getDistance() : DEFAULT_DISTANCE, refreshCount],
            ([target, disabled, distance, refresh], [oldTarget, wasDisabled, , previousRefresh], onCleanup) => {
                if (disabled) {
                    clearPendingLoad()
                    return
                }
                if (wasDisabled) activeLoad.value = undefined
                if (!target) return

                let targetLoad: ReturnType<typeof triggerLoad>
                onCleanup(() => {
                    // 仅清除当前观察目标排队的加载，挂载时发起的加载独立处理。
                    if (targetLoad === pendingLoad) clearPendingLoad()
                })

                if (!Ctor) {
                    const resetRequested = previousRefresh !== undefined && refresh !== previousRefresh
                    if (resetRequested || (getImmediate() && (oldTarget === null || wasDisabled))) {
                        targetLoad = triggerLoad('target')
                    }
                    return
                }

                let active = true
                const observer = new Ctor(
                    (entries) => {
                        if (!active || targetRef.value !== target || refreshCount.value !== refresh) return
                        if (entries.some(entry => entry.target === target && entry.isIntersecting)) {
                            targetLoad = triggerLoad('target')
                        }
                    },
                    { root: null, rootMargin: `${distance}px`, threshold: 0 }
                )
                onCleanup(() => {
                    active = false
                    observer.disconnect()
                })
                observer.observe(target)
            },
            { immediate: true, flush: 'post' }
        )

        if (getImmediate()) triggerLoad('mount')
    })

    onUnmounted(() => {
        clearPendingLoad()
        activeLoad.value = undefined
    })

    return {
        isLoading: readonly(isLoading),
        resetLoading,
    }
}
