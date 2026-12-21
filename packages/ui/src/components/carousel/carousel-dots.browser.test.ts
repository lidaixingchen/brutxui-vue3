import { expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import Carousel from './Carousel.vue'
import CarouselItem from './CarouselItem.vue'
import '../../../dist/styles.css'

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
