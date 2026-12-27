import { readonly, ref, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { isCarouselInterval, useCarouselPlayback, type UseCarouselOptions } from './useCarousel'

const DEFAULT_PROGRESS_INTERVAL = 50

export interface UseCarouselEnhancedOptions extends UseCarouselOptions {
    /** 是否启用进度追踪（默认 false） */
    trackProgress?: MaybeRefOrGetter<boolean | undefined>
    /** 进度更新间隔（默认 50ms） */
    progressInterval?: MaybeRefOrGetter<number | undefined>
}

export function useCarouselEnhanced(options: UseCarouselEnhancedOptions = {}) {
    return useCarouselState(options).controls
}

export function useCarouselState(options: UseCarouselEnhancedOptions) {
    const autoplayProgress = ref(0)
    const cycle = shallowRef<{ start: number, duration: number } | null>(null)

    const { controls, rtl, autoplayAction } = useCarouselPlayback(options, (duration) => {
        cycle.value = duration === null ? null : { start: performance.now(), duration }
    })

    watch([
        cycle,
        () => toValue(options.trackProgress),
        () => toValue(options.progressInterval) ?? DEFAULT_PROGRESS_INTERVAL,
    ], ([current, enabled, interval], [previous], onCleanup) => {
        if (!current || !enabled || !isCarouselInterval(interval)) return

        // 播放确定每一页的起点。采样频率和浏览器调度仅影响刷新次数。
        const sample = () => {
            const elapsed = performance.now() - current.start
            autoplayProgress.value = Math.min(100, elapsed * 100 / current.duration)
        }
        if (current === previous) sample()
        const timer = setInterval(sample, interval)
        onCleanup(() => {
            clearInterval(timer)
            autoplayProgress.value = 0
        })
    }, { flush: 'sync' })

    return {
        rtl,
        autoplayAction,
        controls: { ...controls, autoplayProgress: readonly(autoplayProgress) },
    }
}
