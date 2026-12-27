import { expect, it, onTestFinished } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h } from 'vue'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import { mount } from '@/test/browser-mount'
import Carousel from './Carousel.vue'
import CarouselItem from './CarouselItem.vue'
import '../../../dist/styles.css'

const SLIDE_COUNT = 10
const FRAME_WIDTH = 300
const FRAME_HEIGHT = 220
const COMPACT_HEIGHT = 150

function mountGallery(position: 'left' | 'right' | 'bottom', size: 'full' | 'sm' = 'full') {
    const view = mount({
        setup() {
            provideLocale(en)
            return () => h('section', {
                dir: 'rtl',
                style: { width: `${FRAME_WIDTH}px`, height: `${FRAME_HEIGHT}px` },
            }, [
                h(Carousel, { size, loop: true, thumbnails: { show: true, position } }, {
                    default: () => Array.from({ length: SLIDE_COUNT }, (_, index) =>
                        h(CarouselItem, { key: index }, () => String(index + 1))),
                }),
            ])
        },
    })
    onTestFinished(view.unmount)
    return view.element as HTMLElement
}

it.each(['left', 'right', 'bottom'] as const)('缩略图在 %s 时按内容定宽的父级随栏宽收缩', async position => {
    const panel = mountGallery(position)
    panel.style.width = 'fit-content'
    const host = panel.parentElement!
    host.style.width = `${FRAME_WIDTH}px`
    await expect.element(page.getByRole('button', { name: 'Go to slide 1', exact: true })).toHaveAttribute('aria-current', 'true')
    expect(panel.offsetWidth).toBe(FRAME_WIDTH)
    expect(panel.scrollWidth).toBe(panel.clientWidth)
})

it.each(['left', 'right'] as const)('缩略图在 %s 一侧随画面等高，切换文字方向时保留位置', async position => {
    const panel = mountGallery(position)
    const first = page.getByRole('button', { name: 'Go to slide 1', exact: true })
    await expect.element(first).toHaveAttribute('aria-current', 'true')
    const strip = first.element().parentElement!
    const frame = page.getByRole('button', { name: 'Next slide' }).element().parentElement!
    const correctSide = () => {
        const list = strip.getBoundingClientRect()
        const image = frame.getBoundingClientRect()
        return position === 'left' ? list.right < image.left : image.right < list.left
    }
    await expect.poll(correctSide).toBe(true)
    expect(frame.clientWidth).toBeGreaterThan(strip.clientWidth)
    expect(frame.offsetHeight).toBe(FRAME_HEIGHT)
    expect(strip.offsetHeight).toBe(frame.offsetHeight)
    panel.dir = 'ltr'
    await expect.poll(correctSide).toBe(true)
    expect(strip.scrollHeight).toBeGreaterThan(strip.clientHeight)
})

it('侧边缩略图追踪当前画面，容器变矮和循环回首项时仍可见', async () => {
    const panel = mountGallery('left')
    const last = page.getByRole('button', { name: `Go to slide ${SLIDE_COUNT}` })
    await userEvent.click(page.getByRole('button', { name: 'Previous slide' }))
    await expect.element(last).toHaveAttribute('aria-current', 'true')
    const visible = (button: Element) => {
        const bounds = button.getBoundingClientRect()
        const frame = panel.getBoundingClientRect()
        return bounds.top >= frame.top && bounds.bottom <= frame.bottom
    }
    await expect.poll(() => visible(last.element())).toBe(true)
    panel.style.height = `${COMPACT_HEIGHT}px`
    await expect.poll(() => visible(last.element())).toBe(true)
    await userEvent.click(page.getByRole('button', { name: 'Next slide' }))
    const first = page.getByRole('button', { name: 'Go to slide 1', exact: true })
    await expect.element(first).toHaveAttribute('aria-current', 'true')
    await expect.poll(() => visible(first.element())).toBe(true)
})

it('键盘逐项浏览侧栏时完整显示焦点，确认时切换画面', async () => {
    const panel = mountGallery('right', 'sm')
    const first = page.getByRole('button', { name: 'Go to slide 1', exact: true })
    await expect.element(first).toHaveAttribute('aria-current', 'true')
    const strip = first.element().parentElement!
    strip.tabIndex = -1
    strip.focus()
    const buttons = strip.querySelectorAll('button')
    expect(buttons).toHaveLength(SLIDE_COUNT)
    for (const button of buttons) {
        await userEvent.tab()
        expect(button).toHaveFocus()
        const area = strip.getBoundingClientRect()
        const rect = button.getBoundingClientRect()
        expect(rect.top).toBeGreaterThan(area.top)
        expect(rect.bottom).toBeLessThan(area.bottom)
    }
    expect(panel.scrollWidth).toBeLessThanOrEqual(panel.clientWidth)
    await expect.element(first).toHaveAttribute('aria-current', 'true')
    await userEvent.keyboard('{Enter}')
    await expect.element(buttons[SLIDE_COUNT - 1]!).toHaveAttribute('aria-current', 'true')
})

const NARROW_WIDTH = 176

it.each(['left', 'right'] as const)('宽度变化保留选择，%s 侧栏在窄画面下方显示一行缩略图', async position => {
    const panel = mountGallery(position)
    const last = page.getByRole('button', { name: `Go to slide ${SLIDE_COUNT}` })
    await userEvent.click(page.getByRole('button', { name: 'Previous slide' }))
    await expect.element(last).toHaveAttribute('aria-current', 'true')
    const strip = last.element().parentElement!
    const frame = page.getByRole('button', { name: 'Next slide' }).element().parentElement!
    const visible = () => {
        const viewport = strip.getBoundingClientRect()
        const active = last.element().getBoundingClientRect()
        return active.left >= viewport.left && active.right <= viewport.right
            && active.top >= viewport.top && active.bottom <= viewport.bottom
    }
    panel.style.width = `${NARROW_WIDTH}px`
    await expect.poll(() => strip.getBoundingClientRect().top >= frame.getBoundingClientRect().bottom).toBe(true)
    expect(strip.scrollWidth).toBeGreaterThan(strip.clientWidth)
    expect(strip.scrollHeight).toBeLessThanOrEqual(strip.clientHeight)
    expect(frame.offsetWidth).toBe(NARROW_WIDTH)
    expect(panel.scrollHeight).toBe(FRAME_HEIGHT)
    await expect.poll(visible).toBe(true)
    panel.dir = 'ltr'
    await expect.poll(visible).toBe(true)
    panel.style.width = `${FRAME_WIDTH}px`
    await expect.poll(() => strip.offsetHeight).toBe(FRAME_HEIGHT)
    await expect.poll(visible).toBe(true)
    expect(frame.offsetHeight).toBe(FRAME_HEIGHT)
})

it('底部缩略图保持单行，焦点与选中项使用独立的视觉标记', async () => {
    const panel = mountGallery('bottom', 'sm')
    panel.style.width = `${NARROW_WIDTH}px`
    const first = page.getByRole('button', { name: 'Go to slide 1', exact: true })
    await expect.element(first).toHaveAttribute('aria-current', 'true')
    const strip = first.element().parentElement!
    const buttons = strip.querySelectorAll('button')
    expect(strip.scrollWidth).toBeGreaterThan(strip.clientWidth)
    const background = (index: number) => getComputedStyle(buttons[index]!.firstElementChild!).backgroundColor
    expect(background(0)).not.toBe(background(1))
    strip.tabIndex = -1
    strip.focus()
    for (const button of buttons) {
        await userEvent.tab()
        expect(button).toHaveFocus()
        const viewport = strip.getBoundingClientRect()
        const bounds = button.getBoundingClientRect()
        expect(bounds.top).toBe(buttons[0]!.getBoundingClientRect().top)
        expect(bounds.left).toBeGreaterThan(viewport.left)
        expect(bounds.right).toBeLessThan(viewport.right)
    }
    await expect.element(first).toHaveAttribute('aria-current', 'true')
    await userEvent.keyboard('{Enter}')
    await expect.element(buttons[buttons.length - 1]!).toHaveAttribute('aria-current', 'true')
})
