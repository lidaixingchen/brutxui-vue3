import { expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick } from 'vue'
import { DialogRoot as Dialog, DialogTrigger } from 'reka-ui'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import Image from './Image.vue'
import DialogContent from '../dialog/DialogContent.vue'
import DialogTitle from '../dialog/DialogTitle.vue'
import Button from '../button/Button.vue'

const source = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22160%22 height=%2290%22/%3E'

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
        await expect.element(viewer.getByRole('img', { name: '照片' })).toHaveAttribute('src', views[1])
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
