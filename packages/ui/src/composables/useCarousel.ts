import { ref, shallowRef, readonly, computed, onActivated, onDeactivated, onMounted, onUnmounted, watch, toValue, type ComputedRef, type DeepReadonly, type MaybeRefOrGetter, type Ref } from 'vue'
import useEmblaCarousel from 'embla-carousel-vue'
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '../lib/defaults'
import { getWindow } from '../lib/env'
import { observeElementDirection } from '../lib/element-direction'
import { useReducedMotion } from './useReducedMotion'

const MAX_AUTOPLAY_INTERVAL_MS = 2 ** 31 - 1

export function isCarouselInterval(interval: number) {
    return Number.isFinite(interval) && interval > 0 && interval <= MAX_AUTOPLAY_INTERVAL_MS
}

export interface UseCarouselOptions {
    loop?: MaybeRefOrGetter<boolean | undefined>
    autoplay?: MaybeRefOrGetter<boolean | undefined>
    /** 自动播放间隔（毫秒）。超出 (0, 2147483647] 范围时停止自动播放。 */
    autoplayDelay?: MaybeRefOrGetter<number | undefined>
    /** 暂停自动播放并保留播放意图，例如鼠标悬停或焦点停留时 */
    autoplayPaused?: MaybeRefOrGetter<boolean | undefined>
    /** 自动播放的配置或生命周期变化通知 */
    onAutoplayChange?: (enabled: boolean) => void
    /** autoplay 开启时，播放间隔变化后调用 */
    onAutoplayDelayChange?: () => void
    /** 复用的 reduced-motion 偏好引用：传入可避免同一组件重复实例化媒体查询与监听（useCarouselEnhanced 复用自身实例） */
    prefersReducedMotion?: Readonly<Ref<boolean>>
}

export interface UseCarouselReturn {
    emblaRef: Ref<HTMLElement | undefined>
    /** 只读视图：切换请经 scrollPrev / scrollNext / scrollTo */
    selectedIndex: Readonly<Ref<number>>
    /** 只读视图：由 embla 内部维护 */
    scrollSnaps: DeepReadonly<Ref<readonly number[]>>
    canScrollPrev: ComputedRef<boolean>
    canScrollNext: ComputedRef<boolean>
    scrollPrev: () => void
    scrollNext: () => void
    scrollTo: (index: number) => void
    startAutoplay: () => boolean
    stopAutoplay: () => void
}

export function useCarousel(options: UseCarouselOptions = {}): UseCarouselReturn {
    return useCarouselPlayback(options).controls
}

export function useCarouselPlayback(
    options: UseCarouselOptions,
    onCycle?: (duration: number | null) => void,
) {
    const prefersReducedMotion = options.prefersReducedMotion ?? useReducedMotion()

    const [emblaRef, emblaApi] = useEmblaCarousel({
        loop: toValue(options.loop) ?? false,
        watchFocus: (api, event) => {
            // 多张同屏时，Tab 经过已完整显示的操作不应重新居中轨道。
            const viewport = api.rootNode()
            const frame = viewport.getBoundingClientRect()
            const target = (event.target as Element).getBoundingClientRect()
            return viewport.scrollLeft !== 0 || target.left < frame.left || target.right > frame.right
        },
    })

    const rtl = ref(false)
    const selection = shallowRef({ index: 0, previous: false, next: false })
    const scrollSnaps = ref<number[]>([])
    let autoplayTimer: ReturnType<typeof setInterval> | null = null
    let isDeactivated = false
    let pointerDown = false
    const autoplayIntent = ref<'enabled' | 'stopped' | 'completed'>('enabled')

    const hasPages = computed(() => scrollSnaps.value.length > 1)
    const selectedIndex = computed(() => selection.value.index)
    const canScrollPrev = computed(() => selection.value.previous)
    const canScrollNext = computed(() => selection.value.next)

    const autoplayDelay = computed(() => toValue(options.autoplayDelay) ?? DEFAULT_AUTOPLAY_INTERVAL_MS)
    const autoplayAvailable = computed(() => toValue(options.autoplay) && hasPages.value
        && isCarouselInterval(autoplayDelay.value) && !prefersReducedMotion.value)
    const autoplayAction = computed(() => {
        if (!autoplayAvailable.value) return
        if (!canScrollNext.value) return 'restart'
        return autoplayIntent.value === 'enabled' ? 'pause' : 'resume'
    })

    function resetCompletion() {
        if (autoplayIntent.value === 'completed') autoplayIntent.value = 'enabled'
    }

    function onInit() {
        scrollSnaps.value = emblaApi.value?.scrollSnapList() ?? []
        onSelect()
    }

    function onSelect() {
        const api = emblaApi.value
        // 轨道放不下循环所需的内容时，Embla 会按有首尾边界的方式运行。
        selection.value = {
            index: api?.selectedScrollSnap() ?? 0,
            previous: !!api && hasPages.value && api.canScrollPrev(),
            next: !!api && hasPages.value && api.canScrollNext(),
        }
        if (api) finishAutoplayAtEnd(api)
    }

    function onPointerDown() {
        pointerDown = true
        pauseAutoplay()
    }

    function onPointerUp() {
        if (!pointerDown) return
        pointerDown = false
        syncAutoplay()
    }

    function onReInit() {
        // 重建轨道会移除当前手势的松手监听。
        pointerDown = false
        onInit()
        syncAutoplay()
    }

    function scrollPrev() {
        emblaApi.value?.scrollPrev(prefersReducedMotion.value)
    }

    function scrollNext() {
        emblaApi.value?.scrollNext(prefersReducedMotion.value)
    }

    function scrollTo(index: number) {
        emblaApi.value?.scrollTo(index, prefersReducedMotion.value)
    }

    function isViewportHidden() {
        return emblaRef.value?.ownerDocument.visibilityState === 'hidden'
    }

    function clearAutoplayTimer() {
        if (autoplayTimer === null) return false
        clearInterval(autoplayTimer)
        autoplayTimer = null
        return true
    }

    function stopAutoplayTimer() {
        if (!clearAutoplayTimer()) return false
        onCycle?.(null)
        return true
    }

    function pauseAutoplay() {
        if (stopAutoplayTimer()) options.onAutoplayChange?.(false)
    }

    function isAtEnd(api: NonNullable<typeof emblaApi.value>) {
        return hasPages.value && !api.canScrollNext()
    }

    function finishAutoplayAtEnd(api: NonNullable<typeof emblaApi.value>) {
        if (autoplayTimer === null || !isAtEnd(api)) return
        autoplayIntent.value = 'completed'
        pauseAutoplay()
    }

    function syncAutoplay({ restart = false, notify = true } = {}): boolean {
        const api = emblaApi.value
        const delay = autoplayDelay.value
        const atEnd = api && emblaRef.value && !isDeactivated && isAtEnd(api)
        if (atEnd && autoplayTimer !== null) autoplayIntent.value = 'completed'
        if (
            !getWindow() || !api || !emblaRef.value || !autoplayAvailable.value
            || atEnd || autoplayIntent.value !== 'enabled'
            || pointerDown || isDeactivated || isViewportHidden() || toValue(options.autoplayPaused)
        ) {
            if (stopAutoplayTimer() && notify) options.onAutoplayChange?.(false)
            return false
        }

        if (!restart && autoplayTimer !== null) return true
        clearAutoplayTimer()
        autoplayTimer = setInterval(() => {
            const currentApi = emblaApi.value
            if (!syncAutoplay() || !currentApi) return
            onCycle?.(delay)
            currentApi.scrollNext()
            // Embla 的滚动目标可能早于选中索引更新。
            finishAutoplayAtEnd(currentApi)
        }, delay)
        onCycle?.(delay)
        if (notify) options.onAutoplayChange?.(true)
        return autoplayTimer !== null
    }

    function startAutoplay(): boolean {
        autoplayIntent.value = 'enabled'
        return syncAutoplay({ restart: true, notify: false })
    }

    function stopAutoplay() {
        autoplayIntent.value = 'stopped'
        stopAutoplayTimer()
    }

    let cachedApi: typeof emblaApi.value

    const listeners = [
        ['init', onInit],
        ['select', onSelect],
        ['reInit', onReInit],
        ['pointerDown', onPointerDown],
        ['pointerUp', onPointerUp],
    ] as const

    function removeApiListeners() {
        for (const [event, listener] of listeners) cachedApi?.off(event, listener)
        cachedApi = undefined
        pointerDown = false
    }

    function initCarousel(api: typeof emblaApi.value) {
        if (cachedApi === api) return
        removeApiListeners()
        if (!api) {
            onInit()
            pauseAutoplay()
            return
        }

        cachedApi = api
        for (const [event, listener] of listeners) api.on(event, listener)
        resetCompletion()
        onInit()
        syncAutoplay({ restart: true })
    }

    onMounted(() => initCarousel(emblaApi.value))
    watch(emblaApi, initCarousel)

    watch([emblaRef, emblaApi], ([viewport, api], [, previousApi], onCleanup) => {
        if (!viewport || !api) return
        // 轨道继承祖先的排版方向，Embla 的滚动方向需与轨道保持一致。
        if (api !== previousApi) rtl.value = false
        const stop = observeElementDirection(viewport, next => {
            if (next === rtl.value) return
            rtl.value = next
            api.reInit({ direction: next ? 'rtl' : 'ltr' })
        })
        if (stop) onCleanup(stop)
    }, { flush: 'post' })

    watch(() => emblaRef.value?.ownerDocument, (ownerDocument, _previous, onCleanup) => {
        const onVisibilityChange = () => syncAutoplay()
        ownerDocument?.addEventListener('visibilitychange', onVisibilityChange)
        onCleanup(() => ownerDocument?.removeEventListener('visibilitychange', onVisibilityChange))
        if (cachedApi) syncAutoplay()
    }, { immediate: true, flush: 'post' })

    watch(() => toValue(options.autoplay), (enabled) => {
        autoplayIntent.value = 'enabled'
        if (enabled) {
            syncAutoplay()
        } else {
            stopAutoplayTimer()
            options.onAutoplayChange?.(false)
        }
    })

    watch(() => toValue(options.autoplayPaused), () => syncAutoplay(), { flush: 'sync' })

    watch(() => toValue(options.loop), (loop) => {
        const previousTimer = autoplayTimer
        emblaApi.value?.reInit({ loop: loop ?? false })
        resetCompletion()
        syncAutoplay({ restart: autoplayTimer === previousTimer })
    })

    watch(() => toValue(options.autoplayDelay), () => {
        if (!toValue(options.autoplay)) return
        resetCompletion()
        const wasPlaying = autoplayTimer !== null
        const started = syncAutoplay({ restart: true, notify: false })
        options.onAutoplayDelayChange?.()
        if (started && autoplayTimer !== null) options.onAutoplayChange?.(true)
        else if (!started && wasPlaying) options.onAutoplayChange?.(false)
    })

    watch(prefersReducedMotion, (reduced) => {
        const api = emblaApi.value
        if (!api) return
        if (reduced) {
            stopAutoplayTimer()
            // 重建轨道以结束正在进行的过渡，后续切换按当前偏好逐次决定是否跳转。
            api.reInit()
            options.onAutoplayChange?.(false)
        } else {
            syncAutoplay()
        }
    })

    onDeactivated(() => {
        isDeactivated = true
        pointerDown = false
        pauseAutoplay()
    })

    onActivated(() => {
        isDeactivated = false
        syncAutoplay()
    })

    onUnmounted(() => {
        isDeactivated = true
        stopAutoplayTimer()
        removeApiListeners()
    })

    const controls: UseCarouselReturn = {
        emblaRef,
        selectedIndex,
        scrollSnaps: readonly(scrollSnaps),
        canScrollPrev,
        canScrollNext,
        scrollPrev,
        scrollNext,
        scrollTo,
        startAutoplay,
        stopAutoplay,
    }
    return { controls, rtl: readonly(rtl), autoplayAction }
}
