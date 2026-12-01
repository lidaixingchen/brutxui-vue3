import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { useCarouselEnhanced } from './useCarouselEnhanced'

describe('useCarouselEnhanced', () => {
    beforeEach(() => {
        vi.useFakeTimers()
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.restoreAllMocks()
    })

    it('should return base carousel functionality', () => {
        const result = useCarouselEnhanced()
        expect(result.emblaRef).toBeDefined()
        expect(result.selectedIndex).toBeDefined()
        expect(result.scrollSnaps).toBeDefined()
        expect(result.canScrollPrev).toBeDefined()
        expect(result.canScrollNext).toBeDefined()
        expect(result.scrollPrev).toBeInstanceOf(Function)
        expect(result.scrollNext).toBeInstanceOf(Function)
        expect(result.scrollTo).toBeInstanceOf(Function)
        expect(result.startAutoplay).toBeInstanceOf(Function)
        expect(result.stopAutoplay).toBeInstanceOf(Function)
    })

    it('should return autoplayProgress ref', () => {
        const { autoplayProgress } = useCarouselEnhanced()
        expect(autoplayProgress.value).toBe(0)
    })

    it('should reset progress on stopAutoplay', () => {
        const { autoplayProgress, stopAutoplay } = useCarouselEnhanced()

        stopAutoplay()
        expect(autoplayProgress.value).toBe(0)
    })

    it('keeps progress idle until an actual viewport and Embla instance are ready', () => {
        const autoplayDelay = 150
        const onAutoplayChange = vi.fn()
        let carousel: ReturnType<typeof useCarouselEnhanced> | undefined
        const wrapper = mount(defineComponent({
            setup() {
                carousel = useCarouselEnhanced({ autoplay: true, autoplayDelay, trackProgress: true, onAutoplayChange })
                return () => h('div')
            },
        }))

        try {
            expect(carousel?.startAutoplay()).toBe(false)
            vi.advanceTimersByTime(autoplayDelay)
            expect(carousel?.autoplayProgress.value).toBe(0)
            expect(onAutoplayChange).not.toHaveBeenCalled()
        } finally {
            wrapper.unmount()
        }
    })

    it('should accept trackProgress option', () => {
        const trackProgress = ref(true)
        const result = useCarouselEnhanced({ trackProgress })
        expect(result.autoplayProgress).toBeDefined()
    })

    it('should accept progressInterval option', () => {
        const progressInterval = ref(100)
        const result = useCarouselEnhanced({ progressInterval })
        expect(result.autoplayProgress).toBeDefined()
    })

    it('should accept all base useCarousel options', () => {
        const result = useCarouselEnhanced({
            loop: true,
            autoplay: true,
            autoplayDelay: 5000,
        })
        expect(result.emblaRef).toBeDefined()
    })
})
