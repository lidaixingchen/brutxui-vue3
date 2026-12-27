import { expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import ImageCard from './ImageCard.vue'

const source = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"/>')
const brokenSource = 'data:image/png;base64,'
const alt = '海边电车'
const longCaption = 'COASTAL-TRAM-PRINT-FROM-THE-TRAVEL-ARCHIVE'

it.each([
    { aspect: '4/3', ratio: 4 / 3 },
    { aspect: 'video', ratio: 16 / 9 },
    { aspect: 'square', ratio: 1 },
] as const)('$aspect 画框在加载失败与恢复后维持尺寸和图注位置', async ({ aspect, ratio }) => {
    const src = ref(source)
    const wrapper = mount({
        setup: () => () => h(ImageCard, { aspect, src: src.value, alt, title: longCaption, class: 'w-56' }),
    })
    try {
        const photo = page.getByRole('img', { name: alt, exact: true })
        const figure = page.getByRole('figure').element()
        const caption = figure.querySelector('figcaption')!
        const captionPosition = () => caption.getBoundingClientRect().top - figure.getBoundingClientRect().top
        await expect.element(photo).toBeVisible()
        await expect.poll(() => figure.querySelector('[data-state="loading"]')).toBeNull()
        const frame = photo.element().getBoundingClientRect()
        const position = captionPosition()
        expect(frame.height).toBeCloseTo(frame.width / ratio, 1)
        expect(caption.scrollWidth).toBe(caption.clientWidth)
        expect(figure.scrollWidth).toBe(figure.clientWidth)
        src.value = brokenSource
        const error = page.getByRole('img', { name: alt + ' · 加载失败' })
        await expect.element(error).toBeVisible()
        expect(error.element().getBoundingClientRect().height).toBeCloseTo(frame.height, 1)
        expect(captionPosition()).toBeCloseTo(position)
        expect(caption.textContent).toBe(longCaption)

        src.value = source
        await expect.element(photo).toBeVisible()
        await expect.element(error).not.toBeInTheDocument()
        expect(captionPosition()).toBeCloseTo(position)
    } finally {
        wrapper.unmount()
    }
})

it('从右向左排版时，英文图注的句号紧跟正文', () => {
    const wrapper = mount({
        setup: () => () => h('div', { dir: 'rtl' }, [
            h(ImageCard, { src: source, alt, description: 'Coastal tram.' }),
        ]),
    })
    try {
        const text = wrapper.element.querySelector('figcaption p')!.firstChild!
        const left = (index: number) => {
            const range = document.createRange()
            range.setStart(text, index)
            range.setEnd(text, index + 1)
            return range.getBoundingClientRect().left
        }
        expect(left(text.textContent!.length - 1)).toBeGreaterThan(left(0))
    } finally {
        wrapper.unmount()
    }
})

it('纯装饰图加载失败时图注仍可读取', async () => {
    const wrapper = mount(ImageCard, { props: { src: brokenSource, alt: '', description: '旅行插画' } })
    try {
        await expect.poll(() => wrapper.element.querySelector('[data-state="error"]')).toBeTruthy()
        await expect.element(page.getByRole('img')).not.toBeInTheDocument()
        await expect.element(page.getByText('旅行插画')).toBeVisible()
    } finally {
        wrapper.unmount()
    }
})
