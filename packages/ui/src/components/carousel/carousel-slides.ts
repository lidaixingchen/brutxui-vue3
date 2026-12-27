import { computed, inject, provide, shallowReactive, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
import type { UseCarouselReturn } from '@/composables/useCarousel'
import { getIntersectionObserverCtor } from '@/lib/env'

// 轨道减速时残留的不足 1% 的边缘不能成为下一个 Tab 目标。
const SLIDE_VISIBLE_RATIO = 0.01

interface SlideState {
    index: number
    total: number
    hidden: boolean
}

interface CarouselSlides {
    find: (slide: Element) => SlideState | undefined
    focus: () => void
}

const slidesKey: InjectionKey<CarouselSlides> = Symbol('carouselSlides')

export function provideCarouselSlides(
    root: Readonly<Ref<HTMLElement | null>>,
    { emblaRef, scrollSnaps }: Pick<UseCarouselReturn, 'emblaRef' | 'scrollSnaps'>,
) {
    const slides = shallowRef(new Map<Element, SlideState>())
    provide(slidesKey, {
        find: slide => slides.value.get(slide),
        focus: () => root.value?.focus({ preventScroll: true }),
    })

    // 一页可能显示多张幻灯片，滚动位置和图片序号分开计算。
    watch([emblaRef, scrollSnaps], ([viewport], _, onCleanup) => {
        const track = viewport?.firstElementChild
        if (!viewport || !track) return
        const items = Array.from(track.children)
        const current = shallowReactive(new Map<Element, SlideState>())
        const Observer = viewport.ownerDocument.defaultView?.IntersectionObserver ?? getIntersectionObserverCtor()
        const observer = Observer && new Observer(entries => {
            for (const entry of entries) {
                const state = current.get(entry.target)
                if (!state) continue
                const hidden = entry.intersectionRatio < SLIDE_VISIBLE_RATIO
                if (state.hidden !== hidden) current.set(entry.target, { ...state, hidden })
            }
        }, { root: viewport, threshold: SLIDE_VISIBLE_RATIO })
        items.forEach((item, index) => {
            current.set(item, { index, total: items.length, hidden: slides.value.get(item)?.hidden ?? false })
            observer?.observe(item)
        })
        slides.value = current
        onCleanup(() => observer?.disconnect())
    }, { flush: 'post' })
}

export function useCarouselSlide(element: Readonly<Ref<HTMLElement | null>>, hidden: () => boolean | undefined) {
    const slides = inject(slidesKey, undefined)
    const state = computed(() => element.value && slides?.find(element.value))
    const isHidden = computed(() => !!(hidden() || state.value?.hidden))
    watch(isHidden, (value) => {
        const slide = element.value
        if (value && slide?.contains(slide.ownerDocument.activeElement)) slides?.focus()
    })
    return { state, isHidden }
}
