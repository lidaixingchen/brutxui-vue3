import { expect, it, vi } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import Upload from './Upload.vue'
import UploadTrigger from './UploadTrigger.vue'
import UploadFileList from './UploadFileList.vue'
import type { UploadFile } from './upload-types'
import Button from '../button/Button.vue'

const createFile = (name: string): UploadFile => ({
    id: name,
    name,
    size: 128,
    type: 'image/png',
    status: 'success',
    progress: 100,
})

it('returns focus to a custom trigger in the trigger slot after its last item is removed', async () => {
    const added = new File(['图'], '图.png', { type: 'image/png' })
    const wrapper = mount({
        setup: () => () => h(Upload, { autoUpload: false }, {
            trigger: ({ selectFiles }: { selectFiles: (files: File[]) => void }) => h('section', [
                h(Button, { type: 'button', disabled: true }, () => '不可用'),
                h(Button, { type: 'button' }, () => '使用帮助'),
                h(Button, { type: 'button', onClick: () => selectFiles([added]) }, () => '添加图片'),
            ]),
            'file-list': (slot: { files: UploadFile[]; remove: (file: UploadFile) => void }) => h(UploadFileList, {
                files: slot.files,
                onRemove: slot.remove,
            }),
            default: () => h(Button, { type: 'button' }, () => '其他操作'),
        }),
    })
    try {
        const add = page.getByRole('button', { name: '添加图片' })
        await add.click()
        const remove = page.getByRole('button', { name: '删除文件 图.png' })
        await expect.element(remove).toBeVisible()
        remove.element().focus()
        await userEvent.keyboard('[Enter]')
        await expect.element(add).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})

it.each([true, false])('删除预填文件后回到自定义触发区，指定添加按钮 %s', async (explicit) => {
    const files = ref([createFile('已有.png')])
    const wrapper = mount({
        setup: () => () => h(Upload, {
            class: 'space-y-4', fileList: files.value,
            'onUpdate:fileList': (items: UploadFile[]) => { files.value = items },
        }, {
            trigger: () => h('div', [
                h(Button, { type: 'button' }, () => explicit ? '帮助' : '添加'),
                h(Button, { type: 'button', 'data-upload-trigger': explicit ? '' : undefined }, () => explicit ? '添加' : '帮助'),
            ]),
            'file-list': (slot: { files: UploadFile[]; remove: (file: UploadFile) => void }) => h(UploadFileList, {
                class: 'mt-0', files: slot.files, onRemove: slot.remove,
            }),
        }),
    })
    try {
        const add = page.getByRole('button', { name: '添加' })
        const remove = page.getByRole('button', { name: '删除文件 已有.png' })
        const trigger = add.element().parentElement!
        const list = wrapper.element.lastElementChild!
        const gap = list.getBoundingClientRect().top - trigger.getBoundingClientRect().bottom
        remove.element().focus()
        await userEvent.keyboard('[Enter]')
        await expect.element(remove).not.toBeInTheDocument()
        expect(document.activeElement === add.element()).toBe(true)
        expect(gap).toBeGreaterThan(0)
        expect(trigger.parentElement).toBe(wrapper.element)
    } finally {
        wrapper.unmount()
    }
})

it.each(['text', 'picture', 'picture-card'] as const)('retains focus through controlled file removal in the %s list', async (listType) => {
    const files = ref(['甲.png', '乙.png', '丙.png'].map(createFile))
    let resolveRemoval: ((allowed: boolean) => void) | undefined
    const beforeRemove = vi.fn(() => new Promise<boolean>((resolve) => { resolveRemoval = resolve }))
    const update = vi.fn()
    let acceptParentUpdate = false
    const wrapper = mount({
        setup: () => () => h(Upload, {
            fileList: files.value,
            listType,
            beforeRemove,
            'onUpdate:fileList': (items: UploadFile[]) => {
                update(items)
                if (acceptParentUpdate) files.value = items
            },
        }, {
            trigger: () => h(UploadTrigger, { 'aria-label': '添加文件' }),
            'file-list': (slot: { files: UploadFile[]; remove: (file: UploadFile) => void }) => h(UploadFileList, {
                files: slot.files,
                listType,
                onRemove: slot.remove,
            }),
        }),
    })
    try {
        const first = page.getByRole('button', { name: '删除文件 甲.png' })
        const second = page.getByRole('button', { name: '删除文件 乙.png' })
        const third = page.getByRole('button', { name: '删除文件 丙.png' })
        const add = page.getByRole('button', { name: '添加文件' })
        second.element().focus()

        await userEvent.keyboard('[Enter]')
        expect(beforeRemove).toHaveBeenCalledOnce()
        expect(update).not.toHaveBeenCalled()
        await expect.element(second).toHaveFocus()
        resolveRemoval!(true)
        await expect.poll(() => update.mock.calls.length).toBe(1)
        await expect.element(second).toHaveFocus()

        acceptParentUpdate = true
        await userEvent.keyboard('[Space]')
        expect(beforeRemove).toHaveBeenCalledTimes(2)
        resolveRemoval!(true)
        await expect.element(third).toHaveFocus()

        await userEvent.keyboard('[Enter]')
        resolveRemoval!(true)
        await expect.element(first).toHaveFocus()

        await userEvent.keyboard('[Enter]')
        resolveRemoval!(true)
        await expect.element(add).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})

it('删除文件时跳过被隐藏的文件，剩余操作均不可见时回到上传入口', async () => {
    const files = ref(['甲.png', '乙.png', '丙.png'].map(createFile))
    const wrapper = mount({
        setup: () => () => h(Upload, {
            fileList: files.value,
            'onUpdate:fileList': (items: UploadFile[]) => { files.value = items },
        }, {
            trigger: () => h(UploadTrigger, { 'aria-label': '选择文件' }),
            'file-list': (slot: { files: UploadFile[]; remove: (file: UploadFile) => void }) => h(UploadFileList, {
                files: slot.files,
                onRemove: slot.remove,
            }),
        }),
    })
    try {
        const hidden = wrapper.element.querySelector<HTMLElement>('[data-upload-file-id="乙.png"]')!
        hidden.hidden = true
        page.getByRole('button', { name: '删除文件 甲.png' }).element().focus()
        await userEvent.keyboard('[Enter]')
        await expect.element(page.getByRole('button', { name: '删除文件 丙.png' })).toHaveFocus()
        await userEvent.keyboard('[Enter]')
        await expect.element(page.getByRole('button', { name: '选择文件' })).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})
