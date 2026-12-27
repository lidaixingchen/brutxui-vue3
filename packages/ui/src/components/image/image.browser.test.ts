import { expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { DialogRoot as Dialog, DialogTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import Image from './Image.vue'
import DialogContent from '../dialog/DialogContent.vue'
import DialogTitle from '../dialog/DialogTitle.vue'
import Button from '../button/Button.vue'

const source = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%2290%22/%3E'
const wide = source.replace('160', '1280').replace('90', '720')
const tall = source.replace('160', '720').replace('90', '1280')
const unavailableImage = 'data:image/png;base64,'
const previewScreens = [
    { width: 320, height: 620, fontSize: 28 },
    { width: 640, height: 320, fontSize: 18 },
]

it.each([
    { name: '单张图片', list: [], expected: wide },
    { name: '图库包含主图', list: [tall, unavailableImage], expected: wide },
    { name: '独立预览图', list: [tall], expected: tall },
])('$name 的预览保留备用地址和图库位置', async ({ list, expected }) => {
    const onError = vi.fn()
    const wrapper = mount(Image, {
        props: { src: unavailableImage, fallback: wide, preview: true, previewSrcList: list, onError },
    })
    try {
        await expect.poll(() => wrapper.element.querySelector('img')?.getAttribute('src')).toBe(wide)
        await page.getByRole('button', { name: '图片预览' }).click()
        const preview = page.getByTestId('image-viewer-img')
        await expect.element(preview).toHaveAttribute('src', expected)
        if (list.length > 1) {
            await userEvent.keyboard('{ArrowLeft}')
            await expect.element(preview).toHaveAttribute('src', tall)
            await userEvent.keyboard('{ArrowRight}')
            await expect.element(preview).toHaveAttribute('src', wide)
        }
        expect(onError).not.toHaveBeenCalled()
    } finally {
        wrapper.unmount()
    }
})

it('图库单项失败时提供反馈，仍可从键盘继续切图', async () => {
    const onError = vi.fn()
    const wrapper = mount(Image, {
        props: { src: wide, alt: '山景', preview: true, previewSrcList: [wide, { src: unavailableImage, alt: '湖景' }, tall], onError },
    })
    try {
        const trigger = page.getByRole('button', { name: '预览图片：山景', includeHidden: true })
        await trigger.click()
        const zoom = page.getByTestId('image-viewer-zoom-in')
        zoom.element().focus()
        await userEvent.keyboard('{ArrowRight}')
        await expect.element(page.getByRole('status', { name: '湖景' })).toHaveTextContent('加载失败')
        await expect.element(zoom).toBeDisabled()
        await expect.element(page.getByTestId('image-viewer-close')).toHaveFocus()
        await userEvent.keyboard('{ArrowRight}')
        await expect.element(page.getByTestId('image-viewer-img')).toHaveAttribute('src', tall)
        await expect.element(page.getByRole('status')).not.toBeInTheDocument()
        await expect.element(zoom).toBeEnabled()
        await userEvent.keyboard('{Escape}')
        await expect.element(trigger).toHaveFocus()
        expect(onError).not.toHaveBeenCalled()
    } finally {
        wrapper.unmount()
    }
})

it.each(previewScreens)('$width × $height 旋转和翻转后保留整张图片，切图恢复原方向', async ({ width, height }) => {
    const viewport = { width: innerWidth, height: innerHeight }
    await page.viewport(width, height)
    const wrapper = mount(Image, { props: { src: wide, preview: true, previewSrcList: [wide, tall] } })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        const canvas = page.getByTestId('image-viewer-canvas').element()
        const preview = page.getByTestId('image-viewer-img')
        async function expectFullImage(portrait: boolean) {
            await expect.element(preview).toBeVisible()
            const image = preview.element() as HTMLImageElement
            await image.decode()
            await Promise.allSettled(image.getAnimations().map(animation => animation.finished))
            await expect.poll(() => {
                const frame = canvas.getBoundingClientRect()
                const photo = image.getBoundingClientRect()
                return (photo.height > photo.width) === portrait
                    && photo.left >= frame.left && photo.right <= frame.right
                    && photo.top >= frame.top && photo.bottom <= frame.bottom
                    && frame.left >= 0 && frame.right <= innerWidth && frame.top >= 0 && frame.bottom <= innerHeight
            }).toBe(true)
        }

        await expectFullImage(false)
        await page.getByTestId('image-viewer-rotate-right').click()
        await expectFullImage(true)
        await page.getByTestId('image-viewer-flip').click()
        await expectFullImage(true)
        await userEvent.keyboard('{ArrowRight}')
        await expect.element(preview).toHaveAttribute('src', tall)
        await expectFullImage(true)
        await page.getByTestId('image-viewer-rotate-left').click()
        await expectFullImage(false)
        await page.viewport(height, width)
        await expectFullImage(false)
    } finally {
        wrapper.unmount()
        await page.viewport(viewport.width, viewport.height)
    }
})

it.each(previewScreens)('$width × $height 下完整露出图片与预览操作', async ({ width, height, fontSize }) => {
    const viewport = { width: window.innerWidth, height: window.innerHeight }
    const root = document.documentElement
    const size = root.style.fontSize
    await page.viewport(width, height)
    root.style.fontSize = `${fontSize}px`
    const wrapper = mount(Image, {
        props: { src: wide, preview: true, previewSrcList: [wide, tall] },
    })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        const dialog = page.getByRole('dialog').element()
        const canvas = page.getByTestId('image-viewer-canvas').element()
        const preview = page.getByTestId('image-viewer-img')
        const controls = [...dialog.querySelectorAll('button')]
        for (const src of [wide, tall]) {
            if (src === tall) await page.getByTestId('image-viewer-next').click()
            await expect.element(preview).toHaveAttribute('src', src)
            await expect.element(preview).toBeVisible()
            const image = preview.element() as HTMLImageElement
            await image.decode()
            expect(page.getByRole('dialog').getByRole('img').elements()).toEqual([image])
            const frame = canvas.getBoundingClientRect()
            const photo = image.getBoundingClientRect()
            expect(photo.width).toBeLessThanOrEqual(frame.width)
            expect(photo.height).toBeLessThanOrEqual(frame.height)
            for (const button of controls) {
                const box = button.getBoundingClientRect()
                expect(box.left).toBeGreaterThanOrEqual(0)
                expect(box.right).toBeLessThanOrEqual(width)
                expect(box.top).toBeGreaterThanOrEqual(0)
                expect(box.bottom).toBeLessThanOrEqual(height)
                const icon = button.querySelector('svg')?.getBoundingClientRect()
                if (icon) {
                    expect(icon.left).toBeGreaterThanOrEqual(box.left)
                    expect(icon.top).toBeGreaterThanOrEqual(box.top)
                    expect(icon.right).toBeLessThanOrEqual(box.right)
                    expect(icon.bottom).toBeLessThanOrEqual(box.bottom)
                }
                expect(box.left >= frame.right || box.right <= frame.left
                    || box.top >= frame.bottom || box.bottom <= frame.top).toBe(true)
            }
        }
    } finally {
        wrapper.unmount()
        root.style.fontSize = size
        await page.viewport(viewport.width, viewport.height)
    }
})

it('keeps focus assigned by the close callback after the preview disappears', async () => {
    let next: HTMLElement
    const wrapper = mount({
        setup: () => () => h('div', [
            h(Image, {
                src: source, alt: '照片', preview: true,
                onClose: () => nextTick(() => next.focus()),
            }),
            h(Button, { type: 'button' }, () => '下一步'),
        ]),
    })
    try {
        next = page.getByRole('button', { name: '下一步' }).element() as HTMLElement
        await page.getByRole('button', { name: '预览图片：照片' }).click()
        await expect.element(page.getByRole('button', { name: '关闭预览' })).toHaveFocus()
        await userEvent.keyboard('[Escape]')
        await expect.element(page.getByRole('dialog')).not.toBeInTheDocument()
        await nextTick()
        expect(document.activeElement === next).toBe(true)
    } finally {
        wrapper.unmount()
    }
})

it('returns focus to the image container when the thumbnail fails during preview', async () => {
    const image = mount(Image, {
        props: { src: 'data:image/png;base64,AA==', alt: '照片', preview: true },
    })
    try {
        const thumbnail = page.getByRole('button', { name: '预览图片：照片' }).element() as HTMLButtonElement
        const container = thumbnail.parentElement
        thumbnail.click()
        const dialog = page.getByRole('dialog', { name: '图片预览' })
        await expect.element(dialog.getByRole('button', { name: '关闭预览' })).toHaveFocus()
        await expect.poll(() => image.element.textContent).toContain('加载失败')
        await userEvent.keyboard('[Escape]')
        await expect.element(dialog).not.toBeInTheDocument()
        await expect.poll(() => document.activeElement).toBe(container)
    } finally {
        image.unmount()
    }
})

it('keeps pointer interaction, modality and Escape order when opened inside a dialog', async () => {
    const views = [source, source.replace('%2290%22', '%2280%22')]
    const wrapper = mount({
        setup: () => () => h(Dialog, {}, () => [
            h(DialogTrigger, { asChild: true }, () => h(Button, { type: 'button' }, () => '打开相册')),
            h(DialogContent, {}, () => [
                h(DialogTitle, {}, () => '相册'),
                h('div', { style: { width: '160px', height: '90px' } }, h(Image, {
                    src: source, alt: '照片', preview: true, previewSrcList: views,
                })),
            ]),
        ]),
    })
    try {
        const openGallery = page.getByRole('button', { name: '打开相册' })
        const gallery = page.getByRole('dialog', { name: '相册' })
        const thumbnail = gallery.getByRole('button', { name: '预览图片：照片' })
        const viewer = page.getByRole('dialog', { name: '图片预览' })
        await openGallery.click()
        await thumbnail.click()
        await expect.element(viewer.getByRole('button', { name: '关闭预览' })).toHaveFocus()
        await viewer.getByRole('button', { name: '下一张' }).click({ timeout: 1000 })
        await expect.element(viewer.getByRole('img', { name: '第 2 张，共 2 张' })).toHaveAttribute('src', views[1])
        expect(document.body.style.overflow).toBe('hidden')
        await userEvent.keyboard('[Escape]')
        await expect.element(viewer).not.toBeInTheDocument()
        await expect.element(thumbnail).toHaveFocus()
        expect(document.body.style.overflow).toBe('hidden')
        await userEvent.keyboard('[Escape]')
        await expect.element(gallery).not.toBeInTheDocument()
        await expect.element(openGallery).toHaveFocus()
        await expect.poll(() => document.body.style.overflow).not.toBe('hidden')
    } finally {
        wrapper.unmount()
    }
})

it('opens from the keyboard and returns focus to the original preview trigger', async () => {
    const gallery = mount({
        setup: () => () => h('div', { tabindex: -1 }, [
            { alt: '静态图' },
            { alt: '山景', preview: true },
            { alt: '湖景', preview: true },
        ].map(image => h('div', { style: { width: '160px', height: '90px' } },
            h(Image, { src: source, ...image }),
        ))),
    })

    try {
        const mountain = page.getByRole('button', { name: '预览图片：山景' })
        const lake = page.getByRole('button', { name: '预览图片：湖景' })
        const dialog = page.getByRole('dialog', { name: '图片预览' })
        const start = gallery.element as HTMLDivElement
        start.focus()
        await userEvent.tab()
        await expect.element(mountain).toHaveFocus()
        expect(mountain.element().matches(':focus-visible')).toBe(true)
        expect(getComputedStyle(mountain.element()).boxShadow).toContain('inset')
        await userEvent.keyboard('[Enter]')
        await expect.element(dialog.getByRole('button', { name: '关闭预览' })).toHaveFocus()
        await userEvent.keyboard('[Escape]')
        await expect.element(mountain).toHaveFocus()

        await userEvent.tab()
        await expect.element(lake).toHaveFocus()
        await userEvent.keyboard('[Space]')
        const close = dialog.getByRole('button', { name: '关闭预览' })
        await expect.element(close).toHaveFocus()
        await close.click()
        await expect.element(lake).toHaveFocus()
    } finally {
        gallery.unmount()
    }
})

it.each([
    { title: '原图', src: wide, selector: 'img' },
    { title: '错误提示', src: '', selector: '[data-state="error"]' },
])('宽高比画框中的$title 填满边框内侧', async ({ src, selector }) => {
    const wrapper = mount(Image, {
        props: { src, preview: true, class: 'block aspect-video h-auto w-56' },
    })
    try {
        const content = wrapper.element.querySelector<HTMLElement>(selector)!
        const frame = content.parentElement!
        if (content instanceof HTMLImageElement) await content.decode()
        await expect.poll(() => content.clientHeight).toBeGreaterThan(0)
        expect(content.clientWidth).toBe(frame.clientWidth)
        expect(content.clientHeight).toBe(frame.clientHeight)
        expect(frame.scrollHeight).toBe(frame.clientHeight)
    } finally {
        wrapper.unmount()
    }
})

it('缩略图按实际空间显示预览角标，紧凑时保留预览入口', async () => {
    const size = ref('size-10')
    const wrapper = mount({ setup: () => () => h(Image, { src: wide, preview: true, class: size.value }) })
    try {
        const trigger = page.getByRole('button', { name: '图片预览' })
        const icon = () => trigger.element().querySelector('svg')
        await expect.poll(() => icon()).toBeTruthy()
        expect(icon()?.getClientRects()).toHaveLength(0)
        size.value = 'w-full h-32'
        await nextTick()
        await expect.poll(() => icon()?.getClientRects()).toHaveLength(1)
        size.value = 'w-full h-7'
        await nextTick()
        expect(icon()?.getClientRects()).toHaveLength(0)
        await trigger.click()
        await expect.element(page.getByRole('dialog')).toBeVisible()
    } finally {
        wrapper.unmount()
    }
})

it('缩放到上下限时保留键盘焦点和完整倍率，重置后恢复操作', async () => {
    const zoomRate = 10
    const wrapper = mount(Image, { props: { src: wide, preview: true, zoomRate } })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        const reset = page.getByTestId('image-viewer-reset')
        for (const [action, percent] of [['zoom-in', '1000%'], ['zoom-out', '20%']] as const) {
            const button = page.getByTestId('image-viewer-' + action)
            await expect.element(button).toBeEnabled()
            button.element().focus()
            await userEvent.keyboard('{Enter}{Enter}')
            await expect.element(button).toHaveFocus()
            await expect.element(button).toHaveAttribute('aria-disabled', 'true')
            await expect.element(reset).toHaveTextContent(percent)
            const value = reset.element().querySelector('span')!
            expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth)
            expect(value.scrollHeight).toBeLessThanOrEqual(value.clientHeight)
            await reset.click()
            await expect.element(button).not.toHaveAttribute('aria-disabled')
            await expect.element(reset).toHaveTextContent('100%')
        }
    } finally {
        wrapper.unmount()
    }
})

it('小幅放大仍能完整显示时，图片保留原生手势', async () => {
    const zoomRate = 1.01
    const wrapper = mount(Image, { props: { src: source, preview: true, zoomRate } })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        await page.getByTestId('image-viewer-zoom-in').click()
        await expect.element(page.getByTestId('image-viewer-reset')).toHaveTextContent('101%')
        const image = page.getByTestId('image-viewer-img').element()
        expect(image).not.toHaveClass('cursor-grab')
        expect(image).not.toHaveClass('touch-none')
    } finally {
        wrapper.unmount()
    }
})

it('放大后可用组合键查看图片边缘，一键回到初始视图', async () => {
    const zoomRate = 2
    const onSwitch = vi.fn()
    const wrapper = mount(Image, {
        props: { src: wide, preview: true, previewSrcList: [wide, tall], zoomRate, onSwitch },
    })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        const image = page.getByTestId('image-viewer-img').element() as HTMLImageElement
        const canvas = page.getByTestId('image-viewer-canvas').element()
        const zoom = page.getByTestId('image-viewer-zoom-in')
        const reset = page.getByTestId('image-viewer-reset')
        const transform = () => new DOMMatrixReadOnly(image.style.transform)
        await expect.element(zoom).toBeEnabled()
        expect(image).not.toHaveClass('cursor-grab')
        await expect.element(reset).toHaveTextContent('100%')
        await expect.element(reset).toHaveAttribute('aria-disabled', 'true')
        await zoom.click()
        await expect.element(reset).toHaveTextContent('200%')
        await expect.element(reset).toHaveAccessibleName('重置视图，当前缩放 200%')
        await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowDown}{/Shift}')
        expect(transform().m41).toBeLessThan(0)
        expect(transform().m42).toBeLessThan(0)
        const dx = (image.offsetWidth * zoomRate - canvas.clientWidth) / 2
        const dy = (image.offsetHeight * zoomRate - canvas.clientHeight) / 2
        await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowRight}{ArrowDown}{ArrowDown}{/Shift}')
        expect(transform().m41).toBeCloseTo(-dx)
        expect(transform().m42).toBeCloseTo(-dy)
        expect(onSwitch).not.toHaveBeenCalled()

        await page.getByTestId('image-viewer-rotate-right').click()
        await page.getByTestId('image-viewer-flip').click()
        reset.element().focus()
        await userEvent.keyboard('{Enter}')
        await expect.element(reset).toHaveFocus()
        await expect.element(reset).toHaveTextContent('100%')
        expect(transform().isIdentity).toBe(true)
        await userEvent.keyboard('{ArrowRight}')
        expect(onSwitch).toHaveBeenCalledExactlyOnceWith(1)
    } finally {
        wrapper.unmount()
    }
})

it('pans the zoomed preview with touch and mouse, then recenters it when zooming out', async () => {
    const originalViewport = { width: window.innerWidth, height: window.innerHeight }
    await page.viewport(320, 700)
    const previewSource = source.replace('160', '800').replace('90', '450')
    const switched = vi.fn()
    const wrapper = mount(Image, {
        props: { src: previewSource, preview: true, previewSrcList: [previewSource, source], onSwitch: switched },
    })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        const image = page.getByTestId('image-viewer-img').element() as HTMLImageElement
        await image.decode()
        const zoomIn = page.getByTestId('image-viewer-zoom-in')
        for (let i = 0; i < 4; i++) await zoomIn.click()
        await expect.poll(() => image.getBoundingClientRect().width).toBeGreaterThan(320)
        const canvas = page.getByTestId('image-viewer-canvas').element() as HTMLElement
        const { x, y, width, height } = canvas.getBoundingClientRect()
        const start = { clientX: x + width / 2, clientY: y + height / 2 }
        const translateX = () => new DOMMatrixReadOnly(image.style.transform).m41

        for (const [pointerType, direction] of [['touch', 1], ['mouse', -1]] as const) {
            const pointer = { ...start, pointerType, pointerId: 1, isPrimary: true, bubbles: true }
            image.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }))
            const moved = { ...pointer, clientX: start.clientX + width * direction }
            image.dispatchEvent(new PointerEvent('pointermove', { ...moved, buttons: 1 }))
            await nextTick()
            expect(translateX() * direction).toBeGreaterThan(0)
            image.dispatchEvent(new PointerEvent('pointerup', moved))
            const released = translateX()
            image.dispatchEvent(new PointerEvent('pointermove', { ...pointer, buttons: 1 }))
            await nextTick()
            expect(translateX()).toBe(released)
        }

        const pen = { ...start, pointerType: 'pen', pointerId: 1, isPrimary: true, buttons: 1, bubbles: true }
        image.dispatchEvent(new PointerEvent('pointerdown', pen))
        await nextTick()
        expect(image).toHaveClass('cursor-grabbing')
        const beforeBlur = translateX()
        window.dispatchEvent(new Event('blur'))
        image.dispatchEvent(new PointerEvent('pointermove', { ...pen, clientX: start.clientX + width }))
        await nextTick()
        expect(translateX()).toBe(beforeBlur)
        expect(image).toHaveClass('cursor-grab')

        expect(switched).not.toHaveBeenCalled()
        const zoomOut = page.getByTestId('image-viewer-zoom-out')
        for (let i = 0; i < 4; i++) await zoomOut.click()
        expect(translateX()).toBe(0)
    } finally {
        wrapper.unmount()
        await page.viewport(originalViewport.width, originalViewport.height)
    }
})

it.each([-1, 1])('keeps the zoomed image inside a narrower preview after panning to edge %s', async (direction) => {
    const originalViewport = { width: window.innerWidth, height: window.innerHeight }
    await page.viewport(1440, 700)
    const previewSource = source.replace('160', '1600').replace('90', '640')
    const wrapper = mount(Image, { props: { src: previewSource, preview: true } })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        const image = page.getByTestId('image-viewer-img').element() as HTMLImageElement
        const canvas = page.getByTestId('image-viewer-canvas').element() as HTMLElement
        await image.decode()
        const zoomIn = page.getByTestId('image-viewer-zoom-in')
        for (let i = 0; i < 4; i++) await zoomIn.click()
        await expect.poll(() => image.getBoundingClientRect().width).toBeGreaterThan(canvas.clientWidth * 2)

        const { x, y, width, height } = canvas.getBoundingClientRect()
        const pointer = {
            pointerType: 'mouse', pointerId: 1, isPrimary: true, bubbles: true,
            clientX: x + width / 2, clientY: y + height / 2,
        }
        image.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }))
        const edge = { ...pointer, clientX: pointer.clientX + width * direction }
        image.dispatchEvent(new PointerEvent('pointermove', { ...edge, buttons: 1 }))
        await nextTick()
        const wideOffset = new DOMMatrixReadOnly(image.style.transform).m41 * direction
        expect(wideOffset).toBeGreaterThan(320)
        image.dispatchEvent(new PointerEvent('pointerup', edge))

        await page.viewport(320, 700)
        await expect.poll(() => new DOMMatrixReadOnly(image.style.transform).m41 * direction).toBeLessThan(wideOffset)
        const imageCoversPreview = () => {
            const preview = canvas.getBoundingClientRect()
            const painted = image.getBoundingClientRect()
            const innerLeft = preview.left + canvas.clientLeft
            const innerRight = innerLeft + canvas.clientWidth
            return painted.left <= innerLeft + 1 && painted.right >= innerRight - 1
        }
        await expect.poll(imageCoversPreview).toBe(true)
    } finally {
        wrapper.unmount()
        await page.viewport(originalViewport.width, originalViewport.height)
    }
})

it('小尺寸错误提示使用图标并保留图片说明，空间增大后显示完整文字', async () => {
    const compactSize = '2.5rem'
    const fullWidth = '18rem'
    const fullHeight = '8rem'
    const description = '黄色版画'
    const errorText = '加载失败'
    const wrapper = mount(Image, {
        props: {
            src: '', alt: description, class: 'block',
            style: { width: compactSize, height: compactSize },
        },
    })
    try {
        const error = page.getByRole('img', { name: new RegExp(description + '.*' + errorText) })
        await expect.element(error).toBeVisible()
        const root = error.element().parentElement!
        const icon = error.element().querySelector('svg')!
        expect(icon.getBoundingClientRect().width).toBeGreaterThan(0)
        expect(root.scrollWidth).toBeLessThanOrEqual(root.clientWidth)
        expect(root.scrollHeight).toBeLessThanOrEqual(root.clientHeight)
        root.style.width = fullWidth
        root.style.height = fullHeight
        await expect.element(page.getByText(errorText, { exact: true })).toBeVisible()
        expect(icon.getBoundingClientRect().width).toBe(0)
    } finally {
        wrapper.unmount()
    }
})

it('固定宽度图片随父容器收窄', async () => {
    const wrapper = mount({
        setup: () => () => h('div', { class: 'w-40' }, [
            h(Image, { src: source, class: 'block h-24 w-56' }),
        ]),
    })
    try {
        const parent = wrapper.element
        const frame = parent.firstElementChild!
        expect(frame.getBoundingClientRect().width).toBe(parent.getBoundingClientRect().width)
        expect(parent.scrollWidth).toBeLessThanOrEqual(parent.clientWidth)
    } finally {
        wrapper.unmount()
    }
})

it('多位数页码在放大文字时为导航和关闭按钮留出空间，列表收起后恢复焦点', async () => {
    const viewport = { width: innerWidth, height: innerHeight }
    const screen = previewScreens[0]!
    const initialFont = document.documentElement.style.fontSize
    const photoCount = 125
    const images = ref(Array.from({ length: photoCount }, () => wide))
    await page.viewport(screen.width, screen.height)
    document.documentElement.style.fontSize = `${screen.fontSize}px`
    const wrapper = mount({
        setup: () => () => h(Image, {
            src: source, preview: true, previewSrcList: images.value, initialIndex: photoCount - 1,
        }),
    })
    try {
        await page.getByRole('button', { name: '图片预览' }).click()
        const pageNumber = page.getByText(`${photoCount}/${photoCount}`, { exact: true }).element()
        const previous = page.getByRole('button', { name: '上一张' })
        const close = page.getByRole('button', { name: '关闭预览' })
        const next = page.getByRole('button', { name: '下一张' })
        expect(pageNumber.scrollWidth).toBeLessThanOrEqual(pageNumber.clientWidth)
        expect(pageNumber.getBoundingClientRect().left).toBeGreaterThanOrEqual(next.element().getBoundingClientRect().right)
        expect(pageNumber.getBoundingClientRect().right).toBeLessThanOrEqual(close.element().getBoundingClientRect().left)
        previous.element().focus()
        images.value = [wide]
        await expect.element(close).toHaveFocus()
        await expect.element(previous).not.toBeInTheDocument()
        await userEvent.keyboard('{Escape}')
    } finally {
        wrapper.unmount()
        document.documentElement.style.fontSize = initialFont
        await page.viewport(viewport.width, viewport.height)
    }
})
