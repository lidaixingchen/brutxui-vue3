<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, ref, toRaw, useModel, watch } from 'vue'
import { cn } from '@/lib/utils'
import { useUpload } from '@/composables/useUpload'
import { removalsByFile, type PendingRemoval } from './upload-removal'
import type { UploadFile, UploadError, UploadRequestOptions } from './upload-types'

interface UploadProps {
    /** 文件列表 v-model */
    fileList?: UploadFile[]
    /** 最大文件数量 */
    limit?: number
    /** 是否支持多选 */
    multiple?: boolean
    /** 接受的文件类型 */
    accept?: string
    /** 最大文件大小（字节） */
    maxSize?: number
    /** 最大重试次数 */
    maxRetries?: number
    /** 上传前钩子 */
    beforeUpload?: (file: File) => boolean | Promise<boolean>
    /** 删除前钩子 */
    beforeRemove?: (file: UploadFile) => boolean | Promise<boolean>
    /** 自定义上传实现 */
    httpRequest?: (options: UploadRequestOptions) => Promise<void>
    /** 列表类型 */
    listType?: 'text' | 'picture' | 'picture-card'
    /** 选择后自动上传 */
    autoUpload?: boolean
    /** 是否支持拖拽 */
    drag?: boolean
    /** 错误回调 */
    onError?: (error: UploadError, file: UploadFile) => void
    class?: string
}

const props = withDefaults(defineProps<UploadProps>(), {
    fileList: () => [],
    limit: undefined,
    multiple: true,
    accept: undefined,
    maxSize: undefined,
    maxRetries: 3,
    beforeUpload: undefined,
    beforeRemove: undefined,
    httpRequest: undefined,
    listType: 'text',
    autoUpload: true,
    drag: true,
    onError: undefined,
    class: undefined,
})

const emit = defineEmits<{
    'update:fileList': [files: UploadFile[]]
    'file-change': [file: UploadFile]
    'file-remove': [file: UploadFile]
    'file-success': [file: UploadFile]
    'file-error': [file: UploadFile, error: UploadError]
}>()

let isUnmounted: boolean = false

const fileListModel = useModel(props, 'fileList')

// 内部文件列表
const internalFileList = ref<UploadFile[]>([...props.fileList])

interface UploadAttempt {
    readonly file: UploadFile
    retryRequested?: boolean
    request?: {
        readonly controller: AbortController
        readonly onAbort: () => void
    }
}

type UploadAdmission = Promise<UploadAttempt | undefined>

type UploadOutcome =
    | { status: 'success' }
    | { status: 'error', error: UploadError }

type UploadReport = UploadOutcome | { progress: number }

const uploadAttempts = new Map<UploadFile, UploadAttempt>()
const removalConfirmations = new Map<UploadFile, Promise<void>>()
let admissionQueue = Promise.resolve()
let activeAdmission: { attempt: UploadAttempt, result: UploadAdmission } | undefined
let pendingRemoval: PendingRemoval | undefined

function isCurrentAttempt(attempt: UploadAttempt): boolean {
    return uploadAttempts.get(attempt.file) === attempt
}

function releaseUpload(attempt: UploadAttempt): boolean {
    const { file, request } = attempt
    if (!isCurrentAttempt(attempt)) return false

    uploadAttempts.delete(file)
    if (request) {
        request.controller.signal.removeEventListener('abort', request.onAbort)
        file.abortController = undefined
    }
    return true
}

function reportUploadError(file: UploadFile, error: UploadError): void {
    file.status = 'error'
    file.error = error
    if (internalFileList.value.includes(file)) {
        emit('file-error', file, error)
        props.onError?.(error, file)
    }
}

function finishUpload(attempt: UploadAttempt, result: UploadOutcome | { status: 'canceled' }): boolean {
    if (!releaseUpload(attempt)) return false

    const { file } = attempt
    if (result.status === 'error') {
        reportUploadError(file, result.error)
    } else {
        file.status = result.status
        if (result.status === 'success') {
            file.progress = 100
            if (internalFileList.value.includes(file)) emit('file-success', file)
        }
    }
    return true
}

function receiveUploadReport(attempt: UploadAttempt, report: UploadReport): void {
    if (isUnmounted || !isCurrentAttempt(attempt)) return

    const removal = removalsByFile.get(toRaw(attempt.file))?.values().next().value
    // 同一文件的请求回报等列表确认后交付，期间保留取消请求的所有权。
    if (removal) {
        removal.reports.push(() => receiveUploadReport(attempt, report))
    } else if ('progress' in report) {
        attempt.file.progress = report.progress
    } else {
        finishUpload(attempt, report)
    }
}

function cancelUpload(file: UploadFile): void {
    const attempt = uploadAttempts.get(file)
    if (attempt) {
        if (finishUpload(attempt, { status: 'canceled' })) {
            attempt.request?.controller.abort()
        }
    } else if (file.status === 'uploading') {
        const controller = file.abortController
        file.abortController = undefined
        file.status = 'canceled'
        controller?.abort()
    }
}

// 生成唯一 ID
let fileIdCounter = 0
function generateId(): string {
    return `file-${Date.now()}-${++fileIdCounter}-${Math.random().toString(36).slice(2, 9)}`
}

function findListedFile(file: UploadFile): UploadFile | undefined {
    return internalFileList.value.find((item) => {
        if (item.id !== file.id) return false
        return file.raw ? toRaw(file.raw) === toRaw(item.raw) : file.name === item.name
    })
}

// 同一条目的快照共享上传状态，替换的载荷则拥有独立的状态和请求。
watch(() => props.fileList?.slice() ?? [], (newList): void => {
    const previousList = internalFileList.value
    const nextFileIds = new Set(newList.map(file => file.id))
    const currentMap = new Map(previousList.map(file => [file.id, file]))
    internalFileList.value = newList.map((newFile) => {
        const existing = currentMap.get(newFile.id)
        if (!existing) return newFile

        const replacesRaw = Object.hasOwn(newFile, 'raw') && toRaw(newFile.raw) !== toRaw(existing.raw)
        const changesNameWithoutRaw = !newFile.raw && !existing.raw && newFile.name !== existing.name
        if (replacesRaw || changesNameWithoutRaw) {
            if (newFile.abortController && toRaw(newFile.abortController) === toRaw(existing.abortController)) {
                newFile.abortController = undefined
            }
            return newFile
        }

        return Object.assign(existing, {
            ...newFile,
            status: existing.status === 'uploading' ? existing.status : newFile.status,
            progress: existing.status === 'uploading' ? existing.progress : (newFile.progress ?? existing.progress),
            abortController: existing.abortController,
            raw: existing.raw,
        })
    })
    const nextFiles = new Set(internalFileList.value)
    for (const file of previousList) {
        if (nextFiles.has(file)) continue
        removalConfirmations.delete(file)
        const attempt = uploadAttempts.get(file)
        if (!nextFileIds.has(file.id) || (attempt && !attempt.request)) cancelUpload(file)
    }
})

const { validateFileSize, matchesAccept } = useUpload({
    maxSize: () => props.maxSize,
    accept: () => props.accept,
})


// 创建 UploadFile 对象
function createUploadFile(file: File): UploadFile {
    return {
        id: generateId(),
        name: file.name,
        size: file.size,
        type: file.type,
        status: 'ready',
        progress: 0,
        raw: file,
    }
}

// 上传文件
async function startUpload(attempt: UploadAttempt): Promise<void> {
    const { file } = attempt
    const httpRequest = props.httpRequest
    const raw = toRaw(file.raw)
    if (!isCurrentAttempt(attempt)) return
    if (!httpRequest || !raw) {
        releaseUpload(attempt)
        return
    }

    const controller = new AbortController()
    const onAbort = (): void => {
        finishUpload(attempt, { status: 'canceled' })
    }
    attempt.request = { controller, onAbort }
    controller.signal.addEventListener('abort', onAbort)

    // 同步监听器可能在文件字段变更时移除文件或启动新的上传。
    file.progress = 0
    if (!isCurrentAttempt(attempt)) return
    file.abortController = controller
    if (!isCurrentAttempt(attempt)) return
    file.status = 'uploading'
    if (!isCurrentAttempt(attempt)) return

    try {
        await httpRequest({
            file: raw,
            signal: controller.signal,
            onProgress: (progress) => receiveUploadReport(attempt, { progress }),
            onSuccess: () => receiveUploadReport(attempt, { status: 'success' }),
            onError: (error) => receiveUploadReport(attempt, { status: 'error', error }),
        })
    } catch (error) {
        receiveUploadReport(attempt, {
            status: 'error',
            error: { message: error instanceof Error ? error.message : 'Upload failed' },
        })
    }
}

// 重试上传
async function retryUpload(uploadFile: UploadFile): Promise<void> {
    if (isUnmounted) return
    const file = findListedFile(uploadFile)
    if (!file) return

    const admission = activeAdmission
    if (admission?.attempt.file === file) {
        const { attempt } = admission
        attempt.retryRequested = true
        if (await admission.result !== attempt || !isCurrentAttempt(attempt)) return
    }

    if (isUnmounted || file.status === 'success' || !internalFileList.value.includes(file)) return

    const previousAttempt = uploadAttempts.get(file)
    if (previousAttempt && !previousAttempt.request) {
        releaseUpload(previousAttempt)
    } else {
        cancelUpload(file)
    }
    if (isUnmounted || uploadAttempts.has(file) || !internalFileList.value.includes(file)) return

    if (props.maxRetries !== undefined && (file.retryCount ?? 0) >= props.maxRetries) {
        reportUploadError(file, {
            message: `已达到最大重试次数 (${props.maxRetries})`,
        })
        return
    }
    const attempt = { file }
    uploadAttempts.set(file, attempt)
    file.retryCount = (file.retryCount ?? 0) + 1
    if (!isCurrentAttempt(attempt)) return
    file.error = undefined
    await startUpload(attempt)
}

function reportSelectionError(file: File, message: string): void {
    const error: UploadError = { message }
    props.onError?.(error, {
        id: '',
        name: file.name,
        size: file.size,
        type: file.type,
        status: 'error',
        progress: 0,
        error,
    })
}

function hasReachedFileLimit(): boolean {
    return props.limit !== undefined && internalFileList.value.length >= props.limit
}

function reportFileLimitError(file: File): void {
    reportSelectionError(file, `最多只能上传 ${props.limit} 个文件`)
}

async function admitFile(file: File, result: UploadAdmission): UploadAdmission {
    while (pendingRemoval) await pendingRemoval.settled
    if (isUnmounted) return
    if (hasReachedFileLimit()) {
        reportFileLimitError(file)
        return
    }

    const uploadFile = reactive(createUploadFile(file))
    const attempt: UploadAttempt = { file: uploadFile }
    activeAdmission = { attempt, result }
    uploadAttempts.set(uploadFile, attempt)
    let admitted = false
    try {
        internalFileList.value.push(uploadFile)
        fileListModel.value = [...internalFileList.value]
        if (isUnmounted) return
        if (uploadFile.status === 'ready' && internalFileList.value.includes(uploadFile)) {
            emit('file-change', uploadFile)
        }
        if (isUnmounted) return

        // 等待父组件确认本次提交的列表，下一次准入以确认后的列表为准。
        await nextTick()
        if (isUnmounted || !isCurrentAttempt(attempt)) return
        const index = internalFileList.value.indexOf(uploadFile)
        if (index === -1) return
        if (!fileListModel.value.some(file => file.id === uploadFile.id)) {
            internalFileList.value.splice(index, 1)
            cancelUpload(uploadFile)
            return
        }
        admitted = true
        return attempt
    } finally {
        if (!admitted) releaseUpload(attempt)
        activeAdmission = undefined
    }
}

function queueAdmission(file: File): UploadAdmission {
    const result: UploadAdmission = admissionQueue.then(() => admitFile(file, result))
    admissionQueue = result.then(() => {}, () => {})
    return result
}

async function handleFileSelect(files: FileList | File[]): Promise<void> {
    const requests: Promise<unknown>[] = []

    for (const file of Array.from(files)) {
        if (isUnmounted) return

        if (!validateFileSize(file)) {
            reportSelectionError(file, `文件 ${file.name} 大小超过限制`)
            continue
        }

        if (!matchesAccept(file)) {
            reportSelectionError(file, `文件 ${file.name} 类型不符合要求`)
            continue
        }

        if (hasReachedFileLimit()) {
            await admissionQueue
            while (pendingRemoval) await pendingRemoval.settled
            if (isUnmounted) return
            if (hasReachedFileLimit()) {
                reportFileLimitError(file)
                continue
            }
        }

        if (props.beforeUpload) {
            try {
                const allowed = await props.beforeUpload(file)
                if (isUnmounted) return
                if (allowed === false) continue
            } catch (reason) {
                if (isUnmounted) return
                const message = reason instanceof Error ? reason.message : reason
                reportSelectionError(file, typeof message === 'string' && message ? message : `文件 ${file.name} 未通过上传前校验`)
                continue
            }
        }

        const attempt = await queueAdmission(file)
        if (!attempt || attempt.retryRequested) continue
        if (props.autoUpload) {
            requests.push(Promise.allSettled([startUpload(attempt)]))
        } else {
            releaseUpload(attempt)
        }
    }

    await Promise.all(requests)
}

async function handleFileRemove(file: UploadFile): Promise<void> {
    if (isUnmounted) return
    const listedFile = findListedFile(file)
    if (!listedFile) return
    const pendingConfirmation = removalConfirmations.get(listedFile)
    if (pendingConfirmation) return pendingConfirmation

    let resolveConfirmation!: () => void
    let rejectConfirmation!: (reason: unknown) => void
    const confirmation = new Promise<void>((resolve, reject) => {
        resolveConfirmation = resolve
        rejectConfirmation = reject
    })
    removalConfirmations.set(listedFile, confirmation)

    const confirmRemoval = async (): Promise<void> => {
        try {
            if (props.beforeRemove && await props.beforeRemove(file) === false) return
            while (pendingRemoval) await pendingRemoval.settled
            if (isUnmounted || removalConfirmations.get(listedFile) !== confirmation) return
            await commitRemoval(listedFile)
        } finally {
            if (removalConfirmations.get(listedFile) === confirmation) removalConfirmations.delete(listedFile)
        }
    }

    void confirmRemoval().then(resolveConfirmation, rejectConfirmation)
    return confirmation
}

async function commitRemoval(listedFile: UploadFile): Promise<void> {
    let settleRemoval!: () => void
    const settled = new Promise<void>(resolve => { settleRemoval = resolve })
    const removal: PendingRemoval = { settled, reports: [] }
    pendingRemoval = removal
    const rawFile = toRaw(listedFile)
    const relatedRemovals = removalsByFile.get(rawFile) ?? new Set<PendingRemoval>()
    relatedRemovals.add(removal)
    removalsByFile.set(rawFile, relatedRemovals)
    try {
        const proposedList = internalFileList.value.filter(item => item !== listedFile)
        fileListModel.value = proposedList

        // 本地模型会立即保存提议，受控模型在父组件更新后提供确认结果。
        if (fileListModel.value !== proposedList) await nextTick()
        if (isUnmounted || fileListModel.value.some(item => item.id === listedFile.id)) return

        const index = internalFileList.value.indexOf(listedFile)
        if (index !== -1) {
            internalFileList.value.splice(index, 1)
            cancelUpload(listedFile)
        }
        if (!isUnmounted) emit('file-remove', listedFile)
    } finally {
        pendingRemoval = undefined
        relatedRemovals.delete(removal)
        settleRemoval()
        for (const deliver of removal.reports) deliver()
    }
}

// 卸载时取消本实例的上传任务。
onBeforeUnmount(() => {
    isUnmounted = true
    removalConfirmations.clear()
    for (const { file } of uploadAttempts.values()) {
        cancelUpload(file)
    }
})

const containerClasses = computed(() => cn('w-full', props.class))

// 暴露方法
defineExpose({
    handleFileSelect,
    handleFileRemove,
    retryUpload,
})
</script>

<template>
    <div :class="containerClasses">
        <!-- 触发区域插槽 -->
        <slot
            name="trigger"
            :select-files="handleFileSelect"
            :limit="limit"
            :multiple="multiple"
            :accept="accept"
            :drag="drag"
        />

        <!-- 文件列表插槽 -->
        <slot
            name="file-list"
            :files="internalFileList"
            :list-type="listType"
            :remove="handleFileRemove"
            :retry="retryUpload"
        />

        <!-- 默认插槽 -->
        <slot />
    </div>
</template>
