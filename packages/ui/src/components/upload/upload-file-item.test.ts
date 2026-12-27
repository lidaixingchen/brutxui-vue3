import { mount } from '@vue/test-utils'
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import UploadFileItem from './UploadFileItem.vue'
import type { UploadFile } from './upload-types'

function createImageFile(name = 'a.png', size = 100): File {
    return new File([new ArrayBuffer(size)], name, { type: 'image/png' })
}

function createUploadFile(overrides: Partial<UploadFile> = {}): UploadFile {
    return {
        id: 'file-1',
        name: 'a.png',
        size: 100,
        type: 'image/png',
        status: 'ready',
        progress: 0,
        raw: createImageFile(),
        ...overrides,
    }
}

describe('UploadFileItem previewUrl object URL lifecycle', () => {
    let createSpy: ReturnType<typeof vi.spyOn>
    let revokeSpy: ReturnType<typeof vi.spyOn>

    beforeEach(() => {
        vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false)
        createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url')
        revokeSpy = vi.spyOn(URL, 'revokeObjectURL')
    })

    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('creates an object URL when raw image is present and no explicit url', async () => {
        const wrapper = mount(UploadFileItem, {
            props: { file: createUploadFile(), listType: 'picture' },
        })
        await nextTick()
        expect(createSpy).toHaveBeenCalledTimes(1)
        expect(wrapper.find('img').attributes('src')).toBe('blob:mock-url')
        wrapper.unmount()
    })

    it('revokes object URL on unmount', async () => {
        const wrapper = mount(UploadFileItem, {
            props: { file: createUploadFile(), listType: 'picture' },
        })
        await nextTick()
        expect(createSpy).toHaveBeenCalledTimes(1)
        wrapper.unmount()
        expect(revokeSpy).toHaveBeenCalledTimes(1)
        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url')
    })

    it('revokes object URL when file.url is set after raw preview', async () => {
        const file = createUploadFile()
        const wrapper = mount(UploadFileItem, {
            props: { file, listType: 'picture' },
        })
        await nextTick()
        expect(createSpy).toHaveBeenCalledTimes(1)
        expect(revokeSpy).not.toHaveBeenCalled()

        await wrapper.setProps({ file: { ...file, url: 'https://cdn/x.png' } })
        await nextTick()

        expect(revokeSpy).toHaveBeenCalledTimes(1)
        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url')
        expect(wrapper.find('img').attributes('src')).toBe('https://cdn/x.png')
        wrapper.unmount()
    })

    it('revokes object URL when file type changes away from image', async () => {
        const file = createUploadFile()
        const wrapper = mount(UploadFileItem, {
            props: { file, listType: 'picture' },
        })
        await nextTick()
        expect(createSpy).toHaveBeenCalledTimes(1)

        await wrapper.setProps({ file: { ...file, type: 'text/plain', raw: new File([new ArrayBuffer(1)], 'a.txt', { type: 'text/plain' }) } })
        await nextTick()

        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url')
        wrapper.unmount()
    })

    it('revokes previous object URL when raw changes', async () => {
        const file = createUploadFile()
        const wrapper = mount(UploadFileItem, {
            props: { file, listType: 'picture' },
        })
        await nextTick()
        expect(createSpy).toHaveBeenCalledTimes(1)

        createSpy.mockReturnValue('blob:mock-url-2')
        await wrapper.setProps({ file: { ...file, raw: createImageFile('b.png') } })
        await nextTick()

        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url')
        expect(createSpy).toHaveBeenCalledTimes(2)
        wrapper.unmount()
    })

    it('does not create object URL for non-image files', async () => {
        const wrapper = mount(UploadFileItem, {
            props: {
                file: createUploadFile({
                    type: 'text/plain',
                    raw: new File([new ArrayBuffer(1)], 'a.txt', { type: 'text/plain' }),
                }),
                listType: 'picture',
            },
        })
        await nextTick()
        expect(createSpy).not.toHaveBeenCalled()
        expect(wrapper.find('img').exists()).toBe(false)
        wrapper.unmount()
    })

    it('does not create object URL when listType is text', async () => {
        const wrapper = mount(UploadFileItem, {
            props: {
                file: createUploadFile(),
                listType: 'text',
            },
        })
        await nextTick()
        expect(createSpy).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('handles undefined or empty file.type gracefully without throwing', () => {
        const wrapper = mount(UploadFileItem, {
            props: {
                file: createUploadFile({ type: '' as unknown as string }),
                listType: 'text',
            },
        })
        expect(wrapper.find('p').text()).toBe('a.png')
    })

    it('safely renders when file.error is partially populated', () => {
        const wrapper = mount(UploadFileItem, {
            props: {
                file: createUploadFile({
                    status: 'error',
                    error: {} as unknown as { message: string },
                }),
                listType: 'text',
            },
        })
        expect(wrapper.text()).toContain('a.png')
    })

    it('图片型列表按文件类型和可用地址选择预览', async () => {
        const url = 'https://cdn.example.com/file-cover.png'
        const wrapper = mount(UploadFileItem, {
            props: { file: createUploadFile({ type: 'application/pdf', url }), listType: 'picture-card' },
        })
        expect(wrapper.get('img').attributes('src')).toBe(url)
        await wrapper.get('img').trigger('error')
        expect(wrapper.find('img').exists()).toBe(false)
        expect(createSpy).not.toHaveBeenCalled()
        await wrapper.setProps({ file: createUploadFile({ url: '', type: 'image/png' }) })
        expect(wrapper.get('img').attributes('src')).toBe('blob:mock-url')
        await wrapper.setProps({ file: createUploadFile({ type: '', url: 'https://cdn.example.com/file.png' }) })
        expect(wrapper.get('img').attributes('src')).toBe('https://cdn.example.com/file.png')
        expect(revokeSpy).toHaveBeenCalledWith('blob:mock-url')
        wrapper.unmount()
    })

    it('按状态提供等待、取消和上传失败的可读信息', async () => {
        const wrapper = mount(UploadFileItem, {
            props: { file: createUploadFile() },
        })
        expect(wrapper.get('[role="status"]').text()).toContain('等待上传')
        await wrapper.setProps({ file: createUploadFile({ status: 'canceled' }) })
        expect(wrapper.get('[role="status"]').text()).toContain('已取消')
        await wrapper.setProps({ file: createUploadFile({ status: 'error' }) })
        expect(wrapper.get('[role="alert"]').text()).toContain('文件 a.png 上传失败')
    })

    it('provides accessible aria-label on action buttons in picture-card mode', () => {
        const wrapper = mount(UploadFileItem, {
            props: {
                file: createUploadFile({
                    status: 'error',
                    error: { message: 'Failed' },
                }),
                listType: 'picture-card',
            },
        })
        const buttons = wrapper.findAll('button')
        const retryBtn = buttons.find(b => b.attributes('aria-label') === '重试上传')
        const removeBtn = buttons.find(b => b.attributes('aria-label') === '删除文件')
        expect(retryBtn).toBeTruthy()
        expect(removeBtn).toBeTruthy()
    })
})

describe('UploadFileItem 软盘档案风格', () => {
    it('上传成功展示 [ UPLOADED ] 等宽图章（纯装饰）', () => {
        const wrapper = mount(UploadFileItem, {
            props: { file: createUploadFile({ status: 'success' }) },
        })
        const stamp = wrapper.find('span[aria-hidden="true"]')
        expect(stamp.exists()).toBe(true)
        expect(stamp.text()).toContain('[ UPLOADED ]')
        expect(stamp.classes()).toContain('font-mono')
    })

    it('非成功状态不渲染图章', () => {
        const wrapper = mount(UploadFileItem, {
            props: { file: createUploadFile({ status: 'uploading' }) },
        })
        expect(wrapper.text()).not.toContain('[ UPLOADED ]')
    })

    it('文件名与大小采用等宽字体（磁带标签感）', () => {
        const wrapper = mount(UploadFileItem, {
            props: { file: createUploadFile({ status: 'success' }) },
        })
        expect(wrapper.html()).toContain('font-mono')
    })
})

