<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, provide, reactive, ref, toRaw, useModel, useSlots, watch } from 'vue'
import { useLocale } from '@/composables/useLocale'
import { cn } from '@/lib/utils'
import { getComputedStyle } from '@/lib/env'
import { useUpload } from '@/composables/useUpload'
import { removalsByFile, type PendingRemoval } from './upload-removal'
import { uploadTriggerFocusKey } from './upload-focus'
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

const { t } = useLocale()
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

interface UploadEntry {
    readonly file: UploadFile
    readonly id: string
    readonly raw: File | undefined
    readonly name: string
    confirmation?: Promise<void>
}

interface UploadAttempt {
    readonly entry: UploadEntry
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

const uploadAttempts = new Map<UploadEntry, UploadAttempt>()
const entriesByFile = new WeakMap<UploadFile, UploadEntry>()
let admissionQueue = Promise.resolve()
let activeAdmission: { attempt: UploadAttempt, result: UploadAdmission } | undefined
let pendingRemoval: PendingRemoval | undefined

function isCurrentAttempt(attempt: UploadAttempt): boolean {
    return uploadAttempts.get(attempt.entry) === attempt
}

function releaseUpload(attempt: UploadAttempt): boolean {
    const { entry, request } = attempt
    if (!isCurrentAttempt(attempt)) return false

    uploadAttempts.delete(entry)
    if (request) {
        request.controller.signal.removeEventListener('abort', request.onAbort)
        if (toRaw(entry.file.abortController) === request.controller) entry.file.abortController = undefined
    }
    return true
}

function reportUploadError(entry: UploadEntry, reason: UploadError): void {
    const { file } = entry
    file.status = 'error'
    if (!ownsFile(entry)) return
    const error = reason.message.trim()
        ? reason
        : { ...reason, message: t('upload.requestError', { name: file.name }) }
    file.error = error
    if (isListedEntry(entry)) {
        emit('file-error', file, error)
        props.onError?.(error, file)
    }
}

function finishUpload(attempt: UploadAttempt, result: UploadOutcome | { status: 'canceled' }): boolean {
    if (!releaseUpload(attempt)) return false

    const { entry } = attempt
    const { file } = entry
    if (!ownsFile(entry)) return true
    if (result.status === 'error') {
        reportUploadError(entry, result.error)
    } else {
        file.status = result.status
        if (result.status === 'success' && ownsFile(entry)) {
            file.progress = 100
            if (isListedEntry(entry)) emit('file-success', file)
        }
    }
    return true
}

function receiveUploadReport(attempt: UploadAttempt, report: UploadReport): void {
    if (isUnmounted || !isCurrentAttempt(attempt)) return

    const { entry } = attempt
    const relatedRemovals = removalsByFile.get(toRaw(entry.file))
    // 同一载荷的请求回报等待列表确认。
    if (relatedRemovals) {
        for (const removal of relatedRemovals) {
            if (removal.raw !== entry.raw) continue
            removal.reports.push(() => receiveUploadReport(attempt, report))
            return
        }
    }
    if ('progress' in report) {
        if (ownsFile(entry)) entry.file.progress = report.progress
    } else {
        finishUpload(attempt, report)
    }
}

function cancelUpload(entry: UploadEntry): void {
    const { file } = entry
    const attempt = uploadAttempts.get(entry)
    if (attempt) {
        if (finishUpload(attempt, { status: 'canceled' })) {
            attempt.request?.controller.abort()
        }
    } else if (ownsFile(entry) && file.status === 'uploading') {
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

function matchesEntry(entry: UploadEntry, file: UploadFile, preserveOmittedRaw = false): boolean {
    if (file.id !== entry.id) return false
    const raw = preserveOmittedRaw && !Object.hasOwn(file, 'raw') ? entry.raw : toRaw(file.raw)
    if (raw !== entry.raw) return false
    return entry.raw !== undefined || file.name === entry.name
}

function registerEntry(file: UploadFile): UploadEntry {
    const entry = { file, id: file.id, raw: toRaw(file.raw), name: file.name }
    entriesByFile.set(toRaw(file), entry)
    return entry
}

function ownsFile(entry: UploadEntry): boolean {
    return entriesByFile.get(toRaw(entry.file)) === entry && matchesEntry(entry, entry.file)
}

function currentEntry(file: UploadFile): UploadEntry {
    const entry = entriesByFile.get(toRaw(file))
    if (entry && ownsFile(entry)) return entry

    const previousController = entry && uploadAttempts.get(entry)?.request?.controller
    const current = registerEntry(file)
    if (previousController && toRaw(file.abortController) === previousController) file.abortController = undefined
    return current
}

function isListedEntry(entry: UploadEntry): boolean {
    return ownsFile(entry) && internalFileList.value.includes(entry.file)
}

function findListedEntry(file: UploadFile): UploadEntry | undefined {
    const known = entriesByFile.get(toRaw(file))
    if (known && isListedEntry(known) && matchesEntry(known, file, true)) return known
    const listed = internalFileList.value.find(item => toRaw(item) === toRaw(file)
        || (!known && file.raw && item.id === file.id && toRaw(item.raw) === toRaw(file.raw)))
    return listed && currentEntry(listed)
}

for (const file of internalFileList.value) registerEntry(file)

// 只跟踪文件身份，列表快照与上传进度的变化各自同步。
watch(() => props.fileList.map(file => ({
    file,
    raw: file.raw,
    name: file.raw ? undefined : file.name,
})), (newList): void => {
    const previousEntries = new Map(internalFileList.value.map(file => [file.id, currentEntry(file)]))
    const nextEntries = newList.map(({ file: newFile }) => {
        const existing = previousEntries.get(newFile.id)
        if (!existing) return registerEntry(reactive(newFile))
        if (!matchesEntry(existing, newFile, true)) {
            if (newFile.abortController && toRaw(newFile.abortController) === toRaw(existing.file.abortController)) {
                newFile.abortController = undefined
            }
            return registerEntry(reactive(newFile))
        }

        const { file } = existing
        entriesByFile.set(toRaw(newFile), existing)
        Object.assign(file, {
            ...newFile,
            status: file.status === 'uploading' ? file.status : newFile.status,
            progress: file.status === 'uploading' ? file.progress : (newFile.progress ?? file.progress),
            abortController: file.abortController,
            raw: existing.raw,
        })
        return existing
    })
    internalFileList.value = nextEntries.map(entry => entry.file)
    const retained = new Set(nextEntries)
    const nextFileIds = new Set(nextEntries.map(entry => entry.id))
    for (const entry of previousEntries.values()) {
        if (retained.has(entry)) continue
        const attempt = uploadAttempts.get(entry)
        if (!nextFileIds.has(entry.id) || (attempt && !attempt.request)) cancelUpload(entry)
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

function canStartRequest(attempt: UploadAttempt): boolean {
    if (!isCurrentAttempt(attempt)) return false
    if (ownsFile(attempt.entry)) return true
    releaseUpload(attempt)
    return false
}

// 上传文件
async function startUpload(attempt: UploadAttempt): Promise<void> {
    const { entry } = attempt
    const { file, raw } = entry
    const httpRequest = props.httpRequest
    if (!isCurrentAttempt(attempt)) return
    if (!httpRequest || !raw || !isListedEntry(entry)) {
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
    if (!canStartRequest(attempt)) return
    file.abortController = controller
    if (!canStartRequest(attempt)) return
    file.status = 'uploading'
    if (!canStartRequest(attempt)) return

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
            error: { message: error instanceof Error ? error.message : '' },
        })
    }
}

// 重试上传
async function retryUpload(uploadFile: UploadFile): Promise<void> {
    if (isUnmounted) return
    const entry = findListedEntry(uploadFile)
    if (!entry) return
    const { file } = entry

    const admission = activeAdmission
    if (admission?.attempt.entry === entry) {
        const { attempt } = admission
        attempt.retryRequested = true
        if (await admission.result !== attempt || !isCurrentAttempt(attempt)) return
    }

    if (isUnmounted || file.status === 'success' || !isListedEntry(entry)) return

    const previousAttempt = uploadAttempts.get(entry)
    if (previousAttempt && !previousAttempt.request) {
        releaseUpload(previousAttempt)
    } else {
        cancelUpload(entry)
    }
    if (isUnmounted || uploadAttempts.has(entry) || !isListedEntry(entry)) return

    if (props.maxRetries !== undefined && (file.retryCount ?? 0) >= props.maxRetries) {
        reportUploadError(entry, {
            message: t('upload.retryLimitError', { limit: props.maxRetries }),
        })
        return
    }
    const attempt = { entry }
    uploadAttempts.set(entry, attempt)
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
    reportSelectionError(file, t('upload.limitError', { limit: props.limit! }))
}

async function admitFile(file: File, result: UploadAdmission): UploadAdmission {
    while (pendingRemoval) await pendingRemoval.settled
    if (isUnmounted) return
    if (hasReachedFileLimit()) {
        reportFileLimitError(file)
        return
    }

    const uploadFile = reactive(createUploadFile(file))
    const entry = registerEntry(uploadFile)
    const attempt: UploadAttempt = { entry }
    activeAdmission = { attempt, result }
    uploadAttempts.set(entry, attempt)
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
        if (isUnmounted || !isCurrentAttempt(attempt) || !isListedEntry(entry)) return
        const index = internalFileList.value.indexOf(uploadFile)
        if (index === -1) return
        if (!fileListModel.value.some(file => matchesEntry(entry, file, true))) {
            internalFileList.value.splice(index, 1)
            cancelUpload(entry)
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
            reportSelectionError(file, t('upload.maxSizeError', { name: file.name }))
            continue
        }

        if (!matchesAccept(file)) {
            reportSelectionError(file, t('upload.typeError', { name: file.name }))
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
                reportSelectionError(file, typeof message === 'string' && message.trim() ? message : t('upload.validationError', { name: file.name }))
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
    const entry = findListedEntry(file)
    if (!entry) return
    if (entry.confirmation) return entry.confirmation

    let resolveConfirmation!: () => void
    let rejectConfirmation!: (reason: unknown) => void
    const confirmation = new Promise<void>((resolve, reject) => {
        resolveConfirmation = resolve
        rejectConfirmation = reject
    })
    entry.confirmation = confirmation

    const confirmRemoval = async (): Promise<void> => {
        try {
            if (props.beforeRemove && await props.beforeRemove(file) === false) return
            while (pendingRemoval) await pendingRemoval.settled
            if (isUnmounted || !isListedEntry(entry)) return
            await commitRemoval(entry)
        } finally {
            entry.confirmation = undefined
        }
    }

    void confirmRemoval().then(resolveConfirmation, rejectConfirmation)
    return confirmation
}

async function commitRemoval(entry: UploadEntry): Promise<void> {
    const { file: listedFile } = entry
    const snapshot = { ...listedFile }
    let settleRemoval!: () => void
    const settled = new Promise<void>(resolve => { settleRemoval = resolve })
    const removal: PendingRemoval = { raw: entry.raw, settled, reports: [] }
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
        if (isUnmounted || fileListModel.value.some(item => matchesEntry(entry, item, true))) return

        if (isListedEntry(entry)) internalFileList.value.splice(internalFileList.value.indexOf(listedFile), 1)
        cancelUpload(entry)
        if (!isUnmounted) emit('file-remove', ownsFile(entry) ? listedFile : snapshot)
    } finally {
        pendingRemoval = undefined
        relatedRemovals.delete(removal)
        if (relatedRemovals.size === 0) removalsByFile.delete(rawFile)
        settleRemoval()
        for (const deliver of removal.reports) deliver()
    }
}

// 卸载时取消本实例的上传任务。
onBeforeUnmount(() => {
    isUnmounted = true
    for (const entry of uploadAttempts.keys()) {
        cancelUpload(entry)
    }
})

const containerClasses = computed(() => cn('w-full min-w-0', props.class))
const slots = useSlots()
const containerRef = ref<HTMLDivElement | null>(null)
const triggerControlSelector = 'button, input[type="file"], [role="button"], [tabindex]'
let clickedTrigger: Element | undefined
let selectedTrigger: HTMLElement | undefined

function recordTriggerClick(event: MouseEvent) {
    const target = event.target
    if (target instanceof Element) clickedTrigger = target.closest(triggerControlSelector) ?? undefined
    queueMicrotask(() => { clickedTrigger = undefined })
}

function isTriggerControl(element: Element | undefined | null): element is HTMLElement {
    return element instanceof HTMLElement
        && element.closest('[data-brutx-upload]') === containerRef.value
        && element.tabIndex >= 0
        && !element.matches(':disabled')
        && !element.closest('[aria-disabled="true"], [inert], [hidden]')
        && element.getClientRects().length > 0
        && getComputedStyle(element)?.visibility === 'visible'
}

function selectFromTrigger(files: FileList | File[]) {
    const candidate = clickedTrigger ?? containerRef.value?.ownerDocument.activeElement
    if (files.length > 0 && isTriggerControl(candidate)) selectedTrigger = candidate
    return handleFileSelect(files)
}

provide(uploadTriggerFocusKey, () => {
    const host = containerRef.value
    if (!host) return
    const designated = Array.from(host.querySelectorAll('[data-upload-trigger]'))
    const target = (isTriggerControl(selectedTrigger) ? selectedTrigger : undefined)
        ?? designated.find(isTriggerControl)
        ?? (slots.trigger && !designated.length
            ? Array.from(host.querySelectorAll(triggerControlSelector)).find(isTriggerControl)
            : undefined)
    target?.focus()
})

// 暴露方法
defineExpose({
    handleFileSelect,
    handleFileRemove,
    retryUpload,
})
</script>

<template>
    <div ref="containerRef" v-bind="{ 'data-brutx-upload': '' }" :class="containerClasses" @click.capture="recordTriggerClick">
        <slot
            name="trigger"
            :select-files="selectFromTrigger"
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
