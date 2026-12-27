import { mount } from '@vue/test-utils'
import { vi, describe, it, expect, beforeEach, afterEach, type MockInstance } from 'vitest'
import { nextTick } from 'vue'
import Image from './Image.vue'

// Mock IntersectionObserver
let observerCallback: any = null
const observeMock = vi.fn()
const unobserveMock = vi.fn()
const disconnectMock = vi.fn()

class MockIntersectionObserver {
    constructor(public callback: IntersectionObserverCallback) {
        observerCallback = callback
    }
    observe = observeMock
    unobserve = unobserveMock
    disconnect = disconnectMock
}

vi.stubGlobal('IntersectionObserver', MockIntersectionObserver)

const CACHED_IMAGE_WIDTH = 1

describe('Image Component', () => {
    let wrapper: any = null
    let imageComplete: MockInstance<() => boolean>
    let base: HTMLBaseElement | undefined

    const setBase = (href: string) => {
        if (!base) {
            base = document.createElement('base')
            document.head.append(base)
        }
        base.href = href
    }

    beforeEach(() => {
        wrapper = null
        document.body.innerHTML = ''
        vi.clearAllMocks()
        imageComplete = vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
        observerCallback = null
    })

    afterEach(() => {
        if (wrapper) {
            wrapper.unmount()
        }
        document.body.innerHTML = ''
        base?.remove()
        base = undefined
        vi.restoreAllMocks()
    })

    it('renders basic image with src and alt', () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/image.jpg',
                alt: 'My Cool Image',
            },
        })

        const img = wrapper.find('img')
        expect(img.exists()).toBe(true)
        expect(img.attributes('src')).toBe('https://example.com/image.jpg')
        expect(img.attributes('alt')).toBe('My Cool Image')
    })

    it('applies correct fit object-style', () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/image.jpg',
                fit: 'contain',
            },
        })

        const img = wrapper.find('img')
        expect(img.element.style.objectFit).toBe('contain')
    })

    it('shows placeholder during loading, and hides after loaded', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/image.jpg',
            },
            slots: {
                placeholder: '<div class="test-placeholder">loading...</div>',
            },
        })

        // 默认情况下由于 isLoaded 为 false，展示 placeholder
        expect(wrapper.find('.test-placeholder').exists()).toBe(true)

        // 触发 load 事件
        const img = wrapper.find('img')
        await img.trigger('load')

        // 触发后，placeholder 应该消失
        expect(wrapper.find('.test-placeholder').exists()).toBe(false)
    })

    it('根容器接收原生属性、事件和动态类名', async () => {
        const click = vi.fn()
        wrapper = mount(Image, {
            props: { src: '/images/photo.jpg', class: 'rounded-none' },
            attrs: { id: 'print', 'aria-describedby': 'caption', onClick: click },
        })
        const root = wrapper.get('#print')
        expect(root.attributes('aria-describedby')).toBe('caption')
        expect(root.classes()).toContain('rounded-none')
        await wrapper.setProps({ class: 'rounded-full' })
        expect(root.classes()).toContain('rounded-full')
        expect(root.classes()).not.toContain('rounded-none')
        await root.trigger('click')
        expect(click).toHaveBeenCalledOnce()
    })

    it('空地址显示错误插槽，配置备用图后正常加载，清空后恢复提示', async () => {
        const fallback = '/images/backup.jpg'
        wrapper = mount(Image, {
            props: { src: '' },
            slots: {
                placeholder: '<span>请稍候</span>',
                error: '<span>图片待补充</span>',
            },
        })
        expect(wrapper.find('img').exists()).toBe(false)
        expect(wrapper.text()).toBe('图片待补充')
        expect(wrapper.emitted('error')).toBeUndefined()

        await wrapper.setProps({ fallback })
        expect(wrapper.get('img').attributes('src')).toBe(fallback)
        await wrapper.get('img').trigger('load')
        expect(wrapper.text()).toBe('')
        expect(wrapper.emitted('load')).toHaveLength(1)
        await wrapper.setProps({ fallback: undefined, src: '   ' })
        expect(wrapper.find('img').exists()).toBe(false)
        expect(wrapper.text()).toBe('图片待补充')
    })

    it('切换地址后丢弃旧元素的加载结果，并仅处理一次当前结果', async () => {
        wrapper = mount(Image, { props: { src: '/images/old.jpg' } })
        const old = wrapper.get('img')
        await wrapper.setProps({ src: '/images/current.jpg' })
        await old.trigger('load')
        await old.trigger('error')
        expect(wrapper.emitted('load')).toBeUndefined()
        expect(wrapper.emitted('error')).toBeUndefined()
        const current = wrapper.get('img')
        expect(current.attributes('src')).toBe('/images/current.jpg')
        await current.trigger('load')
        await current.trigger('error')
        expect(wrapper.emitted('load')).toHaveLength(1)
        expect(wrapper.emitted('error')).toBeUndefined()
    })

    it('keeps an already loaded request when only the unused fallback or URL spelling changes', async () => {
        const src = '/images/primary.jpg'
        wrapper = mount(Image, { props: { src, fallback: '/images/backup.jpg' } })

        const image = wrapper.get('img')
        await image.trigger('load')
        await wrapper.setProps({ src: new URL(src, document.baseURI).href, fallback: '/images/new-backup.jpg' })

        expect(wrapper.get('img').element).toBe(image.element)
        expect(wrapper.text()).not.toContain('加载中')
        expect(wrapper.emitted('load')).toHaveLength(1)
    })

    it('keeps a loaded fallback when it becomes the primary image', async () => {
        const fallback = '/images/backup.jpg'
        wrapper = mount(Image, { props: { src: '/images/failed.jpg', fallback } })

        await wrapper.get('img').trigger('error')
        const image = wrapper.get('img')
        await image.trigger('load')
        await wrapper.setProps({ src: fallback })

        expect(wrapper.get('img').element).toBe(image.element)
        expect(wrapper.text()).not.toContain('加载中')
        expect(wrapper.emitted('load')).toHaveLength(1)
    })

    it('settles a shared failed URL once and loads a new fallback when supplied', async () => {
        const src = '/images/failed.jpg'
        const replacement = '/images/backup.jpg'
        wrapper = mount(Image, { props: { src, fallback: new URL(src, document.baseURI).href } })

        const image = wrapper.get('img').element as HTMLImageElement
        const failure = new Event('error')
        image.dispatchEvent(failure)
        await nextTick()
        expect(wrapper.find('img').exists()).toBe(false)
        expect(wrapper.emitted('error')).toEqual([[failure]])

        await wrapper.setProps({ fallback: replacement })
        expect(wrapper.get('img').attributes('src')).toBe(replacement)
        image.dispatchEvent(new Event('load'))
        image.dispatchEvent(new Event('error'))
        await nextTick()
        expect(wrapper.emitted('load')).toBeUndefined()
        expect(wrapper.emitted('error')).toEqual([[failure]])

        await wrapper.get('img').trigger('load')
        expect(wrapper.emitted('load')).toHaveLength(1)
        expect(wrapper.text()).not.toContain('加载中')
    })

    it('keeps a recovered primary when a new fallback is configured', async () => {
        const src = '/images/primary.jpg'
        wrapper = mount(Image, { props: { src, fallback: '/images/backup.jpg' } })

        await wrapper.get('img').trigger('error')
        await wrapper.get('img').trigger('load')
        await wrapper.setProps({ fallback: undefined })
        await wrapper.get('img').trigger('load')
        await wrapper.setProps({ fallback: '/images/unused.jpg' })

        expect(wrapper.get('img').attributes('src')).toBe(src)
        expect(wrapper.emitted('load')).toHaveLength(2)
        expect(wrapper.text()).not.toContain('加载中')
    })

    it('resolves relative image sources against the owning document', async () => {
        setBase('https://example.com/parent/')
        const iframe = document.createElement('iframe')
        iframe.srcdoc = '<base href="https://example.com/frame/">'
        document.body.append(iframe)
        const owner = iframe.contentDocument!
        const fallback = 'https://example.com/parent/image.jpg'
        wrapper = mount(Image, { attachTo: owner.body, props: { src: 'image.jpg', fallback } })

        expect(wrapper.get('img').element.ownerDocument).toBe(owner)
        await wrapper.get('img').trigger('error')
        expect(wrapper.get('img').attributes('src')).toBe(fallback)
        expect(wrapper.emitted('error')).toBeUndefined()
    })

    it('compares a new source to the URL requested before the base changed', async () => {
        setBase('https://example.com/old/')
        wrapper = mount(Image, { props: { src: 'image.jpg' } })
        const image = wrapper.get('img').element
        await wrapper.get('img').trigger('load')

        setBase('https://example.com/new/')
        const src = 'https://example.com/new/image.jpg'
        await wrapper.setProps({ src })
        expect(wrapper.get('img').element).not.toBe(image)
        expect(wrapper.get('img').attributes('src')).toBe(src)
        await wrapper.get('img').trigger('load')
        expect(wrapper.emitted('load')).toHaveLength(2)
    })

    it('settles an error from a new resource requested after leaving lazy mode', async () => {
        setBase('https://example.com/old/')
        wrapper = mount(Image, { props: { src: 'image.jpg' } })
        await wrapper.get('img').trigger('load')
        await wrapper.setProps({ loading: 'lazy' })
        expect(wrapper.find('img').exists()).toBe(false)

        setBase('https://example.com/new/')
        await wrapper.setProps({ loading: 'eager' })
        expect(wrapper.text()).toContain('加载中')
        await wrapper.get('img').trigger('error')
        expect(wrapper.find('img').exists()).toBe(false)
        expect(wrapper.emitted('error')).toHaveLength(1)
    })

    it('settles loading state when the image completed before mount listeners attach', async () => {
        imageComplete.mockReturnValue(true)
        vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(CACHED_IMAGE_WIDTH)

        wrapper = mount(Image, {
            props: { src: 'https://example.com/cached-image.jpg' },
            slots: { placeholder: '<div class="test-placeholder">loading...</div>' },
        })
        await nextTick()
        expect(wrapper.find('.test-placeholder').exists()).toBe(false)
        expect(wrapper.emitted('load')).toHaveLength(1)
    })

    it('uses the fallback when a failed image completed before mount listeners attach', async () => {
        imageComplete.mockReturnValue(true)
        vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(0)

        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/failed-image.jpg',
                fallback: 'https://example.com/fallback.jpg',
            },
            slots: { error: '<div class="test-error">error!</div>' },
        })
        await nextTick()
        expect(wrapper.find('img').attributes('src')).toBe('https://example.com/fallback.jpg')
        expect(wrapper.find('.test-error').exists()).toBe(false)
    })

    it('shows error slot on image load failure', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/invalid-image.jpg',
            },
            slots: {
                error: '<div class="test-error">error!</div>',
            },
        })

        const img = wrapper.find('img')
        await img.trigger('error')

        expect(wrapper.find('.test-error').exists()).toBe(true)
    })

    it('uses fallback image if primary fails to load', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/invalid.jpg',
                fallback: 'https://example.com/fallback.jpg',
            },
            slots: {
                error: '<div class="test-error">error!</div>',
            },
        })

        const img = wrapper.find('img')
        // 第一次触发 error
        await img.trigger('error')

        // 此时 src 应该切换为 fallback 并没有显示错误插槽（因为正在加载 fallback）
        const fallback = wrapper.get('img')
        expect(fallback.attributes('src')).toBe('https://example.com/fallback.jpg')
        expect(wrapper.find('.test-error').exists()).toBe(false)

        // 触发 fallback 的 load 成功
        await fallback.trigger('load')
        expect(wrapper.find('.test-error').exists()).toBe(false)
        expect(wrapper.emitted('load')).toHaveLength(1)
    })

    it('uses fallback image and shows error slot if fallback also fails', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/invalid.jpg',
                fallback: 'https://example.com/fallback.jpg',
            },
            slots: {
                error: '<div class="test-error">error!</div>',
            },
        })

        const img = wrapper.find('img')
        // 第一次主图错误，切为 fallback
        await img.trigger('error')
        // 第二次 fallback 错误，最终显示 error 插槽
        await wrapper.get('img').trigger('error')

        expect(wrapper.find('.test-error').exists()).toBe(true)
    })

    it('lazy loads image when loading="lazy"', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/lazy.jpg',
                loading: 'lazy',
            },
        })

        // 在 IntersectionObserver 触发前，图片 src 应该是空/不渲染 img
        expect(wrapper.find('img').exists()).toBe(false)
        expect(observeMock).toHaveBeenCalled()

        // 模拟 IntersectionObserver 触发
        if (observerCallback) {
            observerCallback([{ isIntersecting: true }])
        }
        await nextTick()

        // 触发后，img 应该渲染出来并加载
        const img = wrapper.find('img')
        expect(img.exists()).toBe(true)
        expect(img.attributes('src')).toBe('https://example.com/lazy.jpg')
    })

    it('opens and closes preview modal', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
                previewSrcList: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg'],
                hideOnClickModal: true,
            },
        })

        // 点击打开预览
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')

        // 验证 modal 存在于 body 中
        const modal = document.body.querySelector('[data-testid="image-viewer-canvas"]')
        expect(modal).not.toBeNull()

        // 校验 A11y: 焦点捕获 FocusScope 是否渲染
        const focusScope = document.body.querySelector('[data-testid="image-viewer-close"]')
        expect(focusScope).not.toBeNull()

        // 点击关闭按钮
        const closeBtn = document.body.querySelector('[data-testid="image-viewer-close"]') as HTMLButtonElement
        closeBtn.click()
        await nextTick()

        await vi.waitFor(() => expect(document.body.querySelector('[data-testid="image-viewer-canvas"]')).toBeNull())
    })

    it('closes modal on mask click if hideOnClickModal is true', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
                hideOnClickModal: true,
            },
        })

        // 打开预览
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const modal = document.body.querySelector('[data-testid="image-viewer-canvas"]')
        expect(modal).not.toBeNull()

        // 点击遮罩（即最外层容器，它监听了 click.self="handleMaskClick"）
        const mask = document.body.querySelector('[role="dialog"]') as HTMLDivElement
        mask.click()
        await nextTick()

        await vi.waitFor(() => expect(document.body.querySelector('[data-testid="image-viewer-canvas"]')).toBeNull())
    })

    it('does not close modal on mask click if hideOnClickModal is false', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
                hideOnClickModal: false,
            },
        })

        // 打开预览
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const modal = document.body.querySelector('[data-testid="image-viewer-canvas"]')
        expect(modal).not.toBeNull()

        // 点击遮罩
        const mask = document.body.querySelector('[role="dialog"]') as HTMLDivElement
        mask.click()
        await nextTick()

        expect(document.body.querySelector('[data-testid="image-viewer-canvas"]')).toBe(modal)
    })

    const previewImage = () => document.body.querySelector<HTMLImageElement>('[data-testid="image-viewer-img"]')!
    const loadPreview = async () => {
        const image = previewImage()
        image.dispatchEvent(new Event('load'))
        await nextTick()
        return image
    }

    it('切图加载时只呈现新图的进度，旧请求完成后仍保留当前图片', async () => {
        const previewSrcList = ['/cover.jpg', '/inside.jpg', '/back.jpg']
        wrapper = mount(Image, { props: { src: previewSrcList[0], preview: true, previewSrcList } })
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const dialog = document.body.querySelector('[role="dialog"]')!
        const zoom = dialog.querySelector<HTMLButtonElement>('[data-testid="image-viewer-zoom-in"]')!
        const next = dialog.querySelector<HTMLButtonElement>('[data-testid="image-viewer-next"]')!
        const loading = () => dialog.querySelector('[data-state="loading"]')

        const first = await loadPreview()
        expect(loading()).toBeNull()
        expect(zoom.disabled).toBe(false)
        next.click()
        await nextTick()
        const slow = previewImage()
        expect(first.isConnected).toBe(false)
        expect(slow.getAttribute('src')).toBe(previewSrcList[1])
        expect(slow.style.display).toBe('none')
        expect(loading()?.getAttribute('aria-label')).toBe('加载中...')
        expect(zoom.disabled).toBe(true)
        expect(next.disabled).toBe(false)

        next.click()
        await nextTick()
        slow.dispatchEvent(new Event('load'))
        await nextTick()
        expect(loading()).toBeTruthy()
        const last = await loadPreview()
        slow.dispatchEvent(new Event('error'))
        await nextTick()
        expect(previewImage()).toBe(last)
        expect(last.getAttribute('src')).toBe(previewSrcList[2])
        expect(last.style.display).toBe('')
        expect(loading()).toBeNull()
        expect(zoom.disabled).toBe(false)
        expect(wrapper.emitted('error')).toBeUndefined()
    })

    it('预览加载失败后，重新打开会重试同一地址', async () => {
        wrapper = mount(Image, { props: { src: '/cover.jpg', preview: true, previewSrcList: ['/inside.jpg'] } })
        const trigger = wrapper.get('button[aria-haspopup="dialog"]')
        await trigger.trigger('click')
        const failed = previewImage()
        failed.dispatchEvent(new Event('error'))
        await nextTick()
        expect(document.body.querySelector('[role="dialog"] [role="status"]')?.textContent).toContain('加载失败')
        document.body.querySelector<HTMLButtonElement>('[data-testid="image-viewer-close"]')!.click()
        await nextTick()
        await trigger.trigger('click')
        expect(previewImage()).not.toBe(failed)
        expect(previewImage().getAttribute('src')).toBe('/inside.jpg')
        await loadPreview()
        expect(document.body.querySelector('[role="dialog"] [role="status"]')).toBeNull()
        expect(wrapper.emitted('error')).toBeUndefined()
    })

    it('performs transformation operations in viewer', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
                zoomRate: 1.5,
            },
        })

        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const previewImg = await loadPreview()
        expect(previewImg.style.transform).toContain('scale(1, 1)')

        // 放大
        const zoomInBtn = document.body.querySelector('[data-testid="image-viewer-zoom-in"]') as HTMLButtonElement
        zoomInBtn.click()
        await nextTick()
        expect(previewImg.style.transform).toContain('scale(1.5, 1.5)')

        // 缩小
        const zoomOutBtn = document.body.querySelector('[data-testid="image-viewer-zoom-out"]') as HTMLButtonElement
        zoomOutBtn.click()
        await nextTick()
        expect(previewImg.style.transform).toContain('scale(1, 1)')

        // 右旋
        const rotateRightBtn = document.body.querySelector('[data-testid="image-viewer-rotate-right"]') as HTMLButtonElement
        rotateRightBtn.click()
        await nextTick()
        expect(previewImg.style.transform).toContain('rotate(90deg)')

        // 左旋
        const rotateLeftBtn = document.body.querySelector('[data-testid="image-viewer-rotate-left"]') as HTMLButtonElement
        rotateLeftBtn.click()
        await nextTick()
        expect(previewImg.style.transform).toContain('rotate(0deg)')

        // 翻转
        const flipBtn = document.body.querySelector('[data-testid="image-viewer-flip"]') as HTMLButtonElement
        flipBtn.click()
        await nextTick()
        expect(previewImg.style.transform).toContain('scale(-1, 1)')
    })

    it('多图预览匹配带说明的图片并同步读出位置', async () => {
        const cover = { src: '/cover.jpg', alt: '印刷封面' }
        const page = { src: '/page.jpg', alt: '蓝色内页' }
        const list = ['/other.jpg', cover, page]
        wrapper = mount(Image, {
            props: { src: cover.src, alt: '封面缩略图', preview: true, previewSrcList: list },
        })
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const dialog = document.body.querySelector('[role="dialog"]')!
        expect(previewImage().alt).toBe(cover.alt)
        expect(previewImage().getAttribute('src')).toBe(cover.src)
        expect(dialog.querySelector('[aria-live="polite"]')?.textContent).toContain('第 2 张，共 3 张')
        dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
        await nextTick()
        expect(previewImage().alt).toBe(page.alt)
        expect(previewImage().getAttribute('src')).toBe(page.src)
        dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
        await nextTick()
        expect(previewImage().alt).toBe('第 1 张，共 3 张')
        expect(wrapper.emitted('switch')).toEqual([[2], [0]])
    })

    it('受控切图与替换当前地址时恢复原始变换，更新说明保留缩放', async () => {
        const first = '/first.jpg'
        const second = { src: '/second.jpg', alt: '第二张' }
        wrapper = mount(Image, {
            props: { src: first, preview: true, previewSrcList: [first, second] },
        })
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const dialog = document.body.querySelector('[role="dialog"]')!
        await loadPreview()
        const zoom = dialog.querySelector<HTMLButtonElement>('[data-testid="image-viewer-zoom-in"]')!
        const flip = dialog.querySelector<HTMLButtonElement>('[data-testid="image-viewer-flip"]')!
        const original = previewImage().style.transform

        zoom.click()
        flip.click()
        await nextTick()
        expect(previewImage().style.transform).not.toBe(original)
        await wrapper.setProps({ initialIndex: 1 })
        const secondImage = await loadPreview()
        expect(previewImage().style.transform).toBe(original)
        zoom.click()
        await nextTick()
        await wrapper.setProps({ previewSrcList: [first, { ...second, alt: '新说明' }] })
        expect(previewImage().style.transform).not.toBe(original)
        expect(previewImage()).toBe(secondImage)
        expect(previewImage().alt).toBe('新说明')
        await wrapper.setProps({ previewSrcList: [first, '/third.jpg'] })
        expect(previewImage().style.transform).toBe(original)
        expect(wrapper.emitted('switch')).toBeUndefined()
    })

    it.each([0, 1, -1, NaN, Infinity])('无效缩放倍率 %s 使用默认缩放步幅', async zoomRate => {
        wrapper = mount(Image, { props: { src: '/poster.jpg', preview: true, zoomRate } })
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const dialog = document.body.querySelector('[role="dialog"]')!
        const img = await loadPreview()
        dialog.querySelector<HTMLButtonElement>('[data-testid="image-viewer-zoom-in"]')!.click()
        await nextTick()
        expect(img.style.transform).toContain('scale(1.2, 1.2)')
        dialog.querySelector<HTMLButtonElement>('[data-testid="image-viewer-zoom-out"]')!.click()
        await nextTick()
        expect(img.style.transform).toContain('scale(1, 1)')
    })

    it('保留系统组合键和业务已接管的方向键', async () => {
        const urls = ['/red.jpg', '/green.jpg']
        wrapper = mount(Image, { props: { src: urls[0], preview: true, previewSrcList: urls } })
        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const dialog = document.body.querySelector('[role="dialog"]')!
        for (const extra of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey', 'isComposing']) {
            const event = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true, [extra]: true })
            dialog.dispatchEvent(event)
            expect(event.defaultPrevented).toBe(false)
        }
        const handled = new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true })
        handled.preventDefault()
        dialog.dispatchEvent(handled)
        await nextTick()
        expect(wrapper.emitted('switch')).toBeUndefined()
        expect(dialog.querySelector('img')?.getAttribute('src')).toBe(urls[0])
    })

    it('switches images in previewSrcList', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
                previewSrcList: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg', 'https://example.com/img3.jpg'],
                initialIndex: 0,
            },
        })

        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        expect(previewImage().src).toBe('https://example.com/img1.jpg')

        // 下一张
        const nextBtn = document.body.querySelector('[data-testid="image-viewer-next"]') as HTMLButtonElement
        nextBtn.click()
        await nextTick()
        expect(previewImage().src).toBe('https://example.com/img2.jpg')

        // 上一张
        const prevBtn = document.body.querySelector('[data-testid="image-viewer-prev"]') as HTMLButtonElement
        prevBtn.click()
        await nextTick()
        expect(previewImage().src).toBe('https://example.com/img1.jpg')
    })

    it('supports keyboard navigation and actions', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
                previewSrcList: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg'],
            },
        })

        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const overlay = document.body.querySelector('[role="dialog"]') as HTMLElement

        // ArrowRight 切下一张
        overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
        await nextTick()
        expect(previewImage().src).toBe('https://example.com/img2.jpg')

        // ArrowLeft 切上一张
        overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
        await nextTick()
        expect(previewImage().src).toBe('https://example.com/img1.jpg')

        // Escape 关闭
        overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        await nextTick()
        await vi.waitFor(() => expect(document.body.querySelector('[data-testid="image-viewer-canvas"]')).toBeNull())
    })

    it.each([[-7, 'ArrowLeft', 0, 2], [4, 'ArrowRight', 2, 0]] as const)(
        'opens and reopens at the bounded index for initialIndex %i',
        async (initialIndex, key, openedIndex, switchedIndex) => {
            const previewSrcList = ['/images/first.jpg', '/images/second.jpg', '/images/third.jpg']
            wrapper = mount(Image, { props: { src: '/images/main.jpg', preview: true, previewSrcList, initialIndex } })

            await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
            const overlay = document.body.querySelector('[role="dialog"]')!
            expect(previewImage().getAttribute('src')).toBe(previewSrcList[openedIndex])

            overlay.dispatchEvent(new KeyboardEvent('keydown', { key }))
            await nextTick()
            expect(previewImage().getAttribute('src')).toBe(previewSrcList[switchedIndex])
            expect(wrapper.emitted('switch')).toEqual([[switchedIndex]])

            overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
            await vi.waitFor(() => expect(overlay.isConnected).toBe(false))
            await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
            expect(document.body.querySelector('[role="dialog"] img')?.getAttribute('src')).toBe(previewSrcList[openedIndex])
        },
    )

    it('returns to the first position when an empty preview list is refilled', async () => {
        const src = '/images/main.jpg'
        const previewSrcList = ['/images/first.jpg', '/images/second.jpg', '/images/third.jpg']
        wrapper = mount(Image, { props: { src, preview: true, previewSrcList, initialIndex: 2 } })

        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        expect(previewImage().getAttribute('src')).toBe(previewSrcList[2])

        await wrapper.setProps({ previewSrcList: [] })
        expect(previewImage().getAttribute('src')).toBe(src)
        await wrapper.setProps({ previewSrcList })
        expect(previewImage().getAttribute('src')).toBe(previewSrcList[0])

        const next = document.body.querySelector<HTMLButtonElement>('[data-testid="image-viewer-next"]')!
        next.click()
        await nextTick()
        expect(previewImage().getAttribute('src')).toBe(previewSrcList[1])
        expect(wrapper.emitted('switch')).toEqual([[1]])
    })

    it('resets error state and reloads when fallback changes', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/fail1.jpg',
                fallback: 'https://example.com/fb1.jpg',
            },
        })

        // 主图失败 → fallback 显示
        await wrapper.find('img').trigger('error')
        expect(wrapper.find('img').attributes('src')).toBe('https://example.com/fb1.jpg')

        // fallback 也失败 → 错误状态
        await wrapper.find('img').trigger('error')
        expect(wrapper.find('img').exists()).toBe(false)

        // 更换备用地址后加载新的备用图片。
        await wrapper.setProps({ fallback: 'https://example.com/fb2.jpg' })
        expect(wrapper.get('img').attributes('src')).toBe('https://example.com/fb2.jpg')
        await wrapper.get('img').trigger('load')
        expect(wrapper.emitted('error')).toHaveLength(1)
        expect(wrapper.emitted('load')).toHaveLength(1)
    })

    it('closes viewer when preview prop becomes false', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
            },
        })

        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        expect(document.body.querySelector('[data-testid="image-viewer-canvas"]')).not.toBeNull()

        await wrapper.setProps({ preview: false })
        await vi.waitFor(() => expect(document.body.querySelector('[data-testid="image-viewer-canvas"]')).toBeNull())
    })

    it('initializes lazy observer when loading changes to lazy', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img.jpg',
                loading: 'eager',
            },
        })

        expect(observeMock).not.toHaveBeenCalled()

        await wrapper.setProps({ loading: 'lazy' })
        expect(observeMock).toHaveBeenCalled()
    })

    it('moves focus into overlay on open and restores it on close', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
            },
            attachTo: document.body,
        })

        const trigger = wrapper.get('button[aria-haspopup="dialog"]')
        trigger.element.focus()
        await trigger.trigger('click')
        await nextTick()

        // 打开后焦点移入遮罩层内（FocusScope 会进一步圈定到首个可聚焦控件）
        const overlay = document.body.querySelector('[role="dialog"]') as HTMLElement
        expect(overlay.contains(document.activeElement)).toBe(true)

        // Escape 关闭后焦点归还触发元素
        overlay.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
        await nextTick()
        await vi.waitFor(() => expect(document.body.querySelector('[data-testid="image-viewer-canvas"]')).toBeNull())
        await vi.waitFor(() => expect(document.activeElement).toBe(trigger.element))
    })

    it('provides accessible modal role, aria attributes, and button labels in viewer', async () => {
        wrapper = mount(Image, {
            props: {
                src: 'https://example.com/img1.jpg',
                preview: true,
                previewSrcList: ['https://example.com/img1.jpg', 'https://example.com/img2.jpg'],
            },
        })

        await wrapper.get('button[aria-haspopup="dialog"]').trigger('click')
        const overlay = document.body.querySelector('[role="dialog"]') as HTMLElement
        expect(overlay.getAttribute('role')).toBe('dialog')
        expect(overlay.getAttribute('aria-modal')).toBe('true')
        expect(overlay.getAttribute('aria-label')).toBe('图片预览')

        const closeBtn = document.body.querySelector('[data-testid="image-viewer-close"]')
        expect(closeBtn?.getAttribute('aria-label')).toBe('关闭预览')

        const prevBtn = document.body.querySelector('[data-testid="image-viewer-prev"]')
        expect(prevBtn?.getAttribute('aria-label')).toBe('上一张')

        const nextBtn = document.body.querySelector('[data-testid="image-viewer-next"]')
        expect(nextBtn?.getAttribute('aria-label')).toBe('下一张')

        const zoomInBtn = document.body.querySelector('[data-testid="image-viewer-zoom-in"]')
        expect(zoomInBtn?.getAttribute('aria-label')).toBe('放大')

        const zoomOutBtn = document.body.querySelector('[data-testid="image-viewer-zoom-out"]')
        expect(zoomOutBtn?.getAttribute('aria-label')).toBe('缩小')

        const rotateLeftBtn = document.body.querySelector('[data-testid="image-viewer-rotate-left"]')
        expect(rotateLeftBtn?.getAttribute('aria-label')).toBe('向左旋转')

        const rotateRightBtn = document.body.querySelector('[data-testid="image-viewer-rotate-right"]')
        expect(rotateRightBtn?.getAttribute('aria-label')).toBe('向右旋转')

        const flipBtn = document.body.querySelector('[data-testid="image-viewer-flip"]')
        expect(flipBtn?.getAttribute('aria-label')).toBe('左右翻转')
    })
})
