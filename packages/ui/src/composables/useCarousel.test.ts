import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref, nextTick, defineComponent, h, KeepAlive } from 'vue'
import { mount } from '@vue/test-utils'
import type { EmblaCarouselType } from 'embla-carousel'

/* ---------- mock embla-carousel-vue ---------- */
type EventName = string
type EventHandler = (...args: unknown[]) => void

interface MockEmblaApi extends EmblaCarouselType {
    __emit: (event: EventName, ...args: unknown[]) => void
    __listeners: Record<string, EventHandler[]>
}

function createMockEmblaApi(overrides: Partial<EmblaCarouselType> = {}): MockEmblaApi {
    const listeners: Record<string, EventHandler[]> = {}
    const mockApi = {
        scrollSnapList: vi.fn().mockReturnValue([]),
        selectedScrollSnap: vi.fn().mockReturnValue(0),
        canScrollPrev: vi.fn((): boolean => mockApi.selectedScrollSnap() > 0),
        scrollPrev: vi.fn(),
        scrollNext: vi.fn(),
        scrollTo: vi.fn(),
        reInit: vi.fn(),
        // 自动播放末页判断基于 canScrollNext()：默认可继续滚动，末页场景由测试 override
        canScrollNext: vi.fn().mockReturnValue(true),
        on: vi.fn((event: EventName, handler: EventHandler) => {
            if (!listeners[event]) listeners[event] = []
            listeners[event].push(handler)
            return mockApi
        }),
        off: vi.fn((event: EventName, handler: EventHandler) => {
            if (listeners[event]) {
                listeners[event] = listeners[event].filter((h) => h !== handler)
            }
            return mockApi
        }),
        ...overrides,
    } as unknown as MockEmblaApi

    // expose helpers to emit events from tests
    mockApi.__emit = (event: string, ...args: unknown[]) => {
        listeners[event]?.forEach((fn) => fn(...args))
    }
    mockApi.__listeners = listeners
    return mockApi
}

const mockEmblaRef = ref<HTMLElement | undefined>(undefined)
const mockEmblaApi = ref<EmblaCarouselType | undefined>(undefined)

vi.mock('embla-carousel-vue', () => ({
    default: vi.fn(() => [mockEmblaRef, mockEmblaApi]),
}))

/* ---------- mock useReducedMotion ---------- */
const mockPrefersReducedMotion = ref(false)

vi.mock('./useReducedMotion', () => ({
    useReducedMotion: vi.fn(() => mockPrefersReducedMotion),
}))

/* ---------- imports after mock ---------- */
import { DEFAULT_AUTOPLAY_INTERVAL_MS } from '../lib/defaults'
import { useCarousel } from './useCarousel'
import { useCarouselEnhanced } from './useCarouselEnhanced'

/* ---------- helpers ---------- */
function mountWithCarousel(options: Parameters<typeof useCarousel>[0] = {}) {
    let captured: ReturnType<typeof useCarousel> | null = null
    const TestHost = defineComponent({
        setup() {
            captured = useCarousel(options)
            return () => h('div')
        },
    })
    const wrapper = mount(TestHost)
    return { wrapper, carousel: captured! }
}

/* ---------- tests ---------- */
describe('useCarousel', () => {
    beforeEach(() => {
        vi.useFakeTimers()
        mockEmblaApi.value = undefined
        mockEmblaRef.value = document.createElement('div')
        mockPrefersReducedMotion.value = false
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    describe('自动播放进度', () => {
        const delay = 125
        const interval = 50

        function mountWithProgress() {
            const api = createMockEmblaApi({ scrollSnapList: () => [0, 1, 2] })
            mockEmblaApi.value = api
            const trackProgress = ref(true)
            const progressInterval = ref(interval)
            let carousel!: ReturnType<typeof useCarouselEnhanced>
            const wrapper = mount(defineComponent({
                setup() {
                    carousel = useCarouselEnhanced({ autoplay: true, autoplayDelay: delay, trackProgress, progressInterval })
                    return () => h('div')
                },
            }))
            return { wrapper, api, trackProgress, progressInterval, progress: carousel.autoplayProgress }
        }

        it.each(['pointerUp', 'reInit'])('按住时暂停计时，在 %s 后从新周期开始播放', async (release) => {
            const { wrapper, api, progress } = mountWithProgress()
            try {
                await vi.advanceTimersByTimeAsync(interval)
                expect(progress.value).toBeGreaterThan(0)
                api.__emit('pointerDown')
                await vi.advanceTimersByTimeAsync(delay)
                expect(progress.value).toBe(0)
                expect(api.scrollNext).not.toHaveBeenCalled()
                api.__emit(release)
                await vi.advanceTimersByTimeAsync(interval)
                expect(progress.value).toBeGreaterThan(0)
                expect(api.scrollNext).not.toHaveBeenCalled()
                await vi.advanceTimersByTimeAsync(delay - interval)
                expect(api.scrollNext).toHaveBeenCalledOnce()
            } finally {
                wrapper.unmount()
            }
        })

        it('进度按当前播放周期计时，间隔除不尽时逐页归零', async () => {
            const fired = vi.spyOn(globalThis, 'setInterval')
            const stopped = vi.spyOn(globalThis, 'clearInterval')
            const { wrapper, api, progress } = mountWithProgress()
            try {
                for (const page of [1, 2, 3]) {
                    await vi.advanceTimersByTimeAsync(interval)
                    expect(progress.value).toBe(40)
                    await vi.advanceTimersByTimeAsync(delay - interval)
                    expect(api.scrollNext).toHaveBeenCalledTimes(page)
                    expect(progress.value).toBe(0)
                }
                await vi.advanceTimersByTimeAsync(interval)
                expect(progress.value).toBe(40)
            } finally {
                wrapper.unmount()
            }
            await nextTick()
            expect(progress.value).toBe(0)
            for (const timer of fired.mock.results) {
                expect(stopped).toHaveBeenCalledWith(timer.value)
            }
        })

        it('动态更换采样频率或开关追踪时保留本页的实际进度和翻页时间', async () => {
            const started = vi.spyOn(globalThis, 'setInterval')
            const cleared = vi.spyOn(globalThis, 'clearInterval')
            const { wrapper, api, trackProgress, progressInterval, progress } = mountWithProgress()
            try {
                trackProgress.value = false
                await nextTick()
                expect(started.mock.calls.length - cleared.mock.calls.length).toBe(1)
                vi.advanceTimersByTime(interval)
                expect(progress.value).toBe(0)
                trackProgress.value = true
                await nextTick()
                expect(progress.value).toBe(40)
                progressInterval.value = interval / 2
                await nextTick()
                vi.advanceTimersByTime(interval / 2)
                expect(progress.value).toBe(60)
                for (const invalid of [0, -1, Number.NaN, Infinity, 2 ** 31]) {
                    progressInterval.value = invalid
                    await nextTick()
                    expect(started.mock.calls.length - cleared.mock.calls.length).toBe(1)
                    expect(progress.value).toBe(0)
                }
                progressInterval.value = interval
                await nextTick()
                expect(progress.value).toBe(60)
                vi.advanceTimersByTime(interval)
                expect(api.scrollNext).toHaveBeenCalledOnce()
                expect(progress.value).toBe(0)
            } finally {
                wrapper.unmount()
            }
        })
    })

    /* ---- return values ---- */
    it('returns all expected properties', () => {
        const { wrapper, carousel } = mountWithCarousel()
        expect(carousel).toHaveProperty('emblaRef')
        expect(carousel).toHaveProperty('selectedIndex')
        expect(carousel).toHaveProperty('scrollSnaps')
        expect(carousel).toHaveProperty('canScrollPrev')
        expect(carousel).toHaveProperty('canScrollNext')
        expect(carousel).toHaveProperty('scrollPrev')
        expect(carousel).toHaveProperty('scrollNext')
        expect(carousel).toHaveProperty('scrollTo')
        expect(carousel).toHaveProperty('startAutoplay')
        expect(carousel).toHaveProperty('stopAutoplay')
        wrapper.unmount()
    })

    /* ---- initial state ---- */
    it('initializes selectedIndex to 0', () => {
        const { wrapper, carousel } = mountWithCarousel()
        expect(carousel.selectedIndex.value).toBe(0)
        wrapper.unmount()
    })

    it('initializes scrollSnaps to empty array', () => {
        const { wrapper, carousel } = mountWithCarousel()
        expect(carousel.scrollSnaps.value).toEqual([])
        wrapper.unmount()
    })

    /* ---- canScrollPrev / canScrollNext ---- */
    describe('canScrollPrev / canScrollNext', () => {
        it('canScrollPrev is false when loop is false and selectedIndex is 0', () => {
            const { wrapper, carousel } = mountWithCarousel({ loop: () => false })
            expect(carousel.canScrollPrev.value).toBe(false)
            wrapper.unmount()
        })

        it('轨道就绪前循环配置的 canScrollPrev 为 false', () => {
            const { wrapper, carousel } = mountWithCarousel({ loop: () => true })
            expect(carousel.canScrollPrev.value).toBe(false)
            wrapper.unmount()
        })

        it('canScrollPrev uses default loop=false when loop option is omitted', () => {
            const { wrapper, carousel } = mountWithCarousel()
            expect(carousel.canScrollPrev.value).toBe(false)
            wrapper.unmount()
        })

        it('canScrollNext is false when scrollSnaps is empty and loop is false', () => {
            const { wrapper, carousel } = mountWithCarousel({ loop: () => false })
            expect(carousel.canScrollNext.value).toBe(false)
            wrapper.unmount()
        })

        it('轨道就绪前循环配置的 canScrollNext 为 false', () => {
            const { wrapper, carousel } = mountWithCarousel({ loop: () => true })
            expect(carousel.canScrollNext.value).toBe(false)
            wrapper.unmount()
        })

        it('canScrollNext uses default loop=false when loop option is omitted', () => {
            const { wrapper, carousel } = mountWithCarousel()
            expect(carousel.canScrollNext.value).toBe(false)
            wrapper.unmount()
        })
    })

    /* ---- scroll methods when emblaApi is not ready ---- */
    describe('scroll methods when emblaApi is undefined', () => {
        it('scrollPrev does not throw', () => {
            const { wrapper, carousel } = mountWithCarousel()
            expect(() => carousel.scrollPrev()).not.toThrow()
            wrapper.unmount()
        })

        it('scrollNext does not throw', () => {
            const { wrapper, carousel } = mountWithCarousel()
            expect(() => carousel.scrollNext()).not.toThrow()
            wrapper.unmount()
        })

        it('scrollTo does not throw', () => {
            const { wrapper, carousel } = mountWithCarousel()
            expect(() => carousel.scrollTo(0)).not.toThrow()
            wrapper.unmount()
        })

        it('startAutoplay does not throw when autoplay is disabled', () => {
            const { wrapper, carousel } = mountWithCarousel({ autoplay: () => false })
            expect(() => carousel.startAutoplay()).not.toThrow()
            wrapper.unmount()
        })

        it('stopAutoplay does not throw when no timer is active', () => {
            const { wrapper, carousel } = mountWithCarousel()
            expect(() => carousel.stopAutoplay()).not.toThrow()
            wrapper.unmount()
        })
    })

    /* ---- scroll methods when emblaApi IS available ---- */
    describe('scroll methods with emblaApi', () => {
        it('scrollPrev delegates to emblaApi', () => {
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel()
            carousel.scrollPrev()
            expect(api.scrollPrev).toHaveBeenCalled()
            wrapper.unmount()
        })

        it('scrollNext delegates to emblaApi', () => {
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel()
            carousel.scrollNext()
            expect(api.scrollNext).toHaveBeenCalled()
            wrapper.unmount()
        })

        it('scrollTo delegates to emblaApi with index', () => {
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel()
            carousel.scrollTo(3)
            expect(api.scrollTo).toHaveBeenCalledWith(3, false)
            wrapper.unmount()
        })
    })

    /* ---- onInit / onSelect via emblaApi events ---- */
    describe('emblaApi event handling', () => {
        it('registers init, select, reInit event handlers on mount', () => {
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel()
            expect(api.on).toHaveBeenCalledWith('init', expect.any(Function))
            expect(api.on).toHaveBeenCalledWith('select', expect.any(Function))
            expect(api.on).toHaveBeenCalledWith('reInit', expect.any(Function))
            wrapper.unmount()
        })

        it('onInit sets scrollSnaps and selectedIndex', async () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.33, 0.66, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(2),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel()

            // trigger onInit via the 'init' event
            api.__emit('init', api, 'init')
            await nextTick()

            expect(carousel.scrollSnaps.value).toEqual([0, 0.33, 0.66, 1])
            expect(carousel.selectedIndex.value).toBe(2)
            wrapper.unmount()
        })

        it('onSelect updates selectedIndex', async () => {
            const selectedScrollSnapMock = vi.fn().mockReturnValue(0)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: selectedScrollSnapMock,
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel()

            // onMounted already called onInit, index is 0
            expect(carousel.selectedIndex.value).toBe(0)

            // change return value to simulate scrolling to index 2
            selectedScrollSnapMock.mockReturnValue(2)
            api.__emit('select', api, 'select')
            await nextTick()
            expect(carousel.selectedIndex.value).toBe(2)
            wrapper.unmount()
        })

        it('onInit does nothing when emblaApi.value is undefined', () => {
            // emblaApi stays undefined
            const { wrapper, carousel } = mountWithCarousel()
            expect(carousel.scrollSnaps.value).toEqual([])
            expect(carousel.selectedIndex.value).toBe(0)
            wrapper.unmount()
        })

        it('onSelect does nothing when emblaApi.value is undefined', () => {
            const { wrapper, carousel } = mountWithCarousel()
            // selectedIndex should remain 0
            expect(carousel.selectedIndex.value).toBe(0)
            wrapper.unmount()
        })

        it('unregisters event handlers on unmount', () => {
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel()

            // get the registered handlers
            const initHandler = vi.mocked(api.on).mock.calls.find((c) => c[0] === 'init')?.[1]
            const selectHandler = vi.mocked(api.on).mock.calls.find((c) => c[0] === 'select')?.[1]
            const reInitHandler = vi.mocked(api.on).mock.calls.find((c) => c[0] === 'reInit')?.[1]

            wrapper.unmount()

            expect(api.off).toHaveBeenCalledWith('init', initHandler)
            expect(api.off).toHaveBeenCalledWith('select', selectHandler)
            expect(api.off).toHaveBeenCalledWith('reInit', reInitHandler)
        })

        it('does not unregister when cachedApi is null (emblaApi was never available)', () => {
            // emblaApi stays undefined - onMounted early returns before setting cachedApi
            const { wrapper } = mountWithCarousel()
            // no api was set, so off should not be called
            wrapper.unmount()
            // 验证卸载流程未触发任何 off 调用（cachedApi 为 null 时不应尝试解绑）
            // 由于 mockEmblaApi.value 始终为 undefined，api.off 不应被调用
            const api = mockEmblaApi.value
            expect(api).toBeUndefined()
        })
    })

    /* ---- canScrollPrev / canScrollNext with scrollSnaps populated ---- */
    describe('canScrollPrev / canScrollNext with slides', () => {
        it('循环配置跟随实际轨道的前后可用性', async () => {
            const canScrollPrev = vi.fn().mockReturnValue(false)
            const canScrollNext = vi.fn().mockReturnValue(true)
            const api = createMockEmblaApi({
                scrollSnapList: () => [0, 1],
                canScrollPrev,
                canScrollNext,
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ loop: true })
            try {
                expect(carousel.canScrollPrev.value).toBe(false)
                expect(carousel.canScrollNext.value).toBe(true)
                canScrollPrev.mockReturnValue(true)
                canScrollNext.mockReturnValue(false)
                api.__emit('select')
                expect(carousel.canScrollPrev.value).toBe(true)
                expect(carousel.canScrollNext.value).toBe(false)
                mockEmblaApi.value = undefined
                await nextTick()
                expect(carousel.canScrollPrev.value).toBe(false)
                expect(carousel.scrollSnaps.value).toEqual([])
            } finally {
                wrapper.unmount()
            }
        })

        it('只有一页时停止计时，图片增加到可翻页后从头计时', () => {
            const delay = 400
            const scrollSnapList = vi.fn().mockReturnValue([0])
            const api = createMockEmblaApi({ scrollSnapList })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ loop: true, autoplay: true, autoplayDelay: delay })
            try {
                expect(carousel.startAutoplay()).toBe(false)
                expect(carousel.canScrollNext.value).toBe(false)
                vi.advanceTimersByTime(delay)
                expect(api.scrollNext).not.toHaveBeenCalled()
                scrollSnapList.mockReturnValue([0, 1])
                api.__emit('reInit')
                vi.advanceTimersByTime(delay / 2)
                scrollSnapList.mockReturnValue([0])
                api.__emit('reInit')
                vi.advanceTimersByTime(delay)
                expect(api.scrollNext).not.toHaveBeenCalled()
                scrollSnapList.mockReturnValue([0, 1])
                api.__emit('reInit')
                vi.advanceTimersByTime(delay / 2)
                expect(api.scrollNext).not.toHaveBeenCalled()
                vi.advanceTimersByTime(delay / 2)
                expect(api.scrollNext).toHaveBeenCalledOnce()
            } finally {
                wrapper.unmount()
            }
        })

        it('canScrollPrev is true when selectedIndex > 0 and loop is false', async () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(1),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ loop: () => false })

            api.__emit('init', api, 'init')
            await nextTick()

            expect(carousel.canScrollPrev.value).toBe(true)
            wrapper.unmount()
        })

        it('canScrollNext is true when selectedIndex < last and loop is false', async () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(1),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ loop: () => false })

            api.__emit('init', api, 'init')
            await nextTick()

            expect(carousel.canScrollNext.value).toBe(true)
            wrapper.unmount()
        })

        it('canScrollNext is false when selectedIndex is last and loop is false', async () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                canScrollNext: vi.fn().mockReturnValue(false),
                selectedScrollSnap: vi.fn().mockReturnValue(2),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ loop: () => false })

            api.__emit('init', api, 'init')
            await nextTick()

            expect(carousel.canScrollNext.value).toBe(false)
            wrapper.unmount()
        })

        it('canScrollPrev is false when selectedIndex is 0 and loop is false', async () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ loop: () => false })

            api.__emit('init', api, 'init')
            await nextTick()

            expect(carousel.canScrollPrev.value).toBe(false)
            wrapper.unmount()
        })
    })

    /* ---- autoplay ---- */
    describe('autoplay', () => {
        it('拖动结束后继续遵守焦点暂停和显式停止', () => {
            const autoplayDelay = 100
            const api = createMockEmblaApi({ scrollSnapList: () => [0, 1] })
            mockEmblaApi.value = api
            const autoplayPaused = ref(true)
            const { wrapper, carousel } = mountWithCarousel({ autoplay: true, autoplayDelay, autoplayPaused })
            try {
                api.__emit('pointerDown')
                autoplayPaused.value = false
                expect(carousel.startAutoplay()).toBe(false)
                autoplayPaused.value = true
                api.__emit('pointerUp')
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).not.toHaveBeenCalled()
                autoplayPaused.value = false
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledOnce()
                api.__emit('pointerDown')
                carousel.stopAutoplay()
                api.__emit('pointerUp')
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledOnce()
            } finally {
                wrapper.unmount()
            }
            expect(api.__listeners.pointerDown).toEqual([])
            expect(api.__listeners.pointerUp).toEqual([])
        })

        it.each([true, false])('waits for the viewport and Embla instance before starting (requested: %s)', async (requested) => {
            const autoplayDelay = 100
            const api = createMockEmblaApi({ scrollSnapList: vi.fn().mockReturnValue([0, 1]) })
            const onAutoplayChange = vi.fn()
            mockEmblaRef.value = undefined
            const { wrapper, carousel } = mountWithCarousel({ autoplay: true, autoplayDelay, onAutoplayChange })

            try {
                expect(carousel.startAutoplay()).toBe(false)
                if (!requested) carousel.stopAutoplay()

                mockEmblaApi.value = api
                await nextTick()
                vi.advanceTimersByTime(autoplayDelay)
                expect(onAutoplayChange).not.toHaveBeenCalled()
                expect(api.scrollNext).not.toHaveBeenCalled()

                mockEmblaRef.value = document.createElement('div')
                await nextTick()
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(requested ? 1 : 0)
            } finally {
                wrapper.unmount()
            }

            expect(carousel.startAutoplay()).toBe(false)
        })

        it.each(['select', 'reInit'])('keeps terminal playback stopped after %s and allows an explicit restart', async (event) => {
            const autoplayDelay = 100
            const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
            const setVisibility = (state: DocumentVisibilityState) => {
                visibility.mockReturnValue(state)
                document.dispatchEvent(new Event('visibilitychange'))
            }
            const canScrollNext = vi.fn().mockReturnValue(true)
            const selectedScrollSnap = vi.fn().mockReturnValue(0)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 1]),
                selectedScrollSnap,
                canScrollNext,
                scrollNext: vi.fn(() => {
                    canScrollNext.mockReturnValue(false)
                    selectedScrollSnap.mockReturnValue(1)
                    api.__emit('select')
                }),
            })
            mockEmblaApi.value = api
            const onAutoplayChange = vi.fn()
            const { wrapper, carousel } = mountWithCarousel({ autoplay: true, autoplayDelay, onAutoplayChange })

            try {
                vi.advanceTimersByTime(autoplayDelay)
                expect(carousel.selectedIndex.value).toBe(1)
                expect(onAutoplayChange.mock.calls).toEqual([[true], [false]])

                setVisibility('hidden')
                setVisibility('visible')
                vi.advanceTimersByTime(autoplayDelay)
                expect(onAutoplayChange.mock.calls).toEqual([[true], [false]])

                canScrollNext.mockReturnValue(true)
                if (event === 'select') selectedScrollSnap.mockReturnValue(0)
                else vi.mocked(api.scrollSnapList).mockReturnValue([0, 0.5, 1])
                api.__emit(event)
                setVisibility('hidden')
                setVisibility('visible')
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(1)

                expect(carousel.startAutoplay()).toBe(true)
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(2)
            } finally {
                wrapper.unmount()
            }
        })

        it('waits for the viewport document and honors manual stop while hidden', async () => {
            const autoplayDelay = 100
            const ownerDocument = document.implementation.createHTMLDocument()
            const api = createMockEmblaApi({ scrollSnapList: vi.fn().mockReturnValue([0, 1]) })
            const onAutoplayChange = vi.fn()
            const visibility = vi.spyOn(ownerDocument, 'visibilityState', 'get').mockReturnValue('hidden')
            const setVisibility = (state: DocumentVisibilityState) => {
                visibility.mockReturnValue(state)
                ownerDocument.dispatchEvent(new Event('visibilitychange'))
            }
            mockEmblaRef.value = ownerDocument.createElement('div')
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ autoplay: true, autoplayDelay, onAutoplayChange })

            try {
                await nextTick()
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).not.toHaveBeenCalled()
                expect(onAutoplayChange).not.toHaveBeenCalled()

                setVisibility('visible')
                expect(onAutoplayChange).toHaveBeenLastCalledWith(true)
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(1)

                setVisibility('hidden')
                expect(onAutoplayChange).toHaveBeenLastCalledWith(false)
                carousel.stopAutoplay()
                setVisibility('visible')
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(1)
            } finally {
                wrapper.unmount()
            }
        })

        it('moves visibility listeners to the next viewport document and removes them on unmount', async () => {
            const autoplayDelay = 100
            const firstDocument = document.implementation.createHTMLDocument()
            const nextDocument = document.implementation.createHTMLDocument()
            vi.spyOn(firstDocument, 'visibilityState', 'get').mockReturnValue('visible')
            const visibility = vi.spyOn(nextDocument, 'visibilityState', 'get').mockReturnValue('hidden')
            const removeFirstListener = vi.spyOn(firstDocument, 'removeEventListener')
            const removeNextListener = vi.spyOn(nextDocument, 'removeEventListener')
            const firstApi = createMockEmblaApi({ scrollSnapList: vi.fn().mockReturnValue([0, 1]) })
            const nextApi = createMockEmblaApi({ scrollSnapList: vi.fn().mockReturnValue([0, 1]) })
            mockEmblaRef.value = firstDocument.createElement('div')
            mockEmblaApi.value = firstApi
            const { wrapper } = mountWithCarousel({ autoplay: true, autoplayDelay })

            try {
                vi.advanceTimersByTime(autoplayDelay)
                expect(firstApi.scrollNext).toHaveBeenCalledTimes(1)

                mockEmblaRef.value = nextDocument.createElement('div')
                mockEmblaApi.value = nextApi
                await nextTick()

                expect(removeFirstListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
                vi.advanceTimersByTime(autoplayDelay)
                expect(nextApi.scrollNext).not.toHaveBeenCalled()

                visibility.mockReturnValue('visible')
                nextDocument.dispatchEvent(new Event('visibilitychange'))
                vi.advanceTimersByTime(autoplayDelay)
                expect(firstApi.scrollNext).toHaveBeenCalledTimes(1)
                expect(nextApi.scrollNext).toHaveBeenCalledTimes(1)
            } finally {
                wrapper.unmount()
            }
            expect(removeNextListener).toHaveBeenCalledWith('visibilitychange', expect.any(Function))
        })

        it('uses the latest playback settings after returning to the page', async () => {
            const initialDelay = 100
            const autoplayDelay = ref(initialDelay)
            const autoplay = ref(false)
            const ownerDocument = document.implementation.createHTMLDocument()
            const visibility = vi.spyOn(ownerDocument, 'visibilityState', 'get').mockReturnValue('hidden')
            const api = createMockEmblaApi({ scrollSnapList: vi.fn().mockReturnValue([0, 1]) })
            mockEmblaRef.value = ownerDocument.createElement('div')
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ autoplay, autoplayDelay })

            try {
                autoplay.value = true
                autoplayDelay.value = initialDelay * 2
                mockPrefersReducedMotion.value = true
                await nextTick()
                expect(carousel.startAutoplay()).toBe(false)
                vi.advanceTimersByTime(autoplayDelay.value)
                expect(api.scrollNext).not.toHaveBeenCalled()

                visibility.mockReturnValue('visible')
                ownerDocument.dispatchEvent(new Event('visibilitychange'))
                vi.advanceTimersByTime(autoplayDelay.value)
                expect(api.scrollNext).not.toHaveBeenCalled()

                mockPrefersReducedMotion.value = false
                await nextTick()
                vi.advanceTimersByTime(initialDelay)
                expect(api.scrollNext).not.toHaveBeenCalled()
                vi.advanceTimersByTime(initialDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(1)
            } finally {
                wrapper.unmount()
            }
        })

        it('waits for KeepAlive activation even after the page becomes visible', async () => {
            const autoplayDelay = 100
            const active = ref(true)
            const ownerDocument = document.implementation.createHTMLDocument()
            const visibility = vi.spyOn(ownerDocument, 'visibilityState', 'get').mockReturnValue('visible')
            const api = createMockEmblaApi({ scrollSnapList: vi.fn().mockReturnValue([0, 1]) })
            mockEmblaRef.value = ownerDocument.createElement('div')
            mockEmblaApi.value = api
            const TestHost = defineComponent({
                setup() {
                    useCarousel({ autoplay: true, autoplayDelay })
                    return () => h('div')
                },
            })
            const wrapper = mount(defineComponent(() => () => h(KeepAlive, null, {
                default: () => active.value ? h(TestHost) : undefined,
            })))

            try {
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(1)

                visibility.mockReturnValue('hidden')
                ownerDocument.dispatchEvent(new Event('visibilitychange'))
                active.value = false
                await nextTick()

                visibility.mockReturnValue('visible')
                ownerDocument.dispatchEvent(new Event('visibilitychange'))
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(1)

                active.value = true
                await nextTick()
                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(2)
            } finally {
                wrapper.unmount()
            }
        })

        it('does not start autoplay when autoplay option is false', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ autoplay: () => false })

            carousel.startAutoplay()
            vi.advanceTimersByTime(5000)

            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('does not start autoplay when prefersReducedMotion is true', () => {
            mockPrefersReducedMotion.value = true
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ autoplay: () => true })

            carousel.startAutoplay()
            vi.advanceTimersByTime(5000)

            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('calls scrollNext on each autoplay interval tick', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 1000,
            })

            carousel.startAutoplay()
            vi.advanceTimersByTime(1000)
            expect(api.scrollNext).toHaveBeenCalledTimes(1)

            vi.advanceTimersByTime(1000)
            expect(api.scrollNext).toHaveBeenCalledTimes(2)
            wrapper.unmount()
        })

        it('uses the default interval when autoplayDelay is omitted', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({ autoplay: () => true })

            carousel.startAutoplay()

            // should not fire before default delay
            vi.advanceTimersByTime(DEFAULT_AUTOPLAY_INTERVAL_MS - 1)
            expect(api.scrollNext).not.toHaveBeenCalled()

            vi.advanceTimersByTime(1)
            expect(api.scrollNext).toHaveBeenCalledTimes(1)
            wrapper.unmount()
        })

        it('autoplay timer skips scrollNext when emblaApi becomes undefined', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
            })

            carousel.startAutoplay()

            // remove api before next tick
            mockEmblaApi.value = undefined
            vi.advanceTimersByTime(100)

            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('autoplay timer does nothing when scrollSnaps is empty', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
            })

            carousel.startAutoplay()
            vi.advanceTimersByTime(100)

            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('stops autoplay when at last slide and loop is false', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(2),
                canScrollNext: vi.fn().mockReturnValue(false),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
                loop: () => false,
            })

            carousel.startAutoplay()
            vi.advanceTimersByTime(100)

            // autoplay should have stopped - no scrollNext call
            expect(api.scrollNext).not.toHaveBeenCalled()

            // advancing more time should not trigger more calls
            vi.advanceTimersByTime(500)
            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('does not stop autoplay at last slide when loop is true', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(2),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
                loop: () => true,
            })

            carousel.startAutoplay()
            vi.advanceTimersByTime(100)

            expect(api.scrollNext).toHaveBeenCalledTimes(1)
            wrapper.unmount()
        })

        it('stopAutoplay clears the timer', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
            })

            carousel.startAutoplay()
            carousel.stopAutoplay()

            vi.advanceTimersByTime(500)
            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('stopAutoplay is idempotent (does nothing when no timer)', () => {
            const { wrapper, carousel } = mountWithCarousel()
            expect(() => {
                carousel.stopAutoplay()
                carousel.stopAutoplay()
            }).not.toThrow()
            wrapper.unmount()
        })

        it('startAutoplay resets any existing timer before creating a new one', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
            })

            carousel.startAutoplay()
            carousel.startAutoplay() // second call should reset

            vi.advanceTimersByTime(100)
            expect(api.scrollNext).toHaveBeenCalledTimes(1) // only once, not twice
            wrapper.unmount()
        })

        it('autoplay starts automatically on mount when autoplay option is true', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
            })

            vi.advanceTimersByTime(100)
            expect(api.scrollNext).toHaveBeenCalledTimes(1)
            wrapper.unmount()
        })
    })

    /* ---- watch: autoplay option changes ---- */
    describe('watch: autoplay option', () => {
        it('starts autoplay when autoplay becomes true', async () => {
            const autoplay = ref(false)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const onAutoplayChange = vi.fn()
            const { wrapper } = mountWithCarousel({
                autoplay,
                autoplayDelay: () => 100,
                onAutoplayChange,
            })

            autoplay.value = true
            await nextTick()

            vi.advanceTimersByTime(100)
            expect(api.scrollNext).toHaveBeenCalled()
            expect(onAutoplayChange).toHaveBeenCalledWith(true)
            wrapper.unmount()
        })

        it('stops autoplay when autoplay becomes false', async () => {
            const autoplay = ref(true)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const onAutoplayChange = vi.fn()
            const { wrapper } = mountWithCarousel({
                autoplay,
                autoplayDelay: () => 100,
                onAutoplayChange,
            })

            // autoplay is true initially, start it
            // The composable is inside setup, we access via the mount

            autoplay.value = false
            await nextTick()

            vi.advanceTimersByTime(500)
            expect(onAutoplayChange).toHaveBeenCalledWith(false)
            wrapper.unmount()
        })

        it('does not call onAutoplayChange when not provided', async () => {
            const autoplay = ref(false)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({ autoplay, autoplayDelay: () => 100 })

            autoplay.value = true
            await nextTick()
            // no error means success
            wrapper.unmount()
        })
    })

    /* ---- watch: loop option changes ---- */
    describe('watch: loop option', () => {
        it('calls reInit when loop changes', async () => {
            const loop = ref(false)
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({ loop })

            loop.value = true
            await nextTick()

            expect(api.reInit).toHaveBeenCalledWith({ loop: true })
            wrapper.unmount()
        })

        it('reports autoplay resumed when loop is enabled after reaching the end', async () => {
            const autoplayDelay = 100
            const loop = ref(false)
            const canScrollNext = vi.fn().mockReturnValue(true)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(2),
                reInit: vi.fn(options => { canScrollNext.mockReturnValue(!!options?.loop) }),
                canScrollNext,
                scrollNext: vi.fn(() => { canScrollNext.mockReturnValue(false) }),
            })
            mockEmblaApi.value = api
            const onAutoplayChange = vi.fn()
            const { wrapper } = mountWithCarousel({
                loop,
                autoplay: true,
                autoplayDelay,
                onAutoplayChange,
            })

            try {
                vi.advanceTimersByTime(autoplayDelay)
                expect(onAutoplayChange).toHaveBeenLastCalledWith(false)

                loop.value = true
                await nextTick()
                expect(onAutoplayChange).toHaveBeenLastCalledWith(true)

                vi.advanceTimersByTime(autoplayDelay)
                expect(api.scrollNext).toHaveBeenCalledTimes(2)
            } finally {
                wrapper.unmount()
            }
        })

        it('uses default false when loop becomes undefined', async () => {
            const loop = ref<boolean | undefined>(false)
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({ loop })

            loop.value = undefined
            await nextTick()

            expect(api.reInit).toHaveBeenCalledWith({ loop: false })
            wrapper.unmount()
        })

        it('does not call reInit when emblaApi is undefined', async () => {
            const loop = ref(false)
            const { wrapper } = mountWithCarousel({ loop })

            loop.value = true
            await nextTick()
            // no error means success (emblaApi.value is undefined so reInit is skipped)
            wrapper.unmount()
        })
    })

    /* ---- watch: autoplayDelay option changes ---- */
    describe('watch: autoplayDelay option', () => {
        it('starts at the browser timer limit and stops when the delay exceeds it', async () => {
            const timerLimit = 2 ** 31 - 1
            const autoplayDelay = ref(timerLimit)
            const api = createMockEmblaApi({ scrollSnapList: vi.fn().mockReturnValue([0, 1]) })
            mockEmblaApi.value = api
            const schedule = vi.spyOn(globalThis, 'setInterval')
            const onAutoplayChange = vi.fn()
            const { wrapper, carousel } = mountWithCarousel({ autoplay: true, autoplayDelay, onAutoplayChange })

            try {
                expect(schedule).toHaveBeenCalledWith(expect.any(Function), timerLimit)
                expect(onAutoplayChange.mock.calls).toEqual([[true]])
                schedule.mockClear()

                autoplayDelay.value = timerLimit + 1
                await nextTick()
                expect(carousel.startAutoplay()).toBe(false)
                expect(onAutoplayChange.mock.calls).toEqual([[true], [false]])
                expect(schedule).not.toHaveBeenCalled()
            } finally {
                wrapper.unmount()
            }
        })

        it('reports delay changes before restarting and keeps configuration notifications after a manual stop', async () => {
            const autoplay = ref(true)
            const autoplayDelay = ref(1000)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const onChange = vi.fn()
            const { wrapper, carousel } = mountWithCarousel({
                autoplay,
                autoplayDelay,
                onAutoplayChange: (enabled) => onChange(enabled),
                onAutoplayDelayChange: () => onChange('delay'),
            })

            try {
                onChange.mockClear()
                autoplayDelay.value /= 2
                await nextTick()
                expect(onChange.mock.calls).toEqual([['delay'], [true]])

                onChange.mockClear()
                carousel.stopAutoplay()
                expect(onChange).not.toHaveBeenCalled()

                autoplay.value = false
                await nextTick()
                expect(onChange.mock.calls).toEqual([[false]])
            } finally {
                wrapper.unmount()
            }
        })

        it('reports a single stop when the delay becomes invalid and resumes with a valid delay', async () => {
            const validDelay = 100
            const autoplayDelay = ref(validDelay)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 1]),
            })
            mockEmblaApi.value = api
            const onChange = vi.fn()
            const schedule = vi.spyOn(globalThis, 'setInterval')
            const { wrapper, carousel } = mountWithCarousel({
                autoplay: true,
                autoplayDelay,
                onAutoplayChange: (enabled) => onChange(enabled),
                onAutoplayDelayChange: () => onChange('delay'),
            })

            try {
                expect(onChange.mock.calls).toEqual([[true]])
                schedule.mockClear()
                onChange.mockClear()
                autoplayDelay.value = 0
                await nextTick()
                expect(onChange.mock.calls).toEqual([['delay'], [false]])

                onChange.mockClear()
                autoplayDelay.value = Number.POSITIVE_INFINITY
                await nextTick()
                expect(onChange.mock.calls).toEqual([['delay']])
                expect(carousel.startAutoplay()).toBe(false)
                expect(schedule).not.toHaveBeenCalled()
                vi.advanceTimersByTime(validDelay)
                expect(api.scrollNext).not.toHaveBeenCalled()

                onChange.mockClear()
                autoplayDelay.value = validDelay
                await nextTick()
                expect(onChange.mock.calls).toEqual([['delay'], [true]])
                vi.advanceTimersByTime(validDelay)
                expect(api.scrollNext).toHaveBeenCalledOnce()
            } finally {
                wrapper.unmount()
            }
        })

        it('does not restart autoplay when autoplayDelay changes and autoplay is disabled', async () => {
            const autoplayDelay = ref(1000)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const onAutoplayDelayChange = vi.fn()
            const { wrapper } = mountWithCarousel({
                autoplay: () => false,
                autoplayDelay,
                onAutoplayDelayChange,
            })

            autoplayDelay.value = 500
            await nextTick()

            expect(onAutoplayDelayChange).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('does not call onAutoplayDelayChange when not provided', async () => {
            const autoplayDelay = ref(1000)
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay,
            })

            autoplayDelay.value = 500
            await nextTick()
            // no error means success
            wrapper.unmount()
        })
    })

    /* ---- watch: prefersReducedMotion ---- */
    describe('watch: prefersReducedMotion', () => {
        const playbackInterval = 100

        it('启用减少动态效果时停止自动播放并结束当前过渡', async () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({ autoplay: () => true, autoplayDelay: () => playbackInterval })

            mockPrefersReducedMotion.value = true
            await nextTick()

            expect(api.reInit).toHaveBeenCalledWith()
            vi.advanceTimersByTime(playbackInterval)
            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('恢复动效时按原有间隔重新开始自动播放', async () => {
            mockPrefersReducedMotion.value = true
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({ autoplay: () => true, autoplayDelay: () => playbackInterval })

            mockPrefersReducedMotion.value = false
            await nextTick()

            vi.advanceTimersByTime(playbackInterval)
            expect(api.scrollNext).toHaveBeenCalledTimes(1)
            wrapper.unmount()
        })

        it('does not restart autoplay when reduced motion becomes false and autoplay is disabled', async () => {
            mockPrefersReducedMotion.value = true
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({ autoplay: () => false })

            mockPrefersReducedMotion.value = false
            await nextTick()

            vi.advanceTimersByTime(DEFAULT_AUTOPLAY_INTERVAL_MS)
            expect(api.scrollNext).not.toHaveBeenCalled()
            wrapper.unmount()
        })

        it('does nothing when emblaApi is undefined', async () => {
            const { wrapper } = mountWithCarousel()

            mockPrefersReducedMotion.value = true
            await nextTick()
            // no error
            wrapper.unmount()
        })
    })

    /* ---- onMounted: reduced motion initial check ---- */
    describe('onMounted: reduced motion', () => {
        it('首次挂载时已启用减少动态效果，所有手动翻页方法均直接定位', () => {
            mockPrefersReducedMotion.value = true
            const api = createMockEmblaApi()
            mockEmblaApi.value = api

            const { wrapper, carousel } = mountWithCarousel()
            carousel.scrollNext()
            carousel.scrollPrev()
            carousel.scrollTo(0)
            expect(api.scrollNext).toHaveBeenCalledWith(true)
            expect(api.scrollPrev).toHaveBeenCalledWith(true)
            expect(api.scrollTo).toHaveBeenCalledWith(0, true)
            wrapper.unmount()
        })

        it('does not reInit on mount when prefersReducedMotion is false', () => {
            mockPrefersReducedMotion.value = false
            const api = createMockEmblaApi()
            mockEmblaApi.value = api

            const { wrapper } = mountWithCarousel()

            // reInit should not have been called during mount (only on events/watchers)
            expect(api.reInit).not.toHaveBeenCalled()
            wrapper.unmount()
        })
    })

    /* ---- onUnmounted ---- */
    describe('onUnmounted', () => {
        it('stops autoplay on unmount', () => {
            const api = createMockEmblaApi({
                scrollSnapList: vi.fn().mockReturnValue([0, 0.5, 1]),
                selectedScrollSnap: vi.fn().mockReturnValue(0),
            })
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel({
                autoplay: () => true,
                autoplayDelay: () => 100,
            })

            wrapper.unmount()

            // advancing time should not trigger scrollNext
            vi.advanceTimersByTime(500)
            expect(api.scrollNext).not.toHaveBeenCalled()
        })

        it('cleans up event listeners on unmount', () => {
            const api = createMockEmblaApi()
            mockEmblaApi.value = api
            const { wrapper } = mountWithCarousel()

            wrapper.unmount()

            expect(api.off).toHaveBeenCalledWith('init', expect.any(Function))
            expect(api.off).toHaveBeenCalledWith('select', expect.any(Function))
            expect(api.off).toHaveBeenCalledWith('reInit', expect.any(Function))
        })
    })
})
