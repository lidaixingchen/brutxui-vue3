import { computed, onActivated, onBeforeUnmount, onDeactivated, onMounted, readonly, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { DEFAULT_AUTOPLAY_INTERVAL_MS, GLITCH_AUTOPLAY_ACTIVE_DURATION_MS, GLITCH_MIN_INTERVAL_MS } from '@/lib/defaults'
import { useReducedMotion } from './useReducedMotion'

export type GlitchTrigger = 'hover' | 'click' | 'autoplay' | 'none'

export interface UseGlitchEffectOptions {
    trigger?: MaybeRefOrGetter<GlitchTrigger | undefined>
    interval?: MaybeRefOrGetter<number | undefined>
    disabled?: MaybeRefOrGetter<boolean | undefined>
    enabled?: MaybeRefOrGetter<boolean | undefined>
}

export function useGlitchEffect(options: UseGlitchEffectOptions = {}) {
    const isActive = shallowRef(false)
    const isEnabled = computed(() => toValue(options.enabled) !== false)
    const prefersReducedMotion = useReducedMotion({ enabled: isEnabled })
    let isDeactivated = false
    let pointerInside = false
    const autoplayTimer = shallowRef<ReturnType<typeof setInterval> | null>(null)
    const autoplayStopTimer = shallowRef<ReturnType<typeof setTimeout> | null>(null)

    const trigger = computed(() => toValue(options.trigger) ?? 'hover')
    const isDisabled = computed(() => !!toValue(options.disabled))
    const isGlitching = computed(() => isActive.value && isEnabled.value && !prefersReducedMotion.value)

    function stopAutoplay() {
        if (autoplayTimer.value) {
            clearInterval(autoplayTimer.value)
            autoplayTimer.value = null
        }
        if (autoplayStopTimer.value) {
            clearTimeout(autoplayStopTimer.value)
            isActive.value = false
            autoplayStopTimer.value = null
        }
    }

    function startAutoplay() {
        if (isDeactivated || !isEnabled.value || isDisabled.value || prefersReducedMotion.value) return
        if (trigger.value === 'autoplay' && pointerInside) return
        if (autoplayTimer.value) {
            clearInterval(autoplayTimer.value)
            autoplayTimer.value = null
        }
        // 确保本次脉冲的停止计时先于下一次 autoplay tick 到期
        const interval = Math.max(
            Number(toValue(options.interval)) || DEFAULT_AUTOPLAY_INTERVAL_MS,
            GLITCH_AUTOPLAY_ACTIVE_DURATION_MS + GLITCH_MIN_INTERVAL_MS,
        )
        autoplayTimer.value = setInterval(() => {
            if (prefersReducedMotion.value) return
            isActive.value = true
            if (!autoplayStopTimer.value) {
                autoplayStopTimer.value = setTimeout(() => {
                    autoplayStopTimer.value = null
                    isActive.value = false
                }, GLITCH_AUTOPLAY_ACTIVE_DURATION_MS)
            }
        }, interval)
    }

    function onMouseEnter() {
        if (isDeactivated || !isEnabled.value) return
        pointerInside = true
        if (isDisabled.value) return
        if (trigger.value === 'hover') {
            isActive.value = true
        } else if (trigger.value === 'autoplay') {
            isActive.value = false
            stopAutoplay()
        }
    }

    function onMouseLeave() {
        pointerInside = false
        if (isDeactivated || !isEnabled.value || isDisabled.value) return
        if (trigger.value === 'hover') {
            isActive.value = false
        } else if (trigger.value === 'autoplay') {
            startAutoplay()
        }
    }

    function onClick() {
        if (!isEnabled.value) return
        if (isDisabled.value) return
        if (trigger.value === 'click') {
            isActive.value = !isActive.value
        }
    }

    /**
     * 编程接口绕过 disabled / trigger。
     */
    function play() {
        isActive.value = true
    }

    /**
     * 编程接口始终关闭故障效果。
     */
    function stop() {
        isActive.value = false
    }

    function resumeAutoplay() {
        if (trigger.value === 'autoplay') startAutoplay()
    }

    function suspend() {
        isDeactivated = true
        pointerInside = false
        stopAutoplay()
        stop()
    }

    onMounted(resumeAutoplay)
    onDeactivated(suspend)
    onActivated(() => {
        if (!isDeactivated) return
        isDeactivated = false
        resumeAutoplay()
    })
    onBeforeUnmount(suspend)

    watch([trigger, isDisabled, isEnabled, prefersReducedMotion], ([mode, disabled, enabled, reduced], [previous]) => {
        if (!enabled) pointerInside = false
        if (previous !== mode || disabled || !enabled || reduced) {
            stopAutoplay()
            stop()
        }
        resumeAutoplay()
    })

    // 调整间隔只重排下一次播放，当前脉冲仍按原定时刻停止。
    watch(() => toValue(options.interval), resumeAutoplay)

    return {
        isActive: readonly(isActive),
        isGlitching,
        prefersReducedMotion,
        onMouseEnter,
        onMouseLeave,
        onClick,
        play,
        stop,
        startAutoplay,
        stopAutoplay,
    }
}
