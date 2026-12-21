import { ref, readonly, computed, onActivated, onDeactivated, onMounted, onUnmounted, watch, toValue, type ComputedRef, type DeepReadonly, type MaybeRefOrGetter, type Ref } from 'vue'
import useEmblaCarousel from 'embla-carousel-vue'
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '../lib/defaults'
import { getMutationObserverCtor, getWindow } from '../lib/env'
import { useReducedMotion } from './useReducedMotion'

const MAX_AUTOPLAY_INTERVAL_MS = 2 ** 31 - 1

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
    onPlaybackChange?: (running: boolean) => void,
): { controls: UseCarouselReturn, rtl: Readonly<Ref<boolean>> } {
    const prefersReducedMotion = options.prefersReducedMotion ?? useReducedMotion()

    const [emblaRef, emblaApi] = useEmblaCarousel({ loop: toValue(options.loop) ?? false })

    const rtl = ref(false)
    const selectedIndex = ref(0)
    const scrollSnaps = ref<number[]>([])
    let autoplayTimer: ReturnType<typeof setInterval> | null = null
    let isDeactivated = false
    let isManuallyStopped = false
    let hasCompletedAutoplay = false

    const canScrollPrev = computed(() => (toValue(options.loop) ?? false) || selectedIndex.value > 0)
    const canScrollNext = computed(() => (toValue(options.loop) ?? false) || selectedIndex.value < scrollSnaps.value.length - 1)

    function onInit() {
        const api = emblaApi.value
        if (!api) return
        scrollSnaps.value = api.scrollSnapList()
        onSelect()
    }

    function onSelect() {
        const api = emblaApi.value
        if (!api) return
        selectedIndex.value = api.selectedScrollSnap()
        finishAutoplayAtEnd(api)
    }

    function onReInit() {
        onInit()
        syncAutoplay()
    }

    function scrollPrev() {
        emblaApi.value?.scrollPrev()
    }

    function scrollNext() {
        emblaApi.value?.scrollNext()
    }

    function scrollTo(index: number) {
        emblaApi.value?.scrollTo(index)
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
        onPlaybackChange?.(false)
        return true
    }

    function pauseAutoplay() {
        if (stopAutoplayTimer()) options.onAutoplayChange?.(false)
    }

    function isAtEnd(api: NonNullable<typeof emblaApi.value>) {
        return !toValue(options.loop) && scrollSnaps.value.length > 0 && !api.canScrollNext()
    }

    function finishAutoplayAtEnd(api: NonNullable<typeof emblaApi.value>) {
        if (autoplayTimer === null || !isAtEnd(api)) return
        hasCompletedAutoplay = true
        pauseAutoplay()
    }

    function syncAutoplay({ restart = false, notify = true } = {}): boolean {
        const api = emblaApi.value
        const delay = toValue(options.autoplayDelay) ?? DEFAULT_AUTOPLAY_INTERVAL_MS
        const atEnd = api && emblaRef.value && !isDeactivated && isAtEnd(api)
        if (atEnd && autoplayTimer !== null) hasCompletedAutoplay = true
        if (
            !getWindow() || !api || !emblaRef.value || !toValue(options.autoplay)
            || !scrollSnaps.value.length || atEnd || hasCompletedAutoplay
            || isManuallyStopped || isDeactivated || isViewportHidden()
            || toValue(options.autoplayPaused) || prefersReducedMotion.value
            || !Number.isFinite(delay) || delay <= 0 || delay > MAX_AUTOPLAY_INTERVAL_MS
        ) {
            if (stopAutoplayTimer() && notify) options.onAutoplayChange?.(false)
            return false
        }

        if (!restart && autoplayTimer !== null) return true
        clearAutoplayTimer()
        autoplayTimer = setInterval(() => {
            const currentApi = emblaApi.value
            if (!syncAutoplay() || !currentApi) return
            currentApi.scrollNext()
            // Embla 的滚动目标可能早于选中索引更新。
            finishAutoplayAtEnd(currentApi)
        }, delay)
        onPlaybackChange?.(true)
        if (notify) options.onAutoplayChange?.(true)
        return autoplayTimer !== null
    }

    function startAutoplay(): boolean {
        isManuallyStopped = false
        hasCompletedAutoplay = false
        return syncAutoplay({ restart: true, notify: false })
    }

    function stopAutoplay() {
        isManuallyStopped = true
        stopAutoplayTimer()
    }

    let cachedApi: typeof emblaApi.value

    function removeApiListeners() {
        cachedApi?.off('init', onInit)
        cachedApi?.off('select', onSelect)
        cachedApi?.off('reInit', onReInit)
        cachedApi = undefined
    }

    function initCarousel(api: typeof emblaApi.value) {
        if (cachedApi === api) return
        removeApiListeners()
        if (!api) {
            pauseAutoplay()
            return
        }

        cachedApi = api
        api.on('init', onInit)
        api.on('select', onSelect)
        api.on('reInit', onReInit)
        if (prefersReducedMotion.value) {
            api.reInit({ duration: 0 })
        }
        hasCompletedAutoplay = false
        onInit()
        syncAutoplay({ restart: true })
    }

    onMounted(() => initCarousel(emblaApi.value))
    watch(emblaApi, initCarousel)

    watch([emblaRef, emblaApi], ([viewport, api], [, previousApi], onCleanup) => {
        if (!viewport || !api) return
        const view = viewport.ownerDocument.defaultView
        if (!view) return

        // 轨道继承祖先的排版方向，Embla 的滚动方向需与轨道保持一致。
        if (api !== previousApi) rtl.value = false
        const syncDirection = () => {
            const next = view.getComputedStyle(viewport).direction === 'rtl'
            if (next === rtl.value) return
            rtl.value = next
            api.reInit({ direction: next ? 'rtl' : 'ltr' })
        }
        syncDirection()
        const Observer = getMutationObserverCtor()
        if (!Observer) return
        const observer = new Observer(syncDirection)
        for (let node: HTMLElement | null = viewport; node; node = node.parentElement) {
            observer.observe(node, { attributeFilter: ['dir', 'class', 'style'] })
        }
        onCleanup(() => observer.disconnect())
    }, { flush: 'post' })

    watch(() => emblaRef.value?.ownerDocument, (ownerDocument, _previous, onCleanup) => {
        const onVisibilityChange = () => syncAutoplay()
        ownerDocument?.addEventListener('visibilitychange', onVisibilityChange)
        onCleanup(() => ownerDocument?.removeEventListener('visibilitychange', onVisibilityChange))
        if (cachedApi) syncAutoplay()
    }, { immediate: true, flush: 'post' })

    watch(() => toValue(options.autoplay), (enabled) => {
        isManuallyStopped = false
        hasCompletedAutoplay = false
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
        hasCompletedAutoplay = false
        syncAutoplay({ restart: autoplayTimer === previousTimer })
    })

    watch(() => toValue(options.autoplayDelay), () => {
        if (!toValue(options.autoplay)) return
        hasCompletedAutoplay = false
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
            api.reInit({ duration: 0 })
            options.onAutoplayChange?.(false)
        } else {
            api.reInit({})
            syncAutoplay()
        }
    })

    onDeactivated(() => {
        isDeactivated = true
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
        selectedIndex: readonly(selectedIndex),
        scrollSnaps: readonly(scrollSnaps),
        canScrollPrev,
        canScrollNext,
        scrollPrev,
        scrollNext,
        scrollTo,
        startAutoplay,
        stopAutoplay,
    }
    return { controls, rtl: readonly(rtl) }
}
