import { expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import Carousel from './Carousel.vue'
import CarouselItem from './CarouselItem.vue'
import '../../../dist/styles.css'

const indicatorSlides = 24
const narrowFrame = 240

it('根据实际可翻页数切换导航，空内容和单页保持静止', async () => {
    const count = ref(0)
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h(Carousel, {
                size: 'sm', loop: true, autoplay: true, autoplayIndicator: { type: 'fraction' },
            }, {
                default: () => Array.from({ length: count.value }, (_, index) =>
                    h(CarouselItem, { key: index, class: 'w-1/2' }, () => String(index + 1))),
            })
        },
    })
    const previous = page.getByRole('button', { name: 'Previous slide' })
    const next = page.getByRole('button', { name: 'Next slide' })
    const navigation = () => wrapper.element.querySelectorAll('button, bdi').length
    try {
        await expect.poll(navigation).toBe(0)
        count.value = 1
        await nextTick()
        expect(navigation()).toBe(0)
        count.value = 4
        await expect.element(previous).toBeEnabled()
        await expect.element(next).toBeEnabled()
        expect(wrapper.element.querySelector('bdi')).not.toBeNull()
        count.value = 2
        await expect.poll(navigation).toBe(0)
        count.value = 4
        await expect.element(previous).toBeEnabled()
        await expect.element(next).toBeEnabled()
    } finally {
        wrapper.unmount()
    }
})

it('图片宽度不足以循环时按轨道实际边界启用按钮', async () => {
    const slides = ['相机', '镜头']
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h(Carousel, { size: 'sm', loop: true }, {
                default: () => slides.map(label =>
                    h(CarouselItem, { key: label, style: { width: '70%' } }, () => label)),
            })
        },
    })
    const previous = page.getByRole('button', { name: 'Previous slide' })
    const next = page.getByRole('button', { name: 'Next slide' })
    try {
        await expect.element(previous).toBeDisabled()
        await expect.element(next).toBeEnabled()
        await next.click()
        await expect.element(previous).toBeEnabled()
        await expect.element(next).toBeDisabled()
    } finally {
        wrapper.unmount()
    }
})

function mountIndicators(type: 'fraction' | 'dots' | 'progress', position: 'top' | 'bottom', width = narrowFrame) {
    return mount({
        setup() {
            provideLocale(en)
            return () => h('div', { style: { width: `${width}px` } }, [
                h(Carousel, { class: 'h-24', loop: true, autoplay: true, autoplayIndicator: { type, position } }, {
                    default: () => Array.from({ length: indicatorSlides }, (_, index) =>
                        h(CarouselItem, { key: index }, () => String(index + 1))),
                }),
            ])
        },
    })
}

it.each(['top', 'bottom'] as const)('窄栏独立显示进度条并留出操作区（%s）', async (position) => {
    const wrapper = mountIndicators('progress', position)
    try {
        const track = () => wrapper.element.querySelector('[data-slot="carousel-progress"]')
        await expect.poll(track).not.toBeNull()
        const rect = track()!.getBoundingClientRect()
        expect(rect.height).toBeGreaterThan(0)
        const firstSlide = page.getByText('1', { exact: true }).element().getBoundingClientRect()
        expect(rect.width).toBeCloseTo(firstSlide.width)
        const buttons = Array.from(wrapper.element.querySelectorAll('button'))
        expect(buttons.length).toBeGreaterThan(0)
        for (const box of [firstSlide, ...buttons.map(button => button.getBoundingClientRect())]) {
            if (position === 'top') expect(rect.bottom).toBeLessThanOrEqual(box.top)
            else expect(rect.top).toBeGreaterThanOrEqual(box.bottom)
        }
    } finally {
        wrapper.unmount()
    }
})

it('两位数页码与当前页点在窄栏里都能完整显示', async () => {
    const compactWidth = 192
    const wrapper = mountIndicators('fraction', 'bottom', compactWidth)
    try {
        const last = page.getByRole('button', { name: `Go to slide ${indicatorSlides}` })
        await userEvent.click(page.getByRole('button', { name: 'Previous slide' }))
        await expect.element(last).toHaveAttribute('aria-current', 'true')
        const strip = last.element().parentElement!.getBoundingClientRect()
        const dot = last.element().getBoundingClientRect()
        expect(dot.left).toBeGreaterThanOrEqual(strip.left)
        expect(dot.right).toBeLessThanOrEqual(strip.right)
        const fraction = page.getByText(`${indicatorSlides} / ${indicatorSlides}`, { exact: true })
        const label = fraction.element().getBoundingClientRect()
        expect(label.top >= dot.bottom || label.left >= dot.right).toBe(true)
    } finally {
        wrapper.unmount()
    }
})

it.each(['top', 'bottom'] as const)('轮播在 %s 展示完整页码并为导航页点留出空间', async position => {
    const wrapper = mountIndicators('fraction', position)
    try {
        const fraction = page.getByText(`1 / ${indicatorSlides}`, { exact: true })
        await expect.element(fraction).toBeInTheDocument()
        const bounds = wrapper.element.getBoundingClientRect()
        const label = fraction.element().closest('[aria-hidden="true"]')!.getBoundingClientRect()
        const dot = page.getByRole('button', { name: 'Go to slide 1', exact: true }).element()
        const strip = dot.parentElement!.getBoundingClientRect()
        expect(label.top).toBeGreaterThan(bounds.top)
        expect(label.bottom).toBeLessThan(bounds.bottom)
        expect(label.top > bounds.top + bounds.height / 2).toBe(position === 'bottom')
        expect(label.bottom <= strip.top || label.left >= strip.right).toBe(true)
        const arrow = page.getByRole('button', { name: 'Next slide' }).element().getBoundingClientRect()
        expect(label.right <= arrow.left || label.bottom <= arrow.top || label.top >= arrow.bottom).toBe(true)
    } finally {
        wrapper.unmount()
    }
})

it.each(['top', 'bottom'] as const)('窄屏轮播在 %s 显示首末张对应的自动播放页点', async position => {
    const wrapper = mountIndicators('dots', position)
    try {
        const active = () => wrapper.element.querySelector('[aria-hidden="true"] [aria-current="true"]')
        const visible = () => {
            const bounds = wrapper.element.getBoundingClientRect()
            const dot = active()?.getBoundingClientRect()
            return dot && dot.left > bounds.left && dot.right < bounds.right
        }
        await expect.poll(visible).toBe(true)
        const first = active()
        await userEvent.click(page.getByRole('button', { name: 'Previous slide' }))
        await expect.poll(() => active()).not.toBe(first)
        await expect.poll(visible).toBe(true)
    } finally {
        wrapper.unmount()
    }
})

it.each([false, true])('轮播继承阅读方向，切换方向时保留当前画面和页点（循环 %s）', async loop => {
    const labels = ['封面', '目录', '正文']
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h('section', { dir: 'rtl' }, [
                h(Carousel, { size: 'sm', loop }, {
                    default: () => labels.map(label => h(CarouselItem, { key: label }, () => label)),
                }),
            ])
        },
    })
    try {
        const next = page.getByRole('button', { name: 'Next slide' })
        const previous = page.getByRole('button', { name: 'Previous slide' })
        const second = page.getByRole('button', { name: 'Go to slide 2' })
        const visibleSlide = () => {
            const frame = wrapper.element.getBoundingClientRect()
            return document.elementFromPoint(frame.left + frame.width / 2, frame.top + frame.height / 2)
                ?.closest('[aria-roledescription="slide"]')?.textContent
        }
        const nextIsLeft = () => next.element().getBoundingClientRect().left < previous.element().getBoundingClientRect().left
        await expect.poll(visibleSlide).toBe(labels[0])
        await userEvent.click(next)
        await expect.element(second).toHaveAttribute('aria-current', 'true')
        await expect.poll(visibleSlide).toBe(labels[1])
        expect(nextIsLeft()).toBe(true)
        expect(next.element().querySelector('.lucide-chevron-left')).toBeTruthy()
        expect(previous.element().querySelector('.lucide-chevron-right')).toBeTruthy()

        wrapper.element.setAttribute('dir', 'ltr')
        await expect.poll(visibleSlide).toBe(labels[1])
        await expect.element(second).toHaveAttribute('aria-current', 'true')
        expect(nextIsLeft()).toBe(false)
        expect(next.element().querySelector('.lucide-chevron-right')).toBeTruthy()
        expect(previous.element().querySelector('.lucide-chevron-left')).toBeTruthy()
        await userEvent.click(previous)
        await expect.poll(visibleSlide).toBe(labels[0])
    } finally {
        wrapper.unmount()
    }
})

it.each([
    { length: 3, height: 'h-48' },
    { length: 20, height: 'h-48' },
    { length: 20, height: 'h-24' },
])('窄幅轮播在 $height 高度下的 $length 个页点与翻页箭头保持独立', async ({ length, height }) => {
    const fixtureWidth = 234
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h('div', { style: { width: `${fixtureWidth}px` } }, [
                h(Carousel, { size: 'sm', loop: true, class: height }, {
                    default: () => Array.from({ length }, (_, index) => h(CarouselItem, { key: index }, () => String(index + 1))),
                }),
            ])
        },
    })
    try {
        const firstDot = page.getByRole('button', { name: 'Go to slide 1', exact: true })
        const lastDot = page.getByRole('button', { name: `Go to slide ${length}`, exact: true })
        const previous = page.getByRole('button', { name: 'Previous slide' })
        const next = page.getByRole('button', { name: 'Next slide' })
        await expect.element(firstDot).toHaveAttribute('aria-current', 'true')
        await expect.element(lastDot).toBeInTheDocument()
        const dots = Array.from(firstDot.element().parentElement!.children)
        expect(new Set(dots.map(dot => dot.getBoundingClientRect().top)).size).toBe(1)
        const firstDotBounds = firstDot.element().getBoundingClientRect()
        const lastDotBounds = lastDot.element().getBoundingClientRect()
        for (const arrow of [previous.element(), next.element()]) {
            const bounds = arrow.getBoundingClientRect()
            const scroller = firstDot.element().parentElement!.getBoundingClientRect()
            expect(bounds.bottom <= scroller.top || bounds.right <= scroller.left || bounds.left >= scroller.right).toBe(true)
            for (const x of [bounds.left + 2, bounds.right - 2]) {
                expect(document.elementFromPoint(x, bounds.bottom - 2)?.closest('button')).toBe(arrow)
            }
        }
        if (length === 3) {
            const wrapperBounds = wrapper.element.getBoundingClientRect()
            expect((firstDotBounds.left + lastDotBounds.right) / 2).toBeCloseTo((wrapperBounds.left + wrapperBounds.right) / 2, 0)
        }

        await userEvent.click(previous)
        await expect.element(lastDot).toHaveAttribute('aria-current', 'true')
        const selectedBounds = lastDot.element().getBoundingClientRect()
        expect(selectedBounds.right).toBeLessThanOrEqual(wrapper.element.getBoundingClientRect().right)
        await userEvent.click(next)
        await expect.element(firstDot).toHaveAttribute('aria-current', 'true')
        expect(firstDot.element().getBoundingClientRect().left).toBeGreaterThanOrEqual(wrapper.element.getBoundingClientRect().left)
    } finally {
        wrapper.unmount()
    }
})

const smallestFrame = 96

it.each(['ltr', 'rtl'] as const)('在 %s 窄栏按整颗页点展示，Tab 切换焦点后可以直接确认', async direction => {
    const labels = Array.from({ length: indicatorSlides }, (_, index) => String(index + 1))
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h('div', { dir: direction, style: { width: `${narrowFrame}px` } }, [
                h(Carousel, { size: 'sm', loop: true }, {
                    default: () => labels.map(label => h(CarouselItem, { key: label }, () => label)),
                }),
            ])
        },
    })
    try {
        const first = page.getByRole('button', { name: 'Go to slide 1', exact: true })
        const second = page.getByRole('button', { name: 'Go to slide 2', exact: true })
        await expect.element(first).toHaveAttribute('aria-current', 'true')
        const strip = first.element().parentElement!
        const positions = () => {
            const area = strip.getBoundingClientRect()
            const dots = Array.from(strip.children, item => item.getBoundingClientRect())
            return dots.filter(dot => dot.left < area.right && dot.right > area.left)
        }
        const complete = () => {
            const area = strip.getBoundingClientRect()
            return positions().every(dot => dot.left >= area.left && dot.right <= area.right)
        }
        expect(positions().length).toBeGreaterThan(1)
        expect(complete()).toBe(true)
        const panel = wrapper.element as HTMLElement
        panel.style.width = `${smallestFrame}px`
        await expect.poll(() => positions().length).toBe(1)
        expect(complete()).toBe(true)
        const firstButton = first.element() as HTMLButtonElement
        firstButton.focus()
        await userEvent.tab()
        await expect.element(second).toHaveFocus()
        await expect.poll(complete).toBe(true)
        const target = second.element().getBoundingClientRect()
        expect(document.elementFromPoint(target.x + target.width / 2, target.y + target.height / 2)?.closest('button')).toBe(second.element())
        await userEvent.keyboard('{Enter}')
        await expect.element(second).toHaveAttribute('aria-current', 'true')
        const active = page.getByRole('button', { name: 'Previous slide' })
        await active.click()
        await expect.element(first).toHaveAttribute('aria-current', 'true')
        await expect.poll(complete).toBe(true)
    } finally {
        wrapper.unmount()
    }
})

it.each([
    { position: undefined, height: undefined },
    { position: 'top', height: 'h-24' },
    { position: 'bottom', height: 'h-24' },
    { position: 'bottom', height: undefined },
] as const)('短内容保留完整操作区并分开显示页码和导航（$position，$height）', async ({ position, height }) => {
    const compactWidth = 112
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h('div', { style: { width: `${compactWidth}px` } }, [
                h(Carousel, {
                    loop: true,
                    class: height,
                    autoplay: !!position,
                    autoplayIndicator: position && { type: 'fraction', position },
                }, {
                    default: () => Array.from({ length: indicatorSlides }, (_, index) =>
                        h(CarouselItem, { key: index }, () => h('a', {
                            href: '#print', class: 'grid h-9 place-items-center',
                        }, String(index + 1)))),
                }),
            ])
        },
    })
    try {
        const dot = page.getByRole('button', { name: 'Go to slide 1', exact: true })
        await expect.element(dot).toHaveAttribute('aria-current', 'true')
        const link = page.getByRole('link', { name: '1', exact: true })
        const rect = link.element().getBoundingClientRect()
        const viewport = link.element().parentElement!.parentElement!.parentElement!.getBoundingClientRect()
        expect(rect.top).toBeGreaterThanOrEqual(viewport.top)
        expect(rect.bottom).toBeLessThanOrEqual(viewport.bottom)
        expect(dot.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(viewport.bottom)
        expect(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('a')).toBe(link.element())
        const frame = wrapper.element.firstElementChild!
        const layout = dot.element().parentElement!.parentElement!
        expect(layout.clientHeight).toBe(frame.clientHeight)
        if (position) {
            const label = wrapper.element.querySelector('bdi')!
            expect(label.getClientRects()).toHaveLength(1)
            const fraction = label.getBoundingClientRect()
            expect(fraction.bottom <= viewport.top || fraction.top >= viewport.bottom).toBe(true)
        }
    } finally {
        wrapper.unmount()
    }
})

it.each(['top', 'bottom'] as const)('播放控制与 %s 页码共享窄栏时完整保留当前页点', async position => {
    const compactWidth = 96
    const wrapper = mountIndicators('fraction', position, compactWidth)
    try {
        const control = page.getByRole('button', { name: 'Pause autoplay' })
        await expect.element(control).toBeVisible()
        const dot = page.getByRole('button', { name: 'Go to slide 1', exact: true }).element()
        const strip = dot.parentElement!.getBoundingClientRect()
        const rect = dot.getBoundingClientRect()
        expect(rect.left).toBeGreaterThanOrEqual(strip.left)
        expect(rect.right).toBeLessThanOrEqual(strip.right)
        const button = control.element().getBoundingClientRect()
        expect(document.elementFromPoint(button.x + button.width / 2, button.y + button.height / 2)).toBe(control.element())
        await control.click()
        await expect.element(page.getByRole('button', { name: 'Resume autoplay' })).toBeVisible()
    } finally {
        wrapper.unmount()
    }
})

it('播放和翻页按钮退出时保留键盘位置，尊重外部主动聚焦', async () => {
    const autoplay = ref(true)
    const dots = ref(true)
    const count = ref(2)
    const carousel = ref<InstanceType<typeof Carousel>>()
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h('div', [
                h(Carousel, { ref: carousel, size: 'sm', autoplay: autoplay.value, showDots: dots.value, ariaLabel: 'Posters' }, {
                    default: () => Array.from({ length: count.value }, (_, index) =>
                        h(CarouselItem, { key: index }, () => String(index + 1))),
                }),
                h('a', { href: '#end' }, 'After'),
            ])
        },
    })
    try {
        const play = page.getByRole('button', { name: 'Pause autoplay' })
        const next = page.getByRole('button', { name: 'Next slide' })
        const first = page.getByRole('button', { name: 'Go to slide 1' })
        const last = page.getByRole('button', { name: 'Go to slide 2' })
        const outside = page.getByRole('link', { name: 'After' })
        await expect.element(play).toBeVisible()
        ;(play.element() as HTMLElement).focus()
        autoplay.value = false
        await expect.element(first).toHaveFocus()
        ;(next.element() as HTMLElement).focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(last).toHaveFocus()
        dots.value = false
        await expect.element(page.getByRole('group', { name: 'Posters' })).toHaveFocus()
        carousel.value!.scrollTo(0)
        await expect.element(next).toBeEnabled()
        ;(next.element() as HTMLElement).focus()
        count.value = 1
        ;(outside.element() as HTMLElement).focus()
        await expect.element(next).not.toBeInTheDocument()
        await expect.element(outside).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})
