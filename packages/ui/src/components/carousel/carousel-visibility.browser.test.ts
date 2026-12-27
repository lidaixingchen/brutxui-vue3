import { expect, onTestFinished, test, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { defineComponent, h, nextTick, ref } from 'vue'
import { useCarousel } from '@/composables/useCarousel'
import { mount } from '@/test/browser-mount'
import { provideLocale } from '@/composables/useLocale'
import { en } from '@/locales/en'
import Carousel from './Carousel.vue'
import CarouselItem from './CarouselItem.vue'
import '../../../dist/styles.css'

test('重新允许动态效果后恢复轮播过渡，切回减少动态效果时立即对齐当前页', async () => {
    const reduced = ref(true)
    const labels = ['第一项', '第二项', '第三项']
    let carousel: ReturnType<typeof useCarousel>
    const wrapper = mount(defineComponent({
        setup() {
            const controls = useCarousel({ prefersReducedMotion: reduced })
            carousel = controls
            return () => h('div', { ref: controls.emblaRef, style: { overflow: 'hidden' } }, [
                h('div', { style: { display: 'flex' } }, labels.map(label =>
                    h('div', { style: { flex: '0 0 100%' } }, label),
                )),
            ])
        },
    }))
    try {
        await expect.poll(() => carousel.scrollSnaps.value.length).toBe(labels.length)
        const viewport = wrapper.element
        const distance = (index: number) => Math.abs(viewport.firstElementChild!.children[index]!.getBoundingClientRect().left
            - viewport.getBoundingClientRect().left)
        carousel!.scrollNext()
        expect(distance(1)).toBeLessThan(1)
        reduced.value = false
        await nextTick()
        carousel!.scrollPrev()
        expect(distance(0)).toBeGreaterThan(0)
        await expect.poll(() => distance(0)).toBeLessThan(1)
        carousel!.scrollTo(labels.length - 1)
        expect(distance(labels.length - 1)).toBeGreaterThan(0)
        reduced.value = true
        await nextTick()
        expect(distance(labels.length - 1)).toBeLessThan(1)
        carousel!.scrollTo(0)
        expect(distance(0)).toBeLessThan(1)
    } finally {
        wrapper.unmount()
    }
})

test('autoplay follows the document containing the carousel viewport', async () => {
    const autoplayDelay = 150
    const iframe = document.body.appendChild(document.createElement('iframe'))
    const ownerDocument = iframe.contentDocument!
    const host = ownerDocument.body.appendChild(ownerDocument.createElement('div'))
    const visibility = vi.spyOn(ownerDocument, 'visibilityState', 'get').mockReturnValue('hidden')
    const onAutoplayChange = vi.fn()
    let carousel: ReturnType<typeof useCarousel> | undefined

    const wrapper = mount(defineComponent({
        setup() {
            const controls = useCarousel({ autoplay: true, autoplayDelay, onAutoplayChange, prefersReducedMotion: ref(false) })
            carousel = controls
            return () => h('div', { ref: controls.emblaRef, style: { overflow: 'hidden' } }, [
                h('div', { style: { display: 'flex' } }, ['甲', '乙'].map(label =>
                    h('div', { style: { flex: '0 0 100%' } }, label),
                )),
            ])
        },
    }), { attachTo: host })

    try {
        await nextTick()
        expect(carousel?.emblaRef.value?.ownerDocument).toBe(ownerDocument)
        expect(carousel?.scrollSnaps.value).toHaveLength(2)
        expect(onAutoplayChange).not.toHaveBeenCalled()

        visibility.mockReturnValue('visible')
        document.dispatchEvent(new Event('visibilitychange'))
        expect(onAutoplayChange).not.toHaveBeenCalled()

        ownerDocument.dispatchEvent(new Event('visibilitychange'))
        expect(onAutoplayChange).toHaveBeenLastCalledWith(true)
        await expect.poll(() => carousel?.selectedIndex.value).toBe(1)
    } finally {
        wrapper.unmount()
        visibility.mockRestore()
        iframe.remove()
    }
})

const slideTransitionTimeout = 3000
const galleryLabels = ['Tram', 'Coast', 'Camp', 'Night']

function mountSlides(half = false) {
    const carousel = ref<InstanceType<typeof Carousel>>()
    const count = ref(galleryLabels.length)
    const hidden = ref(false)
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h(Carousel, {
                ref: carousel, ariaLabel: 'Summer', size: 'sm', showArrows: false, showDots: false,
            }, {
                default: () => galleryLabels.slice(0, count.value).map((label, index) =>
                    h(CarouselItem, {
                        key: label, class: half ? 'w-1/2' : undefined,
                        ariaLabel: index === 0 ? label : undefined,
                        ariaHidden: hidden.value && index === 0,
                    }, () => h('a', { href: '#' + label }, label))),
            })
        },
    })
    onTestFinished(wrapper.unmount)
    const items = () => Array.from(wrapper.element.querySelectorAll<HTMLElement>('[aria-roledescription="slide"]'))
    const visible = () => items().filter(item => !item.inert && !item.hasAttribute('aria-hidden')).map(item => item.textContent)
    const expectSlides = (...labels: string[]) =>
        expect.poll(visible, { timeout: slideTransitionTimeout }).toEqual(labels)
    return { root: wrapper.element as HTMLElement, carousel, count, hidden, items, expectSlides }
}

test('入场动效只处理新进入画面的内容，聚焦或关闭时立即恢复', async () => {
    const carousel = ref<InstanceType<typeof Carousel>>()
    const enabled = ref(true)
    const easing = ref('linear')
    const scale = 1.25
    const wrapper = mount({
        setup() {
            provideLocale(en)
            return () => h(Carousel, {
                ref: carousel, size: 'sm',
                parallax: { enabled: enabled.value, scale, opacity: true, duration: slideTransitionTimeout, easing: easing.value },
            }, {
                default: () => galleryLabels.map(label =>
                    h(CarouselItem, { key: label, class: 'w-1/2' }, () =>
                        h('a', { href: '#' + label, class: 'block' }, label))),
            })
        },
    })
    onTestFinished(wrapper.unmount)
    const links = wrapper.element.querySelectorAll('a')
    const visible = (index: number) => !links[index]!.parentElement!.inert
    const animations = (index: number) => links[index]!.getAnimations()
    await expect.poll(() => visible(2)).toBe(false)
    carousel.value!.scrollNext()
    await expect.poll(() => animations(2)).toHaveLength(1)
    expect(animations(1)).toHaveLength(0)
    const animation = animations(2)[0]!
    animation.pause()
    animation.currentTime = slideTransitionTimeout / 2
    const link = links[2]!
    const item = link.parentElement!
    expect(getComputedStyle(item).overflow).toBe('clip')
    expect(Number(getComputedStyle(link).opacity)).toBeCloseTo(0.5)
    expect(link.getBoundingClientRect().width / item.getBoundingClientRect().width).toBeCloseTo((scale + 1) / 2)
    link.focus()
    await nextTick()
    expect(animations(2)).toHaveLength(0)
    expect(getComputedStyle(link).opacity).toBe('1')
    expect(getComputedStyle(item).overflow).toBe('visible')
    carousel.value!.scrollNext()
    await expect.poll(() => animations(3)).toHaveLength(1)
    enabled.value = false
    await nextTick()
    expect(animations(3)).toHaveLength(0)
    await expect.poll(() => visible(0)).toBe(false)
    enabled.value = true
    easing.value = 'linear, ease-out'
    await nextTick()
    carousel.value!.scrollTo(0)
    await expect.poll(() => visible(0)).toBe(true)
    expect(animations(0)).toHaveLength(0)
})

test('按视口中的实际内容管理键盘和朗读顺序，Tab 在可见操作间移动时保留当前位置', async () => {
    const { root, carousel, items, count, expectSlides } = mountSlides(true)
    expect(root.getAttribute('aria-roledescription')).toBe('carousel')
    expect(root.getAttribute('aria-label')).toBe('Summer')
    await expectSlides(...galleryLabels.slice(0, 2))
    expect(items()[0]!.getAttribute('aria-label')).toBe(galleryLabels[0])
    expect(items()[1]!.getAttribute('aria-label')).toBe('2 of 4')
    expect(items().at(-1)!.inert).toBe(true)
    expect(items().at(-1)!.getAttribute('aria-hidden')).toBe('true')
    expect(root.tabIndex).toBe(0)
    root.focus()
    await userEvent.keyboard('{End}')
    await expectSlides(...galleryLabels.slice(-2))
    const last = carousel.value!.selectedIndex
    await userEvent.tab()
    await expect.element(page.getByRole('link', { name: 'Camp' })).toHaveFocus()
    expect(carousel.value!.selectedIndex).toBe(last)
    await userEvent.tab()
    await expect.element(page.getByRole('link', { name: 'Night' })).toHaveFocus()
    count.value = 2
    await expectSlides(...galleryLabels.slice(0, count.value))
    expect(items()[1]!.getAttribute('aria-label')).toBe('2 of 2')
    expect(root.tabIndex).toBe(-1)
})

test('只在轮播本身处理翻页键，焦点所在图片移出画面或被隐藏时移回轮播', async () => {
    const { root, carousel, hidden, expectSlides } = mountSlides()
    await expectSlides('Tram')
    const link = page.getByRole('link', { name: 'Tram' }).element() as HTMLAnchorElement
    link.focus()
    await userEvent.keyboard('{ArrowRight}')
    expect(carousel.value!.selectedIndex).toBe(0)
    carousel.value!.scrollNext()
    await expectSlides('Coast')
    expect(document.activeElement).toBe(root)
    await userEvent.keyboard('{Home}')
    await expectSlides('Tram')
    link.focus()
    hidden.value = true
    await expectSlides()
    expect(document.activeElement).toBe(root)
    hidden.value = false
    root.dir = 'rtl'
    await expectSlides('Tram')
    await userEvent.keyboard('{ArrowLeft}')
    await expectSlides('Coast')
})
