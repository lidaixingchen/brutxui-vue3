import { computed, inject, provide, readonly, shallowReactive, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
import type { ParallaxEffect } from './types'
import type { UseCarouselReturn } from '@/composables/useCarousel'
import { getIntersectionObserverCtor } from '@/lib/env'

// 轨道减速时残留的不足 1% 的边缘不能成为下一个 Tab 目标。
const SLIDE_VISIBLE_RATIO = 0.01

interface SlideState {
    index: number
    total: number
    hidden: boolean
}

type SlideEffect = Required<Omit<ParallaxEffect, 'enabled'>>

interface CarouselSlides {
    parallax: Readonly<Ref<SlideEffect | undefined>>
    find: (slide: Element) => SlideState | undefined
    focus: () => void
}

const slidesKey: InjectionKey<CarouselSlides> = Symbol('carouselSlides')

export function provideCarouselSlides(
    root: Readonly<Ref<HTMLElement | null>>,
    { emblaRef, scrollSnaps }: Pick<UseCarouselReturn, 'emblaRef' | 'scrollSnaps'>,
    parallax: CarouselSlides['parallax'],
) {
    const slides = shallowRef(new Map<Element, SlideState>())
    provide(slidesKey, {
        parallax,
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

// 仅缩放内容，保证轨道尺寸、相邻项和可见性测量保持稳定。
function animateSlideContent(slide: HTMLElement, effect: SlideEffect) {
    const from: Keyframe = { scale: String(effect.scale) }
    if (effect.opacity) from.opacity = 0
    const timing = { duration: effect.duration, easing: effect.easing }
    try {
        return Array.from(slide.children, child => child.animate([from, {}], timing))
    } catch (error) {
        // Web Animations 仅接受单个有效的缓动函数。浏览器拒绝参数时直接显示内容。
        if (error instanceof TypeError) return []
        throw error
    }
}

export function useCarouselSlide(element: Readonly<Ref<HTMLElement | null>>, hidden: () => boolean | undefined) {
    const slides = inject(slidesKey, undefined)
    const state = computed(() => element.value && slides?.find(element.value))
    const isHidden = computed(() => !!(hidden() || state.value?.hidden))
    watch(isHidden, (value) => {
        const slide = element.value
        if (value && slide?.contains(slide.ownerDocument.activeElement)) slides?.focus()
    })
    const entering = shallowRef(false)
    watch([() => state.value?.hidden, () => slides?.parallax.value], ([outside, effect], [wasOutside], onCleanup) => {
        const slide = element.value
        if (!slide || !effect || !wasOutside || outside !== false || slide.matches(':focus-within')) return

        const animations = animateSlideContent(slide, effect)
        const first = animations[0]
        if (!first) return
        entering.value = true
        const stop = () => {
            first.onfinish = null
            slide.removeEventListener('focusin', stop)
            for (const animation of animations) animation.cancel()
            entering.value = false
        }
        slide.addEventListener('focusin', stop)
        first.onfinish = stop
        onCleanup(stop)
    }, { flush: 'post' })
    return { state, isHidden, entering: readonly(entering) }
}
