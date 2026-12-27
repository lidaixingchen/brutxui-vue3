import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import { afterEach, vi } from 'vitest'
import Carousel from './Carousel.vue'
import CarouselItem from './CarouselItem.vue'
import { en } from '@/locales/en'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'

const localeProvide = { global: { provide: { [LOCALE_INJECTION_KEY]: en } } }

const mockCarouselState = vi.hoisted(() => ({
    canScrollNext: true,
    selectedIndex: 0,
    scrollNext: vi.fn(),
    scrollTo: vi.fn(),
    onSelect: undefined as (() => void) | undefined,
    reInit: vi.fn(),
}))

vi.mock('embla-carousel-vue', () => ({
    default: () => {
        const emblaApi = {
            scrollSnapList: () => [0, 1, 2],
            selectedScrollSnap: () => mockCarouselState.selectedIndex,
            canScrollPrev: () => false,
            canScrollNext: () => mockCarouselState.canScrollNext,
            scrollPrev: () => {},
            scrollNext: mockCarouselState.scrollNext,
            scrollTo: mockCarouselState.scrollTo,
            reInit: mockCarouselState.reInit,
            on: (event: string, listener: () => void) => {
                if (event === 'select') mockCarouselState.onSelect = listener
            },
            off: () => {},
        }
        return [ref(null), ref(emblaApi)]
    },
}))

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    mockCarouselState.canScrollNext = true
    mockCarouselState.selectedIndex = 0
    mockCarouselState.scrollNext.mockReset()
    mockCarouselState.scrollTo.mockReset()
    mockCarouselState.onSelect = undefined
    mockCarouselState.reInit.mockReset()
})

describe('Carousel', () => {
    it('优先使用关联标题并跳过空白名称', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide, props: { ariaLabel: ' Seasonal prints ', ariaLabelledby: ' title ' },
        })
        expect(wrapper.attributes('aria-roledescription')).toBe('carousel')
        expect(wrapper.attributes('aria-labelledby')).toBe('title')
        expect(wrapper.attributes('aria-label')).toBeUndefined()
        await wrapper.setProps({ ariaLabelledby: ' ' })
        expect(wrapper.attributes('aria-label')).toBe('Seasonal prints')
    })

    it('renders with default classes', () => {
        const wrapper = mount(Carousel, { ...localeProvide })
        expect(wrapper.find('.overflow-hidden').exists()).toBe(true)
        expect(wrapper.classes()).toContain('relative')
        expect(wrapper.classes()).toContain('overflow-hidden')
        expect(wrapper.classes()).toContain('border-3')
        expect(wrapper.classes()).toContain('border-brutal')
        expect(wrapper.classes()).toContain('shadow-brutal')
        expect(wrapper.classes()).toContain('rounded-brutal')
    })

    it('applies size variant classes', async () => {
        const sizes = [
            { size: 'sm' as const, expectedClass: 'h-48' },
            { size: 'md' as const, expectedClass: 'h-64' },
            { size: 'lg' as const, expectedClass: 'h-96' },
            { size: 'full' as const, expectedClass: 'h-full' },
        ]

        const wrapper = mount(Carousel, { ...localeProvide })
        for (const { size, expectedClass } of sizes) {
            await wrapper.setProps({ size } as any)
            expect(wrapper.classes()).toContain(expectedClass)
        }
    })

    it('轨道就绪后默认提供前后按钮', async () => {
        const wrapper = mount(Carousel, { ...localeProvide })
        await nextTick()
        const buttons = wrapper.findAll('button[aria-label]')
        const arrowButtons = buttons.filter(b =>
            b.attributes('aria-label') === 'Previous slide' ||
            b.attributes('aria-label') === 'Next slide'
        )
        expect(arrowButtons.length).toBe(2)
        for (const button of arrowButtons) {
            expect(button.get('svg').attributes('aria-hidden')).toBe('true')
        }
    })

    it('hides arrows when showArrows=false', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { showArrows: false },
        })
        await nextTick()
        const buttons = wrapper.findAll('button[aria-label]')
        const arrowButtons = buttons.filter(b =>
            b.attributes('aria-label') === 'Previous slide' ||
            b.attributes('aria-label') === 'Next slide'
        )
        expect(arrowButtons.length).toBe(0)
    })

    it('applies custom class', () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { class: 'custom-carousel' },
        })
        expect(wrapper.classes()).toContain('custom-carousel')
    })

    it('exposes the active pagination dot as the displayed slide', async () => {
        const wrapper = mount(Carousel, { ...localeProvide })
        await nextTick()
        const dots = wrapper.findAll('button[aria-label^="Go to slide"]')
        expect(dots).toHaveLength(3)
        expect(dots[0].attributes('aria-current')).toBe('true')
        expect(dots[1].attributes('aria-current')).toBeUndefined()

        await dots[1].trigger('click')
        expect(mockCarouselState.scrollTo).toHaveBeenCalledWith(1, false)
        mockCarouselState.selectedIndex = 1
        mockCarouselState.onSelect?.()
        await nextTick()

        expect(dots[0].attributes('aria-current')).toBeUndefined()
        expect(dots[1].attributes('aria-current')).toBe('true')
        wrapper.unmount()
    })

    it('renders slot content', () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            slots: {
                default: '<div class="slide-content">Slide 1</div>',
            },
        })
        expect(wrapper.find('.slide-content').exists()).toBe(true)
        expect(wrapper.text()).toContain('Slide 1')
    })
})

describe('CarouselItem', () => {
    it('renders with default classes', () => {
        const wrapper = mount(CarouselItem)
        expect(wrapper.classes()).toContain('flex-none')
        expect(wrapper.classes()).toContain('w-full')
        expect(wrapper.classes()).toContain('h-full')
    })

    it('applies custom class', () => {
        const wrapper = mount(CarouselItem, {
            props: { class: 'custom-item' },
        })
        expect(wrapper.classes()).toContain('custom-item')
        expect(wrapper.classes()).toContain('flex-none')
    })

    it('keeps incoming width/height classes over preset ones via twMerge', () => {
        const wrapper = mount(CarouselItem, {
            props: { class: 'w-1/2 h-64' },
        })
        expect(wrapper.classes()).toContain('w-1/2')
        expect(wrapper.classes()).toContain('h-64')
        expect(wrapper.classes()).not.toContain('w-full')
        expect(wrapper.classes()).not.toContain('h-full')
    })

    it('renders WAI-ARIA slide semantics by default', () => {
        const wrapper = mount(CarouselItem)
        expect(wrapper.attributes('role')).toBe('group')
        expect(wrapper.attributes('aria-roledescription')).toBe('幻灯片')
        expect(wrapper.attributes('aria-hidden')).toBeUndefined()
    })

    it('reflects ariaHidden prop as aria-hidden', () => {
        const wrapper = mount(CarouselItem, { props: { ariaHidden: true } })
        expect(wrapper.attributes('aria-hidden')).toBe('true')
        expect(wrapper.attributes('inert')).toBeDefined()
    })

    it('renders slot content', () => {
        const wrapper = mount(CarouselItem, {
            slots: { default: 'Item content' },
        })
        expect(wrapper.text()).toBe('Item content')
    })
})

describe('Carousel programmatic control (defineExpose)', () => {
    it('exposes scrollPrev, scrollNext, scrollTo as functions', () => {
        const wrapper = mount(Carousel, { ...localeProvide })
        expect(typeof wrapper.vm.scrollPrev).toBe('function')
        expect(typeof wrapper.vm.scrollNext).toBe('function')
        expect(typeof wrapper.vm.scrollTo).toBe('function')
    })

    it('exposes selectedIndex as a readable value', () => {
        const wrapper = mount(Carousel, { ...localeProvide })
        expect(wrapper.vm.selectedIndex).toBe(0)
    })

    it('exposes canScrollPrev and canScrollNext as readable values', () => {
        const wrapper = mount(Carousel, { ...localeProvide })
        expect(typeof wrapper.vm.canScrollPrev).toBe('boolean')
        expect(typeof wrapper.vm.canScrollNext).toBe('boolean')
    })

    it('calling exposed scroll methods does not throw when embla is unavailable', () => {
        const wrapper = mount(Carousel, { ...localeProvide })
        expect(() => {
            ;(wrapper.vm as any).scrollPrev()
            ;(wrapper.vm as any).scrollNext()
            ;(wrapper.vm as any).scrollTo(0)
        }).not.toThrow()
    })
})

describe('Carousel indicators and thumbnails', () => {
    it('renders only autoplay dots when showDots and dots indicator coexist', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: {
                showDots: true,
                autoplay: true,
                autoplayIndicator: { type: 'dots' },
            },
        })
        // showDots 按钮组被排除，仅 autoplay dots（div）渲染，避免两组重叠
        await nextTick()
        expect(wrapper.findAll('button[aria-label^="Go to slide"]')).toHaveLength(0)
        expect(wrapper.findAll('[data-slot="carousel-indicator"] > div')).toHaveLength(3)
        wrapper.unmount()
    })

    it('falls back to showDots buttons when dots indicator exists but autoplay is off', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: {
                showDots: true,
                autoplay: false,
                autoplayIndicator: { type: 'dots' },
            },
        })
        await nextTick()
        expect(wrapper.findAll('button[aria-label^="Go to slide"]')).toHaveLength(3)
        expect(wrapper.findAll('[data-slot="carousel-indicator"] > div')).toHaveLength(0)
    })

    it('根据播放配置将进度显示在画面上方或底栏下方', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { autoplay: true, autoplayIndicator: { type: 'progress' } },
        })
        await nextTick()
        const track = wrapper.get('[data-slot="carousel-progress"]')
        expect(track.attributes('aria-hidden')).toBe('true')
        expect(track.classes()).toContain('row-start-1')
        await wrapper.setProps({ autoplayIndicator: { type: 'progress', position: 'bottom' } })
        expect(track.classes()).toContain('row-start-5')
        wrapper.unmount()
    })

    it('restarts autoplay and its progress indicator when loop is enabled at the end', async () => {
        const autoplayDelay = 100
        const progressStep = autoplayDelay / 2
        vi.useFakeTimers()
        mockCarouselState.canScrollNext = false
        mockCarouselState.selectedIndex = 2
        mockCarouselState.reInit.mockImplementation(options => { mockCarouselState.canScrollNext = !!options?.loop })
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: {
                autoplay: true,
                autoplayDelay,
                autoplayIndicator: { type: 'progress' },
            },
        })

        try {
            await nextTick()
            const progress = wrapper.find('.h-full.bg-brutal-primary')
            await vi.advanceTimersByTimeAsync(autoplayDelay)
            await nextTick()
            expect(mockCarouselState.scrollNext).not.toHaveBeenCalled()
            expect(progress.attributes('style')).toContain('width: 0%')

            await wrapper.setProps({ loop: true })
            await vi.advanceTimersByTimeAsync(progressStep)
            await nextTick()
            expect(progress.attributes('style')).toContain('width: 50%')

            await vi.advanceTimersByTimeAsync(progressStep)
            await nextTick()
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)
        } finally {
            wrapper.unmount()
        }
    })

    it('positions dots indicator at top when position=top', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: {
                autoplay: true,
                autoplayIndicator: { type: 'dots', position: 'top' },
            },
        })
        await nextTick()
        const dot = wrapper.find('[data-slot="carousel-indicator"] > div')
        expect(dot.exists()).toBe(true)
        const container = (dot.element.parentElement as HTMLElement | null)
        expect(container?.className).toContain('row-start-1')
        wrapper.unmount()
    })

    it('applies thumbnails.gap to thumbnail container style', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { thumbnails: { show: true, gap: 16 } },
        })
        await nextTick()
        const container = wrapper.findAll('div').find(el =>
            el.classes().includes('flex') &&
            el.classes().includes('overflow-auto') &&
            (el.attributes('style') || '').includes('gap: 16px')
        )
        expect(container).toBeDefined()
    })

    it('highlights current thumbnail by default', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { thumbnails: { show: true } },
        })
        await nextTick()
        const buttons = wrapper.findAll('button[aria-label^="Go to slide"]')
        expect(buttons).toHaveLength(3)
        expect(buttons[0].classes()).toContain('[&>div]:bg-brutal-primary')
        expect(buttons[1].classes()).not.toContain('[&>div]:bg-brutal-primary')
    })

    it('skips current thumbnail highlight when highlightCurrent=false', async () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { thumbnails: { show: true, highlightCurrent: false } },
        })
        await nextTick()
        const buttons = wrapper.findAll('button[aria-label^="Go to slide"]')
        expect(buttons[0].classes()).not.toContain('[&>div]:bg-brutal-primary')
        expect(buttons[0].classes()).not.toContain('shadow-brutal')
    })

    it('exposes parallax opacity CSS variable when opacity enabled', () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { parallax: { enabled: true, opacity: true } },
        })
        expect(wrapper.attributes('style')).toContain('--parallax-opacity: 0')
    })

    it('sets parallax opacity to 1 when opacity disabled', () => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: { parallax: { enabled: true } },
        })
        expect(wrapper.attributes('style')).toContain('--parallax-opacity: 1')
    })
})

describe('Carousel autoplay interaction pause', () => {
    const AUTOPLAY_DELAY = 100
    const PAUSE_OBSERVATION_WINDOW = AUTOPLAY_DELAY * 2
    const RESUME_OBSERVATION_WINDOW = AUTOPLAY_DELAY

    const mountAutoplayCarousel = async (autoplayIndicator?: { type: 'fraction' | 'progress'; pauseOnHover?: boolean }) => {
        const wrapper = mount(Carousel, {
            ...localeProvide,
            props: {
                autoplay: true,
                autoplayDelay: AUTOPLAY_DELAY,
                loop: true,
                autoplayIndicator,
            },
            slots: {
                default: '<button type="button" class="slide-control">Slide control</button>',
            },
        })
        await nextTick()
        return wrapper
    }

    it('暂停保留用户意图，显式继续后重新进入画面才暂停', async () => {
        vi.useFakeTimers()
        const wrapper = await mountAutoplayCarousel()
        const control = wrapper.get('button[aria-label="Pause autoplay"]')
        const frame = wrapper.element
        try {
            frame.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
            await control.trigger('focusin')
            await control.trigger('click')
            expect(control.attributes('aria-label')).toBe('Resume autoplay')
            frame.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
            await control.trigger('focusout', { relatedTarget: document.body })
            await wrapper.setProps({ autoplayDelay: PAUSE_OBSERVATION_WINDOW, loop: false })
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).not.toHaveBeenCalled()
            frame.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
            await control.trigger('focusin')
            await control.trigger('click')
            expect(control.attributes('aria-label')).toBe('Pause autoplay')
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledOnce()
            await control.trigger('pointerleave', { pointerType: 'mouse', relatedTarget: wrapper.get('.slide-control').element })
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledOnce()
            frame.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
            frame.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }))
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(2)
        } finally {
            wrapper.unmount()
        }
    })

    it('自动播放到达末页后支持从头播放，关闭或间隔越界时隐藏操作', async () => {
        vi.useFakeTimers()
        const wrapper = await mountAutoplayCarousel()
        try {
            mockCarouselState.canScrollNext = false
            mockCarouselState.selectedIndex = 2
            mockCarouselState.onSelect?.()
            await nextTick()
            mockCarouselState.scrollTo.mockImplementation(index => {
                mockCarouselState.canScrollNext = true
                mockCarouselState.selectedIndex = index
                mockCarouselState.onSelect?.()
            })
            const control = wrapper.get('button[aria-label="Restart autoplay"]')
            await control.trigger('click')
            expect(mockCarouselState.scrollTo).toHaveBeenCalledWith(0, false)
            expect(control.attributes('aria-label')).toBe('Pause autoplay')
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledOnce()
            await wrapper.setProps({ autoplayDelay: 0 })
            expect(wrapper.find('button[title]').exists()).toBe(false)
            await wrapper.setProps({ autoplayDelay: AUTOPLAY_DELAY, autoplay: false })
            expect(wrapper.find('button[title]').exists()).toBe(false)
        } finally {
            wrapper.unmount()
        }
    })

    it('仅进度条需要采样，指示器切换保留本轮翻页时间', async () => {
        vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] })
        const wrapper = await mountAutoplayCarousel({ type: 'fraction' })
        try {
            expect(vi.getTimerCount()).toBe(1)
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY / 2)
            await wrapper.setProps({ autoplayIndicator: { type: 'progress' } })
            expect(wrapper.get('.h-full.bg-brutal-primary').attributes('style')).toContain('width: 50%')
            expect(vi.getTimerCount()).toBe(2)
            await wrapper.setProps({ autoplayIndicator: { type: 'dots' } })
            expect(vi.getTimerCount()).toBe(1)
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY / 2)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledOnce()
        } finally {
            wrapper.unmount()
        }
    })

    it('clears autoplay and progress timers when the delay exceeds the browser limit', async () => {
        vi.useFakeTimers()
        const overflowDelay = 2 ** 31
        const wrapper = await mountAutoplayCarousel({ type: 'progress' })
        const progress = wrapper.get('.h-full.bg-brutal-primary')
        const progressStep = AUTOPLAY_DELAY / 2

        try {
            await vi.advanceTimersByTimeAsync(progressStep)
            expect(progress.attributes('style')).toContain('width: 50%')

            await wrapper.setProps({ autoplayDelay: overflowDelay })
            expect(vi.getTimerCount()).toBe(0)
            expect(progress.attributes('style')).toContain('width: 0%')
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).not.toHaveBeenCalled()

            await wrapper.setProps({ autoplayDelay: AUTOPLAY_DELAY })
            await vi.advanceTimersByTimeAsync(progressStep)
            expect(progress.attributes('style')).toContain('width: 50%')
            await vi.advanceTimersByTimeAsync(progressStep)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledOnce()
        } finally {
            wrapper.unmount()
        }
    })

    it.each(['interaction first', 'visibility first'] as const)('resumes progress and autoplay after visibility and interaction pauses end (%s)', async (first) => {
        vi.useFakeTimers()
        const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
        const setVisibility = (state: DocumentVisibilityState) => {
            visibility.mockReturnValue(state)
            document.dispatchEvent(new Event('visibilitychange'))
        }
        const wrapper = await mountAutoplayCarousel({ type: 'progress', pauseOnHover: true })
        const frame = wrapper.element
        const nextButton = wrapper.get('button[aria-label="Next slide"]')
        const progress = wrapper.get('.h-full.bg-brutal-primary')
        const progressStep = AUTOPLAY_DELAY / 2

        try {
            await vi.advanceTimersByTimeAsync(progressStep)
            expect(progress.attributes('style')).toContain('width: 50%')

            if (first === 'visibility first') setVisibility('hidden')
            frame.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
            await nextButton.trigger('focusin')
            if (first === 'interaction first') setVisibility('hidden')

            await wrapper.setProps({ autoplayDelay: PAUSE_OBSERVATION_WINDOW })
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).not.toHaveBeenCalled()
            expect(progress.attributes('style')).toContain('width: 0%')

            if (first === 'interaction first') setVisibility('visible')
            frame.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
            await nextButton.trigger('focusout', { relatedTarget: document.body })
            if (first === 'visibility first') {
                await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
                expect(mockCarouselState.scrollNext).not.toHaveBeenCalled()
                expect(progress.attributes('style')).toContain('width: 0%')
                setVisibility('visible')
            }

            await vi.advanceTimersByTimeAsync(RESUME_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).not.toHaveBeenCalled()
            expect(progress.attributes('style')).toContain('width: 50%')
            await vi.advanceTimersByTimeAsync(RESUME_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)
        } finally {
            wrapper.unmount()
        }
    })

    it('pauses for keyboard focus, keeps pausing across internal focus changes, then resumes after focus leaves', async () => {
        vi.useFakeTimers()
        const wrapper = await mountAutoplayCarousel({ type: 'fraction', pauseOnHover: false })
        const nextButton = wrapper.get('button[aria-label="Next slide"]')
        const slideControl = wrapper.get('button.slide-control')

        try {
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusin')
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusout', { relatedTarget: slideControl.element })
            await slideControl.trigger('focusin')
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await slideControl.trigger('focusout', { relatedTarget: document.body })
            await vi.advanceTimersByTimeAsync(RESUME_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(2)
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps autoplay paused until both hover and focus have ended', async () => {
        vi.useFakeTimers()
        const wrapper = await mountAutoplayCarousel()
        const frame = wrapper.element
        const nextButton = wrapper.get('button[aria-label="Next slide"]')

        try {
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusin')
            await frame.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }))
            await frame.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }))
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusout', { relatedTarget: document.body })
            await vi.advanceTimersByTimeAsync(RESUME_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(2)
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps autoplay paused when the delay changes while focus remains inside', async () => {
        vi.useFakeTimers()
        const wrapper = await mountAutoplayCarousel()
        const nextButton = wrapper.get('button[aria-label="Next slide"]')

        try {
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusin')
            await wrapper.setProps({ autoplayDelay: PAUSE_OBSERVATION_WINDOW })
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusout', { relatedTarget: document.body })
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(2)
        } finally {
            wrapper.unmount()
        }
    })

    it('does not resume after stopAutoplay is called while focus pauses playback', async () => {
        vi.useFakeTimers()
        const wrapper = await mountAutoplayCarousel()
        const nextButton = wrapper.get('button[aria-label="Next slide"]')

        try {
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusin')
            ;(wrapper.vm as { stopAutoplay: () => void }).stopAutoplay()
            await nextButton.trigger('focusout', { relatedTarget: document.body })
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)
        } finally {
            wrapper.unmount()
        }
    })

    it('keeps focus pause across reduced-motion changes and respects the active preference', async () => {
        vi.useFakeTimers()
        let reducedMotion = false
        let onChange: ((event: MediaQueryListEvent) => void) | undefined
        const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation(() => ({
            matches: reducedMotion,
            media: '(prefers-reduced-motion: reduce)',
            onchange: null,
            addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
                onChange = listener as (event: MediaQueryListEvent) => void
            },
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => true,
        }) as MediaQueryList)
        const wrapper = await mountAutoplayCarousel()
        const nextButton = wrapper.get('button[aria-label="Next slide"]')

        const setReducedMotion = (matches: boolean) => {
            reducedMotion = matches
            const event = new Event('change') as MediaQueryListEvent
            Object.defineProperty(event, 'matches', { value: matches })
            onChange?.(event)
        }

        try {
            await vi.advanceTimersByTimeAsync(AUTOPLAY_DELAY)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusin')
            setReducedMotion(true)
            await nextTick()
            setReducedMotion(false)
            await nextTick()
            await vi.advanceTimersByTimeAsync(PAUSE_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(1)

            await nextButton.trigger('focusout', { relatedTarget: document.body })
            await vi.advanceTimersByTimeAsync(RESUME_OBSERVATION_WINDOW)
            expect(mockCarouselState.scrollNext).toHaveBeenCalledTimes(2)
        } finally {
            wrapper.unmount()
            matchMedia.mockRestore()
        }
    })
})
