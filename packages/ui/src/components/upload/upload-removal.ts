import type { UploadFile } from './upload-types'

export interface PendingRemoval {
    file: UploadFile
    settled: Promise<void>
    reports: Array<() => void>
}

// 共享同一文件对象的 Upload 实例共同等待该文件的移除确认。
export const removalsByFile = new WeakMap<UploadFile, Set<PendingRemoval>>()
