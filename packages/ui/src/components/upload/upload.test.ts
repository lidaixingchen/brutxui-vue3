import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref, watch } from 'vue'
import { en, zhCN } from '@/locales'
import Upload from './Upload.vue'
import UploadFileItem from './UploadFileItem.vue'
import UploadFileList from './UploadFileList.vue'
import { LOCALE_INJECTION_KEY } from '@/composables/useLocale'
import UploadTrigger from './UploadTrigger.vue'
import type { UploadError, UploadFile, UploadRequestOptions } from './upload-types'

type UploadListType = 'text' | 'picture' | 'picture-card'
const LATE_PROGRESS_PERCENT: number = 80

interface UploadExposed {
    handleFileSelect: (files: FileList | File[]) => Promise<void>
    handleFileRemove: (file: UploadFile) => Promise<void>
    retryUpload: (file: UploadFile) => Promise<void>
}

interface UploadTriggerSlotProps {
    selectFiles: (files: FileList | File[]) => Promise<void>
    drag: boolean
    multiple: boolean
    accept: string | undefined
}

interface UploadFileListSlotProps {
    files: UploadFile[]
    listType: UploadListType
    remove: (file: UploadFile) => Promise<void>
    retry: (file: UploadFile) => Promise<void>
}

function getExposed(wrapper: { vm: unknown }): UploadExposed {
    return wrapper.vm as unknown as UploadExposed
}

function createUploadSlots() {
    return {
        trigger: (slot: UploadTriggerSlotProps) => h(UploadTrigger, {
            accept: slot.accept,
            drag: slot.drag,
            multiple: slot.multiple,
            onSelect: (files: File[]) => slot.selectFiles(files),
        }),
        'file-list': (slot: UploadFileListSlotProps) => h(UploadFileList, {
            files: slot.files,
            listType: slot.listType,
            onRemove: (file: UploadFile) => slot.remove(file),
            onRetry: (file: UploadFile) => slot.retry(file),
        }),
    }
}

function createFile(name: string, type: string): File {
    return new File(['content'], name, { type })
}

function createListEntry(id: string, raw: File): UploadFile {
    return { id, name: raw.name, size: raw.size, type: raw.type, status: 'ready', progress: 0, raw }
}

function defer<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason: Error) => void
    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve
        reject = onReject
    })
    return { promise, resolve, reject }
}

describe('Upload', () => {
    it('rejects files that do not match accept before adding them', async () => {
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const wrapper = mount(Upload, {
            props: {
                accept: 'image/*',
                autoUpload: false,
                onError,
            },
        })

        await getExposed(wrapper).handleFileSelect([
            createFile('notes.txt', 'text/plain'),
            createFile('photo.png', 'image/png'),
        ])

        const emitted = wrapper.emitted('update:fileList')
        expect(emitted).toBeTruthy()
        const files = emitted![0][0] as UploadFile[]
        expect(files).toHaveLength(1)
        expect(files[0].name).toBe('photo.png')
        expect(onError).toHaveBeenCalledTimes(1)
        expect(onError.mock.calls[0][1].name).toBe('notes.txt')
    })

    it('marks an uploading file as canceled when removed', async () => {
        const controller = new AbortController()
        const uploadingFile: UploadFile = {
            id: 'f1',
            name: 'photo.png',
            size: 1024,
            type: 'image/png',
            status: 'uploading',
            progress: 42,
            abortController: controller,
        }
        const wrapper = mount(Upload, {
            props: {
                fileList: [uploadingFile],
                autoUpload: false,
            },
        })

        await getExposed(wrapper).handleFileRemove(uploadingFile)

        expect(uploadingFile.status).toBe('canceled')
        expect(controller.signal.aborted).toBe(true)

        const files = wrapper.emitted('update:fileList')!.at(-1)![0] as UploadFile[]
        expect(files.some(f => f.id === 'f1')).toBe(false)
    })

    it('handles limit quota individually without discarding valid files', async () => {
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const wrapper = mount(Upload, {
            props: {
                limit: 2,
                autoUpload: false,
                onError,
            },
        })

        await getExposed(wrapper).handleFileSelect([
            createFile('f1.txt', 'text/plain'),
            createFile('f2.txt', 'text/plain'),
            createFile('f3.txt', 'text/plain'),
        ])

        const emitted = wrapper.emitted('update:fileList')
        expect(emitted).toBeTruthy()
        const files = emitted!.at(-1)![0] as UploadFile[]
        expect(files).toHaveLength(2)
        expect(files.map(f => f.name)).toEqual(['f1.txt', 'f2.txt'])
        expect(onError).toHaveBeenCalledTimes(1)
        expect(onError.mock.calls[0][1].name).toBe('f3.txt')
    })

    it('uploads files concurrently when autoUpload is true', async () => {
        const activeUploads: string[] = []
        let maxConcurrent = 0
        interface PendingUpload {
            resolve: () => void
        }
        const pendingUploads = new Map<string, PendingUpload>()

        const httpRequest = vi.fn((options: UploadRequestOptions): Promise<void> => new Promise<void>((resolve) => {
            activeUploads.push(options.file.name)
            maxConcurrent = Math.max(maxConcurrent, activeUploads.length)
            pendingUploads.set(options.file.name, {
                resolve: () => {
                    activeUploads.splice(activeUploads.indexOf(options.file.name), 1)
                    options.onSuccess({ ok: true })
                    resolve()
                },
            })
        }))

        const wrapper = mount(Upload, {
            props: {
                autoUpload: true,
                httpRequest,
            },
        })

        const selectionPromise = getExposed(wrapper).handleFileSelect([
            createFile('f1.txt', 'text/plain'),
            createFile('f2.txt', 'text/plain'),
        ])

        await flushPromises()

        expect(httpRequest).toHaveBeenCalledTimes(2)
        expect(maxConcurrent).toBe(2)

        for (const pendingUpload of pendingUploads.values()) {
            pendingUpload.resolve()
        }
        await selectionPromise
    })

    it.each(['false', 'rejection'] as const)('uploads accepted files around a pending validation that ends with %s', async (outcome) => {
        const first = createFile('first.txt', 'text/plain')
        const invalid = createFile('invalid.txt', 'text/plain')
        const last = createFile('last.txt', 'text/plain')
        const validationError = new Error('Validation service unavailable')
        let finishValidation!: (allowed: boolean) => void
        let rejectValidation!: (error: Error) => void
        const validation = new Promise<boolean>((resolve, reject) => {
            finishValidation = resolve
            rejectValidation = reject
        })
        let finishFirstUpload!: () => void
        const beforeUpload = vi.fn((file: File): boolean | Promise<boolean> => file !== invalid || validation)
        const httpRequest = vi.fn((options: UploadRequestOptions): Promise<void> => {
            if (options.file.name === first.name) {
                return new Promise<void>((resolve) => {
                    finishFirstUpload = () => {
                        options.onSuccess({})
                        resolve()
                    }
                })
            }
            options.onSuccess({})
            return Promise.resolve()
        })
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const fileList = ref<UploadFile[]>([])
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: fileList.value,
                beforeUpload,
                httpRequest,
                onError,
                'onUpdate:fileList': files => { fileList.value = files },
            }),
        })
        const upload = wrapper.getComponent(Upload)

        const selection = getExposed(upload).handleFileSelect([first, invalid, last])
        await flushPromises()

        expect(beforeUpload.mock.calls.map(([file]) => file)).toEqual([first, invalid])
        expect(httpRequest.mock.calls.map(([options]) => options.file)).toEqual([first])
        expect(fileList.value).toMatchObject([{ name: first.name, status: 'uploading' }])

        if (outcome === 'false') {
            finishValidation(false)
        } else {
            rejectValidation(validationError)
        }
        await flushPromises()

        expect(beforeUpload.mock.calls.map(([file]) => file)).toEqual([first, invalid, last])
        expect(httpRequest.mock.calls.map(([options]) => options.file)).toEqual([first, last])
        expect(fileList.value).toMatchObject([
            { name: first.name, status: 'uploading' },
            { name: last.name, status: 'success' },
        ])
        if (outcome === 'false') {
            expect(onError).not.toHaveBeenCalled()
        } else {
            const error = { message: validationError.message }
            expect(onError).toHaveBeenCalledExactlyOnceWith(
                error,
                expect.objectContaining({ name: invalid.name, status: 'error', error }),
            )
        }
        expect(upload.emitted('file-error')).toBeUndefined()
        finishFirstUpload()
        await selection
        expect(upload.emitted<UploadFile[]>('file-success')?.map(([file]) => file.raw)).toEqual([last, first])
        wrapper.unmount()
    })

    it('honors synchronous removal from the file-change handler', async () => {
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => options.onSuccess({}))
        const wrapper = mount(Upload, {
            props: {
                httpRequest,
                onFileChange: (file: UploadFile): Promise<void> => getExposed(wrapper).handleFileRemove(file),
            },
        })

        await getExposed(wrapper).handleFileSelect([createFile('removed.txt', 'text/plain')])

        expect(wrapper.emitted('file-remove')).toHaveLength(1)
        expect(httpRequest).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it.each([true, false])('settles a controlled removal during file-change when accepted is %s', async (acceptRemoval) => {
        const files = ref<UploadFile[]>([])
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => options.onSuccess({}))
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                httpRequest,
                'onUpdate:fileList': (value: UploadFile[]) => {
                    if (value.length || acceptRemoval) files.value = value
                },
                onFileChange: (file: UploadFile) => getExposed(wrapper.getComponent(Upload)).handleFileRemove(file),
            }),
        })
        const upload = wrapper.getComponent(Upload)

        await getExposed(upload).handleFileSelect([createFile('selected.txt', 'text/plain')])

        const [file] = upload.emitted<UploadFile[]>('file-change')![0]
        expect(files.value).toEqual(acceptRemoval ? [] : [file])
        expect(file.status).toBe(acceptRemoval ? 'canceled' : 'success')
        expect(httpRequest).toHaveBeenCalledTimes(acceptRemoval ? 0 : 1)
        expect(upload.emitted('file-remove')).toEqual(acceptRemoval ? [[file]] : undefined)
        wrapper.unmount()
    })

    it('emits file-change only for ready files kept by the list update handler', async () => {
        const wrapper = mount(Upload, {
            props: {
                autoUpload: false,
                'onUpdate:fileList': (files: UploadFile[]) => {
                    const file = files.find(item => item.name === 'removed.txt')
                    if (file) void getExposed(wrapper).handleFileRemove(file)
                },
            },
        })

        await getExposed(wrapper).handleFileSelect([
            createFile('removed.txt', 'text/plain'),
            createFile('retained.txt', 'text/plain'),
        ])

        expect(wrapper.emitted('file-remove')).toHaveLength(1)
        expect(wrapper.emitted<UploadFile[]>('file-change')).toEqual([
            [expect.objectContaining({ name: 'retained.txt', status: 'ready' })],
        ])
        wrapper.unmount()
    })

    it.each(['ignored update', 'list update', 'file change'] as const)('honors the controlled list after %s before starting requests', async (removal) => {
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => options.onSuccess({}))
        const fileList = ref<UploadFile[]>([])
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: fileList.value,
                httpRequest,
                'onUpdate:fileList': (files: UploadFile[]) => {
                    if (removal !== 'ignored update') fileList.value = removal === 'list update' ? [] : files
                },
                onFileChange: () => {
                    if (removal === 'file change') fileList.value = []
                },
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)

        await getExposed(upload).handleFileSelect([createFile('rejected.txt', 'text/plain')])

        expect(fileList.value).toEqual([])
        expect(upload.findComponent(UploadFileItem).exists()).toBe(false)
        expect(httpRequest).not.toHaveBeenCalled()
        expect(upload.emitted('file-success')).toBeUndefined()
        wrapper.unmount()
    })

    it.each([undefined, 1])('proposes concurrent selections independently with limit %s', async (limit) => {
        const ignored = createFile('ignored.txt', 'text/plain')
        const accepted = createFile('accepted.txt', 'text/plain')
        const proposals: string[][] = []
        const fileList = ref<UploadFile[]>([])
        const onError = vi.fn()
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => options.onSuccess({}))
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: fileList.value,
                limit,
                onError,
                httpRequest,
                'onUpdate:fileList': files => {
                    proposals.push(files.map(file => file.name))
                    if (files.at(-1)?.name === accepted.name) fileList.value = files
                },
            }),
        })
        const upload = getExposed(wrapper.getComponent(Upload))

        await Promise.all([upload.handleFileSelect([ignored]), upload.handleFileSelect([accepted])])

        expect(proposals).toEqual([[ignored.name], [accepted.name]])
        expect(fileList.value).toMatchObject([{ name: accepted.name, status: 'success' }])
        expect(httpRequest.mock.calls.map(([options]) => options.file.name)).toEqual([accepted.name])
        expect(onError).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('admits files from another selection while a validator is pending', async () => {
        let finishValidation!: (allowed: boolean) => void
        const validation = new Promise<boolean>((resolve) => { finishValidation = resolve })
        const pending = createFile('pending.txt', 'text/plain')
        const accepted = createFile('accepted.txt', 'text/plain')
        const onError = vi.fn()
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => options.onSuccess({}))
        const wrapper = mount(Upload, {
            props: {
                beforeUpload: file => file !== pending || validation,
                httpRequest,
                limit: 1,
                onError,
            },
        })
        const upload = getExposed(wrapper)
        const pendingSelection = upload.handleFileSelect([pending])
        const acceptedSelection = upload.handleFileSelect([accepted])

        await flushPromises()
        expect(httpRequest.mock.calls.map(([options]) => options.file.name)).toEqual([accepted.name])
        finishValidation(true)
        await Promise.all([pendingSelection, acceptedSelection])

        expect(httpRequest.mock.calls.map(([options]) => options.file.name)).toEqual([accepted.name])
        expect(onError).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ name: pending.name }))
        wrapper.unmount()
    })

    it.each([
        { mode: 'reject', autoUpload: false },
        { mode: 'accept', autoUpload: false },
        { mode: 'uncontrolled', autoUpload: false },
        { mode: 'accept', autoUpload: true },
    ])('waits for admission before retrying from file-change with $mode and autoUpload=$autoUpload', async ({ mode, autoUpload }) => {
        const fileList = ref<UploadFile[]>([])
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => options.onSuccess({}))
        let requestsDuringEvent!: number
        let retry!: Promise<void>
        const wrapper = mount({
            setup: () => () => h(Upload, {
                ...(mode !== 'uncontrolled' && {
                    fileList: fileList.value,
                    'onUpdate:fileList': (files: UploadFile[]) => {
                        if (mode === 'accept') fileList.value = files
                    },
                }),
                autoUpload,
                httpRequest,
                onFileChange: (file: UploadFile) => {
                    retry = getExposed(wrapper.getComponent(Upload)).retryUpload(file)
                    requestsDuringEvent = httpRequest.mock.calls.length
                },
            }),
        })
        const upload = wrapper.getComponent(Upload)

        await getExposed(upload).handleFileSelect([createFile('manual.txt', 'text/plain')])
        await retry

        expect(requestsDuringEvent).toBe(0)
        const [file] = upload.emitted<UploadFile[]>('file-change')![0]
        if (mode === 'reject') {
            expect(httpRequest).not.toHaveBeenCalled()
            expect(file.status).toBe('canceled')
            expect(file.retryCount).toBeUndefined()
        } else {
            expect(httpRequest).toHaveBeenCalledTimes(1)
            expect(file.status).toBe('success')
            expect(file.retryCount).toBe(1)
        }
        wrapper.unmount()
    })

    it('上传失败沿用当前语言、原始文件名及校验钩子的提示', async () => {
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const file = new File(['file'], 'resume-{limit}.txt', { type: 'text/plain' })
        const wrapper = mount(Upload, {
            global: { provide: { [LOCALE_INJECTION_KEY as symbol]: en } },
            props: { autoUpload: false, maxSize: file.size - 1, onError },
        })
        const upload = getExposed(wrapper)
        await upload.handleFileSelect([file])
        await wrapper.setProps({ maxSize: file.size, accept: 'image/*' })
        await upload.handleFileSelect([file])
        await wrapper.setProps({ accept: 'text/plain', limit: 0 })
        await upload.handleFileSelect([file])
        await wrapper.setProps({ limit: 1, beforeUpload: () => Promise.reject(new Error()) })
        await upload.handleFileSelect([file])
        const custom = '请选择最新版本'
        await wrapper.setProps({ beforeUpload: () => Promise.reject(new Error(custom)) })
        await upload.handleFileSelect([file])
        expect(onError.mock.calls.map(([error]) => error.message)).toEqual([
            `${file.name} exceeds the file size limit.`,
            `${file.name} has an unsupported file type.`,
            'Maximum 0 files can be uploaded',
            `${file.name} failed validation.`,
            custom,
        ])
    })

    it.each([[zhCN, '文件 sample.txt 上传失败'], [en, 'Failed to upload sample.txt.']] as const)('请求异常没有提供文案时使用本地化文件名提示 %#', async (locale, message) => {
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const wrapper = mount(Upload, {
            global: { provide: { [LOCALE_INJECTION_KEY as symbol]: locale } },
            props: { onError, httpRequest: async () => { throw new Error() } },
        })

        await getExposed(wrapper).handleFileSelect([new File(['text'], 'sample.txt')])
        await flushPromises()

        expect(onError.mock.calls[0][0].message).toBe(message)
    })

    it('保留请求返回的错误码并补齐空白提示', async () => {
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const wrapper = mount(Upload, {
            props: { onError, httpRequest: async options => options.onError({ code: 'EXPIRED', message: '   ' }) },
        })
        await getExposed(wrapper).handleFileSelect([new File(['text'], 'sample.txt')])
        await flushPromises()

        expect(onError.mock.calls[0][0]).toEqual({ code: 'EXPIRED', message: '文件 sample.txt 上传失败' })
    })

    it.each([[zhCN, '已达到最大重试次数 (2)'], [en, 'Retry limit reached (2)']] as const)('根据当前语言提示已达重试上限 %#', async (locale, message) => {
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const failedFile: UploadFile = {
            id: 'failed-1',
            name: 'f.txt',
            size: 100,
            type: 'text/plain',
            status: 'error',
            progress: 0,
            retryCount: 2,
        }
        const wrapper = mount(Upload, {
            global: { provide: { [LOCALE_INJECTION_KEY as symbol]: locale } },
            props: { fileList: [failedFile], maxRetries: 2, autoUpload: false, onError },
        })

        await getExposed(wrapper).retryUpload(failedFile)
        expect(onError).toHaveBeenCalledTimes(1)
        expect(onError.mock.calls[0][0].message).toBe(message)
        expect(wrapper.emitted('file-error')).toBeTruthy()
    })

    it.each(['removed', 'vetoed', 'replaced'] as const)('ignores retry for a %s file', async (outcome) => {
        const fileList = ref<UploadFile[]>([])
        const onError = vi.fn()
        const httpRequest = vi.fn(async (options: UploadRequestOptions) => options.onSuccess({}))
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: fileList.value,
                autoUpload: false,
                onError,
                httpRequest,
                'onUpdate:fileList': (value: UploadFile[]) => {
                    if (outcome !== 'vetoed') fileList.value = value
                },
            }),
        })
        const upload = wrapper.getComponent(Upload)
        const exposed = getExposed(upload)
        await exposed.handleFileSelect([createFile('original.txt', 'text/plain')])
        const [file] = upload.emitted<UploadFile[]>('file-change')![0]
        if (outcome === 'removed') {
            await exposed.handleFileRemove(file)
        } else if (outcome === 'replaced') {
            fileList.value = [createListEntry(file.id, createFile('different.txt', 'text/plain'))]
            await nextTick()
        }

        await exposed.retryUpload(file)

        expect(file.retryCount).toBeUndefined()
        expect(httpRequest).not.toHaveBeenCalled()
        expect(onError).not.toHaveBeenCalled()
        expect(upload.emitted('file-error')).toBeUndefined()
        expect(upload.emitted('file-success')).toBeUndefined()
        wrapper.unmount()
    })

    it('refreshes the preview and uploads the replacement when the parent changes the raw file under the same id', async () => {
        const oldRaw = createFile('original.png', 'image/png')
        const newRaw = createFile('replacement.png', 'image/png')
        const fileList = ref([createListEntry('image', oldRaw)])
        const objectUrl = (file: File): string => `blob:${file.name}`
        const createUrl = vi.spyOn(URL, 'createObjectURL').mockImplementation(file => objectUrl(file as File))
        const revokeUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
        const httpRequest = vi.fn(async (options: UploadRequestOptions) => options.onSuccess({}))
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: fileList.value,
                'onUpdate:fileList': (value: UploadFile[]) => { fileList.value = value },
                autoUpload: false,
                httpRequest,
                listType: 'picture',
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)

        try {
            expect(upload.get('img').attributes('src')).toBe(objectUrl(oldRaw))

            fileList.value = [createListEntry('image', newRaw)]
            await nextTick()

            expect(upload.get('img').attributes()).toMatchObject({ alt: '', src: objectUrl(newRaw) })
            expect(upload.get('[data-upload-file-id] p').text()).toBe(newRaw.name)
            expect(revokeUrl).toHaveBeenCalledExactlyOnceWith(objectUrl(oldRaw))
            expect(createUrl.mock.calls.map(([file]) => file)).toEqual([oldRaw, newRaw])
            await getExposed(upload).retryUpload(fileList.value[0])

            expect(httpRequest.mock.calls.map(([request]) => request.file)).toEqual([newRaw])
            expect(upload.emitted('file-success')).toEqual([[fileList.value[0]]])
        } finally {
            wrapper.unmount()
            createUrl.mockRestore()
            revokeUrl.mockRestore()
        }
    })

    it.each(['success', 'error'] as const)('keeps a replacement independent of the previous file request ending in %s', async (outcome) => {
        const oldRaw = createFile('original.txt', 'text/plain')
        const newRaw = createFile('replacement.txt', 'text/plain')
        const oldFile = createListEntry('shared-id', oldRaw)
        const newFile = createListEntry('shared-id', newRaw)
        const fileList = ref([oldFile])
        const oldRequest = defer<void>()
        const newRequest = defer<void>()
        const onError = vi.fn()
        const httpRequest = vi.fn((options: UploadRequestOptions) => options.file === oldRaw ? oldRequest.promise : newRequest.promise)
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: fileList.value,
                'onUpdate:fileList': (value: UploadFile[]) => { fileList.value = value },
                httpRequest,
                onError,
                autoUpload: false,
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)
        const exposed = getExposed(upload)
        const first = exposed.retryUpload(oldFile)

        fileList.value = [newFile]
        await nextTick()
        const second = exposed.retryUpload(newFile)
        const [[previous], [replacement]] = httpRequest.mock.calls

        expect(previous.file).toBe(oldRaw)
        expect(previous.signal.aborted).toBe(false)
        expect(replacement.file).toBe(newRaw)

        previous.onProgress(LATE_PROGRESS_PERCENT)
        if (outcome === 'success') previous.onSuccess({})
        else previous.onError({ message: 'Previous request failed' })
        oldRequest.resolve()
        await first

        expect(fileList.value[0]).toMatchObject({ status: 'uploading', progress: 0, raw: newRaw })
        expect(fileList.value[0].abortController?.signal).toBe(replacement.signal)
        expect(fileList.value[0].error).toBeUndefined()
        expect(upload.emitted('file-success')).toBeUndefined()
        expect(upload.emitted('file-error')).toBeUndefined()
        expect(onError).not.toHaveBeenCalled()
        replacement.onSuccess({})
        newRequest.resolve()
        await second
        expect(upload.emitted('file-success')).toEqual([[fileList.value[0]]])
        wrapper.unmount()
    })

    it('isolates the active request when the controlled parent changes a file in place', async () => {
        const firstRaw = createFile('original.txt', 'text/plain')
        const nextRaw = createFile('replacement.txt', 'text/plain')
        const files = ref([createListEntry('shared-id', firstRaw)])
        const firstRequest = defer<void>()
        const nextRequest = defer<void>()
        const httpRequest = vi.fn((options: UploadRequestOptions) => options.file === firstRaw ? firstRequest.promise : nextRequest.promise)
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                'onUpdate:fileList': (value: UploadFile[]) => { files.value = value },
                httpRequest,
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)
        const { retryUpload } = getExposed(upload)
        const item = files.value[0]
        const first = retryUpload(item)
        const [[original]] = httpRequest.mock.calls

        Object.assign(item, createListEntry(item.id, nextRaw))
        original.onProgress(LATE_PROGRESS_PERCENT)
        await nextTick()
        expect(item).toMatchObject({ name: nextRaw.name, raw: nextRaw, status: 'ready', progress: 0 })
        expect(item.abortController).toBeUndefined()

        const second = retryUpload(item)
        const [, [replacement]] = httpRequest.mock.calls
        expect(httpRequest.mock.calls.map(([options]) => options.file)).toEqual([firstRaw, nextRaw])
        expect(original.signal.aborted).toBe(false)

        original.onSuccess({})
        firstRequest.resolve()
        await first
        expect(item.status).toBe('uploading')
        expect(item.progress).toBe(0)
        expect(item.abortController?.signal).toBe(replacement.signal)
        expect(upload.emitted('file-success')).toBeUndefined()

        replacement.onSuccess({})
        nextRequest.resolve()
        await second
        expect(upload.emitted('file-success')).toEqual([[item]])
        wrapper.unmount()
    })

    it('targets the current controlled entry after a same-name raw-less entry is removed', async () => {
        const replacement = createListEntry('shared-id', createFile('shared.txt', 'text/plain'))
        const { raw: _raw, ...oldFile } = replacement
        const files = ref<UploadFile[]>([oldFile])
        const httpRequest = vi.fn(async (options: UploadRequestOptions) => options.onSuccess({}))
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                'onUpdate:fileList': (value: UploadFile[]) => { files.value = value },
                httpRequest,
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)
        const { retryUpload, handleFileRemove } = getExposed(upload)
        const currentRawless = { ...oldFile }
        files.value = [currentRawless]
        await nextTick()
        await handleFileRemove(currentRawless)
        expect(upload.emitted('file-remove')).toEqual([[oldFile]])

        files.value = [replacement]
        await nextTick()
        await retryUpload(oldFile)
        await handleFileRemove(currentRawless)

        expect(files.value).toEqual([replacement])
        expect(httpRequest).not.toHaveBeenCalled()
        expect(upload.emitted('file-remove')).toEqual([[oldFile]])
        expect(upload.emitted('file-success')).toBeUndefined()

        await retryUpload(replacement)
        expect(upload.emitted('file-success')).toEqual([[replacement]])
        await handleFileRemove(replacement)
        expect(files.value).toEqual([])
        expect(upload.emitted('file-remove')).toEqual([[oldFile], [replacement]])
        wrapper.unmount()
    })

    it('settles removal when the parent accepts it and inserts a different file under the same id', async () => {
        const original = createListEntry('shared-id', createFile('original.txt', 'text/plain'))
        const replacement = createListEntry('shared-id', createFile('replacement.txt', 'text/plain'))
        const files = ref([original])
        const request = defer<void>()
        const httpRequest = vi.fn((_options: UploadRequestOptions) => request.promise)
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                'onUpdate:fileList': (value: UploadFile[]) => { files.value = [...value, replacement] },
                httpRequest,
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)
        const { retryUpload, handleFileRemove } = getExposed(upload)
        const uploading = retryUpload(original)
        const [[options]] = httpRequest.mock.calls

        await Promise.all([handleFileRemove(original), handleFileRemove(original)])

        expect(options.signal.aborted).toBe(true)
        expect(original.status).toBe('canceled')
        expect(files.value).toEqual([replacement])
        expect(upload.text()).toContain(replacement.name)
        expect(upload.emitted('file-remove')).toEqual([[original]])
        options.onSuccess({})
        request.resolve()
        await uploading
        expect(replacement.status).toBe('ready')
        expect(upload.emitted('file-success')).toBeUndefined()
        wrapper.unmount()
    })

    it('cleans up abortController when upload completes or errors', async () => {
        let savedOptions: Pick<UploadRequestOptions, 'onSuccess'> | null = null
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => {
            savedOptions = options
        })

        const wrapper = mount(Upload, {
            props: {
                autoUpload: true,
                httpRequest,
            },
        })

        await getExposed(wrapper).handleFileSelect([createFile('f.txt', 'text/plain')])
        const files = wrapper.emitted('update:fileList')![0][0] as UploadFile[]
        const file = files[0]

        expect(file.status).toBe('uploading')
        expect(file.abortController).toBeDefined()

        savedOptions!.onSuccess({ ok: true })
        expect(file.status).toBe('success')
        expect(file.abortController).toBeUndefined()
    })

    it.each([true, false])('preserves uploading status when a parent snapshot includes raw: %s', async (includesRaw) => {
        let savedOptions: Pick<UploadRequestOptions, 'onSuccess' | 'signal'> | null = null
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => {
            savedOptions = options
        })

        const wrapper = mount(Upload, {
            props: {
                autoUpload: true,
                httpRequest,
            },
        })

        await getExposed(wrapper).handleFileSelect([createFile('sync.txt', 'text/plain')])
        const files = wrapper.emitted('update:fileList')![0][0] as UploadFile[]
        const file = files[0]
        expect(file.status).toBe('uploading')

        const { raw, ...snapshot } = file
        await wrapper.setProps({
            fileList: [{ ...snapshot, status: 'ready', ...(includesRaw && { raw }) }],
        })

        expect(file.raw).toBe(raw)
        expect(file.status).toBe('uploading')
        expect(file.abortController).toBeDefined()
        expect(savedOptions!.signal.aborted).toBe(false)

        savedOptions!.onSuccess({ ok: true })
        expect(file.status).toBe('success')
    })

    it('updates the rendered file list during progress and when requests settle', async () => {
        const requests: UploadRequestOptions[] = []
        const resolveRequests: Array<() => void> = []
        const httpRequest = vi.fn((options: UploadRequestOptions): Promise<void> => new Promise<void>((resolve) => {
            requests.push(options)
            resolveRequests.push(resolve)
        }))
        const wrapper = mount(Upload, {
            props: { autoUpload: true, httpRequest },
            slots: createUploadSlots(),
        })
        const selectionPromise = getExposed(wrapper).handleFileSelect([
            createFile('complete.txt', 'text/plain'),
            createFile('failed.txt', 'text/plain'),
        ])
        await flushPromises()

        const fileList = wrapper.findComponent(UploadFileList)
        expect(requests).toHaveLength(2)
        expect(fileList.text()).toContain('0%')

        requests[0].onProgress(42)
        await flushPromises()
        expect(fileList.text()).toContain('42%')

        requests[0].onSuccess({ ok: true })
        requests[1].onError({ message: 'Upload rejected' })
        resolveRequests[0]()
        resolveRequests[1]()
        await selectionPromise
        await flushPromises()

        expect(fileList.text()).toContain('[ UPLOADED ]')
        expect(fileList.text()).toContain('Upload rejected')
        expect(wrapper.emitted('file-success')).toHaveLength(1)
        expect(wrapper.emitted('file-error')).toHaveLength(1)
        wrapper.unmount()
    })

    it('aborts an active request when the controlled fileList removes it', async (): Promise<void> => {
        let savedOptions: UploadRequestOptions | undefined
        let rejectRequest!: (reason: Error) => void
        const onError: (error: UploadError, file: UploadFile) => void = vi.fn()
        const httpRequest: (options: UploadRequestOptions) => Promise<void> = vi.fn((options: UploadRequestOptions): Promise<void> => new Promise<void>((_resolve: (value: void | PromiseLike<void>) => void, reject: (reason?: unknown) => void): void => {
            savedOptions = options
            rejectRequest = reject
        }))
        const wrapper: VueWrapper = mount(Upload, {
            props: {
                fileList: [],
                httpRequest,
                onError,
            },
        })

        const selectionPromise: Promise<void> = getExposed(wrapper).handleFileSelect([createFile('controlled.txt', 'text/plain')])
        await flushPromises()
        const selectedFiles: UploadFile[] = wrapper.emitted('update:fileList')![0][0] as UploadFile[]
        const file: UploadFile = selectedFiles[0]
        expect(savedOptions!.signal.aborted).toBe(false)

        await wrapper.setProps({ fileList: selectedFiles })
        expect(savedOptions!.signal.aborted).toBe(false)

        await wrapper.setProps({ fileList: [] })
        expect(savedOptions!.signal.aborted).toBe(true)
        expect(file.status).toBe('canceled')

        savedOptions!.onProgress(LATE_PROGRESS_PERCENT)
        savedOptions!.onSuccess({ ok: true })
        savedOptions!.onError({ message: 'late failure' })
        rejectRequest(new Error('late rejection'))
        await selectionPromise

        expect(file.progress).toBe(0)
        expect(file.status).toBe('canceled')
        expect(wrapper.emitted('file-success')).toBeUndefined()
        expect(wrapper.emitted('file-error')).toBeUndefined()
        expect(wrapper.emitted('file-remove')).toBeUndefined()
        expect(onError).not.toHaveBeenCalled()
    })

    it.each([true, false])('settles a removal against the parent list when accepted is %s', async (acceptRemoval) => {
        const files = ref<UploadFile[]>([])
        let finishRequest!: () => void
        let resolveBeforeRemove!: (allowed: boolean) => void
        const httpRequest = vi.fn((_options: UploadRequestOptions) => new Promise<void>(resolve => { finishRequest = resolve }))
        const beforeRemove = (): Promise<boolean> => new Promise(resolve => { resolveBeforeRemove = resolve })
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                httpRequest,
                beforeRemove,
                'onUpdate:fileList': (value: UploadFile[]) => {
                    if (value.length || acceptRemoval) files.value = value
                },
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)
        const selection = getExposed(upload).handleFileSelect([createFile('current.txt', 'text/plain')])
        await flushPromises()
        const [file] = files.value
        const [options] = httpRequest.mock.calls[0]

        await upload.get(`button[aria-label="${zhCN.upload.deleteFile}"]`).trigger('click')
        expect(upload.emitted('update:fileList')).toHaveLength(1)
        expect(options.signal.aborted).toBe(false)
        resolveBeforeRemove(true)
        await flushPromises()

        expect(upload.emitted('update:fileList')!.at(-1)).toEqual([[]])
        expect(upload.findComponent(UploadFileItem).exists()).toBe(!acceptRemoval)
        expect(options.signal.aborted).toBe(acceptRemoval)
        expect(file.status).toBe(acceptRemoval ? 'canceled' : 'uploading')
        expect(upload.emitted('file-remove')).toEqual(acceptRemoval ? [[file]] : undefined)

        options.onProgress(LATE_PROGRESS_PERCENT)
        expect(file.progress).toBe(acceptRemoval ? 0 : LATE_PROGRESS_PERCENT)
        options.onSuccess({})
        finishRequest()
        await selection
        expect(upload.emitted('file-success')).toEqual(acceptRemoval ? undefined : [[file]])
        wrapper.unmount()
    })

    it.each([
        [true, 'success'],
        [true, 'error'],
        [false, 'success'],
        [false, 'error'],
    ] as const)('delivers queued upload reports after the removal decision (%s, %s)', async (acceptRemoval, outcome) => {
        const files = ref<UploadFile[]>([])
        const onError = vi.fn()
        const finishRequests: Array<() => void> = []
        const httpRequest = vi.fn((_options: UploadRequestOptions) => new Promise<void>(resolve => { finishRequests.push(resolve) }))
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                httpRequest,
                onError,
                'onUpdate:fileList': (value: UploadFile[]) => {
                    if (value.length > files.value.length || acceptRemoval) files.value = value
                },
            }),
        })
        const upload = wrapper.getComponent(Upload)
        const exposed = getExposed(upload)
        const selection = exposed.handleFileSelect([
            createFile('target.txt', 'text/plain'),
            createFile('other.txt', 'text/plain'),
        ])
        await flushPromises()
        const [target, other] = files.value
        const [[targetRequest], [otherRequest]] = httpRequest.mock.calls
        const error: UploadError = { message: 'Request failed' }

        const report = Promise.resolve().then(() => {
            targetRequest.onProgress(LATE_PROGRESS_PERCENT)
            if (outcome === 'success') targetRequest.onSuccess({})
            else targetRequest.onError(error)
            targetRequest.onError(error)
            otherRequest.onSuccess({})
            expect(other.status).toBe('success')
            expect(target.status).toBe('uploading')
            expect(target.progress).toBe(0)
        })
        await Promise.all([exposed.handleFileRemove(target), report])
        finishRequests.forEach(finish => finish())
        await selection

        expect(targetRequest.signal.aborted).toBe(acceptRemoval)
        expect(otherRequest.signal.aborted).toBe(false)
        expect(target.status).toBe(acceptRemoval ? 'canceled' : outcome)
        expect(upload.emitted('file-remove')).toEqual(acceptRemoval ? [[target]] : undefined)
        expect(upload.emitted('file-success')).toEqual(!acceptRemoval && outcome === 'success' ? [[other], [target]] : [[other]])
        expect(upload.emitted('file-error')).toEqual(!acceptRemoval && outcome === 'error' ? [[target, error]] : undefined)
        expect(onError).toHaveBeenCalledTimes(!acceptRemoval && outcome === 'error' ? 1 : 0)
        if (outcome === 'error') expect(target.progress).toBe(acceptRemoval ? 0 : LATE_PROGRESS_PERCENT)
        wrapper.unmount()
    })

    it.each(['allowed', 'denied', 'rejected'] as const)('coalesces removal confirmation when %s and allows a new attempt after denial', async (decision) => {
        const confirmation = defer<boolean>()
        const beforeRemove = vi.fn<(file: UploadFile) => boolean | Promise<boolean>>()
            .mockReturnValueOnce(confirmation.promise)
            .mockReturnValue(true)
        const file = createListEntry('target', createFile('target.txt', 'text/plain'))
        const wrapper = mount(Upload, { props: { fileList: [file], beforeRemove, autoUpload: false }, slots: createUploadSlots() })
        const { handleFileRemove } = getExposed(wrapper)

        const first = handleFileRemove(file)
        const second = handleFileRemove({ ...file })
        expect(beforeRemove).toHaveBeenCalledExactlyOnceWith(file)
        expect(wrapper.emitted('update:fileList')).toBeUndefined()

        const outcomes = Promise.allSettled([first, second])
        const failure = new Error('Confirmation failed')
        if (decision === 'rejected') confirmation.reject(failure)
        else confirmation.resolve(decision === 'allowed')
        expect(await outcomes).toEqual(decision === 'rejected'
            ? [{ status: 'rejected', reason: failure }, { status: 'rejected', reason: failure }]
            : [{ status: 'fulfilled', value: undefined }, { status: 'fulfilled', value: undefined }])

        if (decision !== 'allowed') {
            expect(wrapper.emitted('file-remove')).toBeUndefined()
            await handleFileRemove(file)
            expect(beforeRemove).toHaveBeenCalledTimes(2)
        }
        expect(wrapper.emitted('update:fileList')).toEqual([[[]]])
        expect(wrapper.emitted('file-remove')).toEqual([[file]])
        wrapper.unmount()
    })

    it.each(['replacement', 'reinserted'] as const)('leaves a %s entry intact after a stale removal confirmation', async (outcome) => {
        const file = createListEntry('shared-id', createFile('original.txt', 'text/plain'))
        const nextFile = outcome === 'replacement' ? createListEntry(file.id, createFile('replacement.txt', 'text/plain')) : file
        const fileList = ref([file])
        const confirmation = defer<boolean>()
        const beforeRemove = vi.fn<(file: UploadFile) => boolean | Promise<boolean>>()
            .mockReturnValueOnce(confirmation.promise)
            .mockReturnValue(true)
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: fileList.value,
                autoUpload: false,
                beforeRemove,
                'onUpdate:fileList': (value: UploadFile[]) => { fileList.value = value },
            }, createUploadSlots()),
        })
        const upload = wrapper.getComponent(Upload)
        const { handleFileRemove } = getExposed(upload)
        const removal = handleFileRemove(file)

        if (outcome === 'reinserted') {
            fileList.value = []
            await nextTick()
        }
        fileList.value = [nextFile]
        await nextTick()
        confirmation.resolve(true)
        await removal

        expect(fileList.value).toEqual([nextFile])
        expect(upload.text()).toContain(nextFile.name)
        expect(upload.emitted('update:fileList')).toBeUndefined()
        expect(upload.emitted('file-remove')).toBeUndefined()

        await handleFileRemove(nextFile)
        expect(beforeRemove).toHaveBeenCalledTimes(2)
        expect(upload.emitted('file-remove')).toEqual([[nextFile]])
        wrapper.unmount()
    })

    it('composes concurrent controlled removals with the confirmed list', async () => {
        const files = ref<UploadFile[]>([])
        const proposals: string[][] = []
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                autoUpload: false,
                'onUpdate:fileList': (value: UploadFile[]) => {
                    proposals.push(value.map(file => file.name))
                    files.value = value
                },
            }),
        })
        const upload = wrapper.getComponent(Upload)
        const { handleFileSelect, handleFileRemove } = getExposed(upload)
        await handleFileSelect([createFile('first.txt', 'text/plain'), createFile('second.txt', 'text/plain')])
        const [first, second] = files.value
        proposals.length = 0

        await Promise.all([handleFileRemove(first), handleFileRemove(second), handleFileRemove(second)])

        expect(proposals).toEqual([[second.name], []])
        expect(files.value).toEqual([])
        expect(upload.emitted('file-remove')).toEqual([[first], [second]])
        wrapper.unmount()
    })

    it('admits a new file when a concurrent removal frees the last slot', async () => {
        const files = ref<UploadFile[]>([])
        const wrapper = mount({
            setup: () => () => h(Upload, {
                fileList: files.value,
                autoUpload: false,
                limit: 1,
                'onUpdate:fileList': (value: UploadFile[]) => { files.value = value },
            }),
        })
        const upload = getExposed(wrapper.getComponent(Upload))
        const replacement = createFile('replacement.txt', 'text/plain')
        await upload.handleFileSelect([createFile('original.txt', 'text/plain')])

        await Promise.all([
            upload.handleFileRemove(files.value[0]),
            upload.handleFileSelect([replacement]),
        ])

        expect(files.value.map(file => file.raw)).toEqual([replacement])
        wrapper.unmount()
    })

    it('keeps a newer same-id request active when an older request settles late', async (): Promise<void> => {
        const savedOptions: UploadRequestOptions[] = []
        const rejectRequests: Array<(reason: Error) => void> = []
        const resolveRequests: Array<() => void> = []
        const httpRequest: (options: UploadRequestOptions) => Promise<void> = vi.fn((options: UploadRequestOptions): Promise<void> => new Promise<void>((resolve: (value: void | PromiseLike<void>) => void, reject: (reason?: unknown) => void): void => {
            savedOptions.push(options)
            rejectRequests.push(reject)
            resolveRequests.push(resolve)
        }))
        const onError: (error: UploadError, file: UploadFile) => void = vi.fn()
        const wrapper: VueWrapper = mount(Upload, { props: { httpRequest, onError } })

        const selectionPromise: Promise<void> = getExposed(wrapper).handleFileSelect([createFile('retry-same-id.txt', 'text/plain')])
        await flushPromises()
        const file: UploadFile = (wrapper.emitted('update:fileList')![0][0] as UploadFile[])[0]
        const firstOptions: UploadRequestOptions = savedOptions[0]

        const retryPromise: Promise<void> = getExposed(wrapper).retryUpload({ ...file })
        await flushPromises()
        const secondOptions: UploadRequestOptions = savedOptions[1]

        expect(firstOptions.signal.aborted).toBe(true)
        expect(secondOptions.signal.aborted).toBe(false)
        firstOptions.onProgress(LATE_PROGRESS_PERCENT)
        firstOptions.onSuccess({ ok: true })
        firstOptions.onError({ message: 'late failure' })
        rejectRequests[0](new Error('late rejection'))
        await selectionPromise

        expect(file.status).toBe('uploading')
        expect(file.progress).toBe(0)
        expect(file.abortController?.signal).toBe(secondOptions.signal)
        expect(wrapper.emitted('file-success')).toBeUndefined()
        expect(wrapper.emitted('file-error')).toBeUndefined()
        expect(onError).not.toHaveBeenCalled()

        secondOptions.onSuccess({ ok: true })
        resolveRequests[1]()
        await retryPromise

        expect(file.status).toBe('success')
        expect(file.abortController).toBeUndefined()
        expect(wrapper.emitted('file-success')).toHaveLength(1)
    })

    it('keeps a failed file canceled when a synchronous progress watcher removes it during retry', async () => {
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => {
            options.onProgress(LATE_PROGRESS_PERCENT)
            options.onError({ message: 'Upload failed' })
        })
        const wrapper = mount(Upload, { props: { httpRequest } })
        const upload = getExposed(wrapper)
        await upload.handleFileSelect([createFile('failed.txt', 'text/plain')])
        const [file] = wrapper.emitted<UploadFile[]>('file-error')![0]
        const stop = watch(() => file.progress, () => {
            void upload.handleFileRemove(file)
        }, { flush: 'sync' })

        await upload.retryUpload(file)

        stop()
        expect(httpRequest).toHaveBeenCalledTimes(1)
        expect(wrapper.emitted('file-remove')).toHaveLength(1)
        expect(file.status).toBe('canceled')
        expect(file.abortController).toBeUndefined()
        wrapper.unmount()
    })

    it('connects real input and drop events to the parent file list', async () => {
        const wrapper = mount(Upload, {
            props: { autoUpload: false },
            slots: createUploadSlots(),
        })
        const trigger = wrapper.findComponent(UploadTrigger)
        const input = trigger.get('input[type="file"]')
        const inputFile = createFile('input.txt', 'text/plain')
        const droppedFile = createFile('dropped.txt', 'text/plain')

        Object.defineProperty(input.element, 'files', {
            configurable: true,
            value: [inputFile],
        })
        await input.trigger('change')
        await flushPromises()

        const fileList = wrapper.findComponent(UploadFileList)
        expect(fileList.findAllComponents(UploadFileItem)).toHaveLength(1)
        expect(fileList.text()).toContain('input.txt')
        expect(wrapper.emitted('file-change')).toHaveLength(1)

        await trigger.get('[role="button"]').trigger('drop', {
            dataTransfer: { files: [droppedFile] },
        })
        await flushPromises()

        expect(fileList.findAllComponents(UploadFileItem)).toHaveLength(2)
        expect(fileList.text()).toContain('dropped.txt')
        expect(wrapper.emitted('file-change')).toHaveLength(2)
        expect(wrapper.emitted('update:fileList')!.at(-1)![0]).toHaveLength(2)
    })

    it('removes a selected file through the localized action button', async () => {
        const wrapper = mount(Upload, {
            props: { autoUpload: false },
            slots: createUploadSlots(),
        })
        const trigger = wrapper.findComponent(UploadTrigger)
        const input = trigger.get('input[type="file"]')
        const file = createFile('remove.txt', 'text/plain')

        Object.defineProperty(input.element, 'files', {
            configurable: true,
            value: [file],
        })
        await input.trigger('change')
        await flushPromises()

        await wrapper.get(`button[aria-label="${zhCN.upload.deleteFile}"]`).trigger('click')
        await flushPromises()

        expect(wrapper.findComponent(UploadFileItem).exists()).toBe(false)
        expect(wrapper.emitted('file-remove')).toHaveLength(1)
        expect(wrapper.emitted('update:fileList')!.at(-1)![0]).toEqual([])
    })

    it('retries a failed upload through the localized action button', async () => {
        let requestCount = 0
        const httpRequest = vi.fn(async (options: UploadRequestOptions): Promise<void> => {
            requestCount += 1
            if (requestCount === 1) {
                options.onError({ message: 'first failure' })
                return
            }
            options.onSuccess({ ok: true })
        })
        const wrapper = mount(Upload, {
            props: { autoUpload: true, httpRequest },
            slots: createUploadSlots(),
        })
        const input = wrapper.findComponent(UploadTrigger).get('input[type="file"]')
        const file = createFile('retry.txt', 'text/plain')

        Object.defineProperty(input.element, 'files', {
            configurable: true,
            value: [file],
        })
        await input.trigger('change')
        await flushPromises()

        expect(httpRequest).toHaveBeenCalledTimes(1)
        expect(wrapper.emitted('file-error')).toHaveLength(1)
        expect(wrapper.find(`button[aria-label="${zhCN.upload.retryUpload}"]`).exists()).toBe(true)

        await wrapper.get(`button[aria-label="${zhCN.upload.retryUpload}"]`).trigger('click')
        await flushPromises()

        expect(httpRequest).toHaveBeenCalledTimes(2)
        expect(wrapper.emitted('file-success')).toHaveLength(1)
        expect(wrapper.text()).toContain('[ UPLOADED ]')
        expect(wrapper.find(`button[aria-label="${zhCN.upload.retryUpload}"]`).exists()).toBe(false)
    })

    it('does not add or upload a file when beforeUpload resolves after unmount', async () => {
        let resolveBeforeUpload!: (allowed: boolean) => void
        let renderedFiles: UploadFile[] = []
        const beforeUpload = vi.fn((_file: File): Promise<boolean> => new Promise<boolean>((resolve) => {
            resolveBeforeUpload = resolve
        }))
        const httpRequest = vi.fn(async (_options: UploadRequestOptions): Promise<void> => {})
        const wrapper = mount(Upload, {
            props: { beforeUpload, httpRequest },
            slots: {
                'file-list': (slot: UploadFileListSlotProps) => {
                    renderedFiles = slot.files
                    return h('div')
                },
            },
        })

        const selectionPromise = getExposed(wrapper).handleFileSelect([createFile('pending.txt', 'text/plain')])
        await flushPromises()
        expect(beforeUpload).toHaveBeenCalledTimes(1)

        wrapper.unmount()
        resolveBeforeUpload(true)
        await selectionPromise

        expect(wrapper.emitted('update:fileList')).toBeUndefined()
        expect(wrapper.emitted('file-change')).toBeUndefined()
        expect(renderedFiles).toHaveLength(0)
        expect(httpRequest).not.toHaveBeenCalled()
    })

    it('aborts an active request and ignores its callbacks after unmount', async () => {
        let savedOptions: UploadRequestOptions | undefined
        let resolveRequest!: () => void
        const httpRequest = vi.fn((options: UploadRequestOptions): Promise<void> => new Promise<void>((resolve) => {
            savedOptions = options
            resolveRequest = resolve
        }))
        const wrapper = mount(Upload, { props: { httpRequest } })

        const selectionPromise = getExposed(wrapper).handleFileSelect([createFile('active.txt', 'text/plain')])
        await flushPromises()
        expect(httpRequest).toHaveBeenCalledTimes(1)
        const [file] = wrapper.emitted<UploadFile[]>('file-change')![0]

        wrapper.unmount()
        expect(savedOptions!.signal.aborted).toBe(true)
        expect(file.status).toBe('canceled')
        expect(file.abortController).toBeUndefined()
        savedOptions!.onSuccess({ ok: true })
        resolveRequest()
        await selectionPromise

        expect(wrapper.emitted('file-success')).toBeUndefined()
        expect(wrapper.emitted('file-error')).toBeUndefined()
    })

    it('preserves an upload when another view of the same file list unmounts', async () => {
        const files = ref<UploadFile[]>([])
        const showObserver = ref(true)
        let resolveRequest!: () => void
        const request = new Promise<void>(resolve => { resolveRequest = resolve })
        const httpRequest = vi.fn((_options: UploadRequestOptions) => request)
        const wrapper = mount({
            setup: () => () => [
                h(Upload, {
                    fileList: files.value,
                    'onUpdate:fileList': (value: UploadFile[]) => { files.value = value },
                    httpRequest,
                }),
                showObserver.value ? h(Upload, { fileList: files.value, autoUpload: false }) : null,
            ],
        })

        try {
            const owner = wrapper.getComponent(Upload)
            const selection = getExposed(owner).handleFileSelect([createFile('shared.txt', 'text/plain')])
            await flushPromises()
            expect(wrapper.findAllComponents(Upload)).toHaveLength(2)
            expect(httpRequest).toHaveBeenCalledTimes(1)
            const [options] = httpRequest.mock.calls[0]

            showObserver.value = false
            await flushPromises()

            expect(wrapper.findAllComponents(Upload)).toHaveLength(1)
            expect(options.signal.aborted).toBe(false)
            expect(files.value[0].status).toBe('uploading')
            options.onSuccess({ ok: true })
            options.onSuccess({ ok: true })
            resolveRequest()
            await selection

            expect(files.value[0].status).toBe('success')
            expect(owner.emitted('file-success')).toEqual([[files.value[0]]])
        } finally {
            resolveRequest()
            wrapper.unmount()
        }
    })

    it.each([true, false])('uses the same upload decision when another view requests removal (%s)', async (acceptRemoval) => {
        const files = ref<UploadFile[]>([])
        let finishRequest!: () => void
        const httpRequest = vi.fn((_options: UploadRequestOptions) => new Promise<void>(resolve => { finishRequest = resolve }))
        const wrapper = mount({
            setup: () => () => [
                h(Upload, {
                    fileList: files.value,
                    'onUpdate:fileList': (value: UploadFile[]) => { files.value = value },
                    httpRequest,
                }),
                h(Upload, {
                    fileList: files.value,
                    'onUpdate:fileList': (value: UploadFile[]) => {
                        if (acceptRemoval) files.value = value
                    },
                }),
            ],
        })
        const [owner, observer] = wrapper.findAllComponents(Upload)
        const selection = getExposed(owner).handleFileSelect([createFile('shared.txt', 'text/plain')])
        await flushPromises()
        const [file] = files.value
        const [[options]] = httpRequest.mock.calls

        const report = Promise.resolve().then(() => options.onSuccess({}))
        await Promise.all([getExposed(observer).handleFileRemove(file), report])
        finishRequest()
        await selection

        expect(options.signal.aborted).toBe(acceptRemoval)
        expect(owner.emitted('file-success')).toEqual(acceptRemoval ? undefined : [[file]])
        expect(observer.emitted('file-remove')).toEqual(acceptRemoval ? [[file]] : undefined)
        wrapper.unmount()
    })

    it('cancels a selected file when its owner unmounts before the request starts', async () => {
        const showUpload = ref(true)
        const files = ref<UploadFile[]>([])
        const httpRequest = vi.fn<(options: UploadRequestOptions) => Promise<void>>()
        const wrapper = mount({
            setup: () => () => showUpload.value ? h(Upload, {
                fileList: files.value,
                'onUpdate:fileList': (value: UploadFile[]) => {
                    files.value = value
                    showUpload.value = false
                },
                httpRequest,
            }) : null,
        })

        await getExposed(wrapper.getComponent(Upload)).handleFileSelect([createFile('admitted.txt', 'text/plain')])

        expect(wrapper.findComponent(Upload).exists()).toBe(false)
        expect(files.value[0].status).toBe('canceled')
        expect(httpRequest).not.toHaveBeenCalled()
        wrapper.unmount()
    })

    it('does not remove a file when beforeRemove resolves after unmount', async () => {
        let resolveBeforeRemove!: (allowed: boolean) => void
        const beforeRemove = vi.fn((_file: UploadFile): Promise<boolean> => new Promise<boolean>((resolve) => {
            resolveBeforeRemove = resolve
        }))
        const controller = new AbortController()
        const file: UploadFile = {
            id: 'pending-remove',
            name: 'pending-remove.txt',
            size: 100,
            type: 'text/plain',
            status: 'uploading',
            progress: 0,
            abortController: controller,
        }
        const wrapper = mount(Upload, {
            props: { beforeRemove, fileList: [file], autoUpload: false },
        })

        const removePromise = getExposed(wrapper).handleFileRemove(file)
        await flushPromises()
        expect(beforeRemove).toHaveBeenCalledTimes(1)

        wrapper.unmount()
        resolveBeforeRemove(true)
        await removePromise

        expect(wrapper.emitted('update:fileList')).toBeUndefined()
        expect(wrapper.emitted('file-remove')).toBeUndefined()
        expect(controller.signal.aborted).toBe(false)
        expect(file.status).toBe('uploading')
        expect(file.abortController).toBe(controller)
    })

    it('does not retry a file after unmount', async () => {
        const httpRequest = vi.fn(async (_options: UploadRequestOptions): Promise<void> => {})
        const onError = vi.fn<(error: UploadError, file: UploadFile) => void>()
        const wrapper = mount(Upload, {
            props: { autoUpload: false, httpRequest, maxRetries: 0, onError },
        })
        const file: UploadFile = {
            id: 'retry-after-unmount',
            name: 'retry.txt',
            size: 100,
            type: 'text/plain',
            status: 'error',
            progress: 0,
        }

        wrapper.unmount()
        await getExposed(wrapper).retryUpload(file)

        expect(file.retryCount).toBeUndefined()
        expect(onError).not.toHaveBeenCalled()
        expect(wrapper.emitted('file-error')).toBeUndefined()
        expect(httpRequest).not.toHaveBeenCalled()
    })
})
