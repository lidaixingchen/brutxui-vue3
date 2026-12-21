import { readonly, ref, toValue, type MaybeRefOrGetter } from 'vue'
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '../lib/defaults'
import { useCarouselPlayback, type UseCarouselOptions } from './useCarousel'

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
    let progressTimer: ReturnType<typeof setInterval> | null = null

    function startProgressTimer() {
        stopProgressTimer()
        if (!toValue(options.trackProgress)) return

        const delay = toValue(options.autoplayDelay) ?? DEFAULT_AUTOPLAY_INTERVAL_MS
        const interval = toValue(options.progressInterval) ?? DEFAULT_PROGRESS_INTERVAL
        // delay/interval 非法（<= 0）时提前返回，避免除零与 Infinity/NaN
        if (interval <= 0 || delay <= 0) return
        const steps = Math.max(1, Math.round(delay / interval))

        // 基于 tick 计数计算进度：避免 delay/interval 非整数时浮点累加（100/steps 反复相加）
        // 长期停在 99.99… 不满足 >= 100 而无法复位，或提前越过 100；
        // 同时保证进度复位与实际轮播切换同步
        let tick = 0
        progressTimer = setInterval(() => {
            tick += 1
            if (tick >= steps) {
                // 本 tick 完成一个进度循环：显示满格（轮播切换瞬间），下一 tick 重新爬升。
                // 覆盖 steps=1 退化（delay≈interval 时取模恒 0 导致进度不显示）
                tick = 0
                autoplayProgress.value = 100
            } else {
                autoplayProgress.value = (tick / steps) * 100
            }
        }, interval)
    }

    function stopProgressTimer() {
        if (progressTimer) {
            clearInterval(progressTimer)
            progressTimer = null
        }
        autoplayProgress.value = 0
    }

    const { controls, rtl } = useCarouselPlayback(options, (running) => {
        if (running) {
            startProgressTimer()
        } else {
            stopProgressTimer()
        }
    })

    return {
        rtl,
        controls: { ...controls, autoplayProgress: readonly(autoplayProgress) },
    }
}
