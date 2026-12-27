import { expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { h, nextTick, ref } from 'vue'
import { mount } from '@/test/browser-mount'
import '../../../dist/styles.css'
import UploadFileList from './UploadFileList.vue'
import type { UploadFile } from './upload-types'
import Button from '../button/Button.vue'

const compactListWidth = '14rem'
const fileName = 'monthly-report.png'

function failedFile(): UploadFile {
    return {
        id: 'report',
        name: fileName,
        size: 320000,
        type: 'image/png',
        status: 'error',
        progress: 0,
        error: { message: 'FileUploadServiceTemporarilyUnavailable' },
    }
}

it.each(['text', 'picture'] as const)('紧凑 %s 列表给文件名、大小和错误信息保留完整行宽', async listType => {
    const file = ref(failedFile())
    const wrapper = mount({
        setup: () => () => h(UploadFileList, {
            style: { width: compactListWidth },
            files: [file.value],
            listType,
        }),
    })
    try {
        const name = page.getByText(fileName, { exact: true })
        const list = wrapper.element as HTMLElement
        await expect.element(name).toBeVisible()
        for (const status of ['error', 'uploading', 'success'] as const) {
            file.value.status = status
            await nextTick()
            expect(name.element().clientWidth).toBeGreaterThan(list.clientWidth / 2)
            expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth)
        }
    } finally {
        wrapper.unmount()
    }
})

it.each(['text', 'picture', 'picture-card'] as const)('%s 的重试动作包含文件名，重试后键盘焦点留在对应文件', async listType => {
    const file = ref(failedFile())
    const wrapper = mount({
        setup: () => () => h(UploadFileList, {
            files: [file.value],
            listType,
            onRetry: () => { file.value.status = 'uploading' },
        }),
    })
    try {
        const retry = page.getByRole('button', { name: `重试上传 ${fileName}` })
        const remove = page.getByRole('button', { name: `删除文件 ${fileName}` })
        const name = page.getByText(fileName, { exact: true })
        retry.element().focus()
        await userEvent.keyboard('[Enter]')
        await expect.element(name).toHaveFocus()
        await userEvent.tab()
        await expect.element(remove).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})

it('业务回调主动将焦点移到列表外时保留目标', async () => {
    const file = ref(failedFile())
    const outside = page.getByRole('button', { name: '上传详情' })
    const wrapper = mount({
        setup: () => () => h('section', [
            h(UploadFileList, {
                files: [file.value],
                onRetry: () => {
                    file.value.status = 'uploading'
                    outside.element().focus()
                },
            }),
            h(Button, { type: 'button' }, () => '上传详情'),
        ]),
    })
    try {
        const retry = page.getByRole('button', { name: /重试上传/ })
        retry.element().focus()
        await userEvent.keyboard('[Enter]')
        await expect.element(outside).toHaveFocus()
    } finally {
        wrapper.unmount()
    }
})

const INITIAL_PROGRESS = 72
const UPDATED_PROGRESS = 34
const FULL_PROGRESS = 100
const TRACK_TOLERANCE = 1

it.each(['text', 'picture', 'picture-card'] as const)('%s 的进度数值、填充比例和文件名同步', async (listType) => {
    const file = ref<UploadFile>({ ...failedFile(), status: 'uploading', progress: INITIAL_PROGRESS })
    const wrapper = mount({
        setup: () => () => h(UploadFileList, { files: [file.value], listType }),
    })
    try {
        const progress = page.getByRole('progressbar', { name: fileName })
        for (const value of [INITIAL_PROGRESS, UPDATED_PROGRESS]) {
            file.value.progress = value
            await nextTick()
            await expect.element(progress).toHaveAttribute('aria-valuenow', String(value))
            const track = progress.element()
            const fill = track.querySelector('[aria-hidden="true"]')!
            const start = track.getBoundingClientRect().left + track.clientLeft
            expect(fill.getBoundingClientRect().height).toBeGreaterThan(0)
            const expected = track.clientWidth * value / FULL_PROGRESS
            await expect.poll(() => Math.abs(fill.getBoundingClientRect().right - start - expected)).toBeLessThanOrEqual(TRACK_TOLERANCE)
            await expect.element(page.getByText(`${value}%`, { exact: true })).toBeVisible()
        }
    } finally {
        wrapper.unmount()
    }
})

const brokenPreview = 'data:image/png;base64,'
const restoredPreview = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>')

it('照片墙显示长文件名、失败原因和操作，各区域保留独立空间', async () => {
    const file = ref({ ...failedFile(), name: 'QuarterlyPrintPreparationChecklist.png', url: brokenPreview })
    const wrapper = mount({
        setup: () => () => h(UploadFileList, {
            files: [file.value],
            style: { width: compactListWidth },
            listType: 'picture-card',
        }),
    })
    try {
        const name = page.getByText(file.value.name, { exact: true }).element()
        const retry = page.getByRole('button', { name: `重试上传 ${file.value.name}` })
        const alert = page.getByRole('alert')
        await expect.element(alert).toBeVisible()
        await expect.element(retry).toHaveAccessibleDescription(file.value.error!.message)
        expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth)
        expect(name.scrollHeight).toBeLessThanOrEqual(name.clientHeight)
        expect(alert.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(retry.element().getBoundingClientRect().top)
        expect(getComputedStyle(retry.element().parentElement!).opacity).toBe('1')
        const image = () => wrapper.element.querySelector('img')
        await expect.poll(image).toBeNull()
        file.value.url = restoredPreview
        await expect.poll(() => image()?.getAttribute('alt')).toBe('')
        await expect.poll(() => image()?.naturalWidth).toBeGreaterThan(0)
        file.value.status = 'success'
        await expect.element(page.getByRole('status')).toHaveTextContent('已上传')
    } finally {
        wrapper.unmount()
    }
})
