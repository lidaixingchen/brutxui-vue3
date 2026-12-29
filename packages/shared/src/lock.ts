import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import type { FileSystemAdapter } from './fs/types.js'

export const GENERATE_LOCK_DEFAULT_WAIT_TIMEOUT_MS = 30_000
export const GENERATE_LOCK_DEFAULT_POLL_INTERVAL_MS = 100
export const GENERATE_LOCK_DEFAULT_STALE_AGE_MS = 5_000
const PROCESS_PROBE_SIGNAL = 0
const MIN_WAIT_INTERVAL_MS = 1
const CLAIM_DIRECTORY = '.brutx-lock-claims'
const PREPARATION_PREFIX = 'prepare-'
const CLAIM_OWNER_PATTERN = /^([1-9][0-9]*)-[0-9a-f-]+$/u
const ADAPTER_RELEASE_RETRIES = 2
const NATIVE_CLAIM_RELEASE_RETRIES = 2
const pendingNativeClaimReleases = new Map<string, () => void>()

export interface GenerateLockOptions {
    packageName: string
    cacheDir?: string
    lockFileName?: string
    waitTimeoutMs?: number
    pollIntervalMs?: number
    staleLockAgeMs?: number
}

export interface FileLockResult {
    lockPath: string
    token: string
    release: (options?: { reportFailure?: boolean }) => void
}

interface LockObservation {
    raw: string
    pid: number | null
    modifiedAtMs: number
}

interface NormalizedLockOptions extends Required<Pick<GenerateLockOptions, 'packageName' | 'cacheDir' | 'lockFileName'>> {
    waitTimeoutMs: number
    pollIntervalMs: number
    staleLockAgeMs: number
}

function normalizeDuration(value: number | undefined, fallback: number, label: string): number {
    const duration = value ?? fallback
    if (!Number.isFinite(duration) || duration < 0) {
        throw new RangeError(`${label} must be a finite non-negative number`)
    }
    return Math.floor(duration)
}

function normalizeOptions(options: GenerateLockOptions): NormalizedLockOptions {
    const packageName = options.packageName
    const cacheDir = path.resolve(
        options.cacheDir ?? path.resolve(process.cwd(), 'node_modules/.cache'),
    )
    const lockFileName = options.lockFileName ?? `brutx-${packageName.replace(/[^a-zA-Z0-9_-]/g, '_')}-generate.lock`

    return {
        packageName,
        cacheDir,
        lockFileName,
        waitTimeoutMs: normalizeDuration(
            options.waitTimeoutMs,
            GENERATE_LOCK_DEFAULT_WAIT_TIMEOUT_MS,
            'waitTimeoutMs',
        ),
        pollIntervalMs: Math.max(
            MIN_WAIT_INTERVAL_MS,
            normalizeDuration(
                options.pollIntervalMs,
                GENERATE_LOCK_DEFAULT_POLL_INTERVAL_MS,
                'pollIntervalMs',
            ),
        ),
        staleLockAgeMs: normalizeDuration(
            options.staleLockAgeMs,
            GENERATE_LOCK_DEFAULT_STALE_AGE_MS,
            'staleLockAgeMs',
        ),
    }
}

function processIsAlive(pid: number | null): boolean {
    if (pid === null) return false
    try {
        process.kill(pid, PROCESS_PROBE_SIGNAL)
        return true
    } catch (error: unknown) {
        const code = (error as NodeJS.ErrnoException).code
        if (code === 'EPERM') return true
        if (code === 'ESRCH') return false
        return false
    }
}

function readLockObservation(lockPath: string): LockObservation | null {
    let raw: string
    let modifiedAtMs: number
    try {
        raw = fs.readFileSync(lockPath, 'utf-8')
        modifiedAtMs = fs.statSync(lockPath).mtimeMs
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw error
    }

    return describeLock(raw, modifiedAtMs)
}

function describeLock(raw: string, modifiedAtMs: number): LockObservation {
    let pid: number | null = null
    try {
        const value: unknown = JSON.parse(raw)
        if (
            typeof value === 'object' &&
            value !== null &&
            'pid' in value &&
            typeof value.pid === 'number' &&
            Number.isSafeInteger(value.pid) &&
            value.pid > 0
        ) {
            pid = value.pid
        }
    } catch {
        // An incomplete payload is treated as stale only after its grace period.
    }

    return { raw, pid, modifiedAtMs }
}

function isStaleObservation(observation: LockObservation, staleLockAgeMs: number): boolean {
    if (observation.pid !== null) return !processIsAlive(observation.pid)
    return Date.now() - observation.modifiedAtMs >= staleLockAgeMs
}

function unlinkIfExists(filePath: string): void {
    try {
        fs.unlinkSync(filePath)
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
}

function removeEmptyDirectory(directory: string): void {
    try {
        fs.rmdirSync(directory)
    } catch (error: unknown) {
        const code = (error as NodeJS.ErrnoException).code
        if (code !== 'ENOENT' && code !== 'ENOTEMPTY' && code !== 'EEXIST') throw error
    }
}

function claimOwnerPid(owner: string): number | null {
    const match = CLAIM_OWNER_PATTERN.exec(owner)
    const pid = Number(match?.[1])
    return Number.isSafeInteger(pid) ? pid : null
}

function readClaimOwners(directory: string): string[] | null {
    try {
        return fs.readdirSync(directory)
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
        throw error
    }
}

function removeClaim(directory: string, owner: string): void {
    // 所有权文件名随每次占用变化，延迟清理只能删除旧文件和空目录。
    unlinkIfExists(path.join(directory, owner))
    removeEmptyDirectory(directory)
}

function sweepNativeClaimDirectory(directory: string): void {
    try {
        for (const entry of readClaimOwners(directory) ?? []) {
            if (!entry.startsWith(PREPARATION_PREFIX)) continue
            const owner = entry.slice(PREPARATION_PREFIX.length)
            const pid = claimOwnerPid(owner)
            if (pid === null || processIsAlive(pid)) continue
            try {
                removeClaim(path.join(directory, entry), owner)
            } catch {
                // 后续释放会再次扫描未清理的准备目录。
            }
        }
        removeEmptyDirectory(directory)
    } catch {
        // 共享目录的清理独立于当前占用的释放结果。
    }
}

function prepareClaim(directory: string, preparedPath: string): void {
    while (true) {
        try {
            fs.mkdirSync(directory)
        } catch (error: unknown) {
            if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
        }

        try {
            fs.mkdirSync(preparedPath)
            return
        } catch (error: unknown) {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        }
    }
}

function claimPathFor(lockPath: string): string {
    return path.join(path.dirname(lockPath), CLAIM_DIRECTORY, path.basename(lockPath))
}

function retryNativeClaimCleanup(cleanup: () => void): void {
    for (let retries = NATIVE_CLAIM_RELEASE_RETRIES; ; retries--) {
        try {
            cleanup()
            return
        } catch (error) {
            if (retries === 0 || !fileErrorIs(error, 'EBUSY')) throw error
        }
    }
}

function trackNativeClaimRelease(lockPath: string, directory: string, cleanup: () => void): () => void {
    let released = false
    const release = () => {
        if (released) return
        retryNativeClaimCleanup(cleanup)
        released = true
        pendingNativeClaimReleases.delete(lockPath)
        sweepNativeClaimDirectory(directory)
    }
    pendingNativeClaimReleases.set(lockPath, release)
    return release
}

function releaseClaimAfterFailure(release: () => void, error: unknown): never {
    try {
        release()
    } catch (cleanupError) {
        throw new AggregateError([error, cleanupError], '文件锁获取失败，且无法释放占用。', { cause: cleanupError })
    }
    throw error
}

function tryAcquireClaim(lockPath: string, owner: string): (() => void) | null {
    const claimPath = claimPathFor(lockPath)
    const directory = path.dirname(claimPath)
    const existing = readClaimOwners(claimPath)
    if (existing) {
        for (const entry of existing) {
            const pid = claimOwnerPid(entry)
            if (pid === null || processIsAlive(pid)) return null
            retryNativeClaimCleanup(() => unlinkIfExists(path.join(claimPath, entry)))
        }
        retryNativeClaimCleanup(() => removeEmptyDirectory(claimPath))
    }

    const preparedPath = path.join(directory, `${PREPARATION_PREFIX}${owner}`)
    prepareClaim(directory, preparedPath)
    let published = false
    const release = trackNativeClaimRelease(lockPath, directory, () => removeClaim(published ? claimPath : preparedPath, owner))
    try {
        // 原子发布已包含所有权文件的目录，活跃占用始终有唯一文件保护。
        fs.writeFileSync(path.join(preparedPath, owner), '', { flag: 'wx' })
        try {
            fs.renameSync(preparedPath, claimPath)
            published = true
        } catch (error: unknown) {
            const code = (error as NodeJS.ErrnoException).code
            // Windows 可以用权限错误报告目标目录已经存在。
            const contention = code === 'EEXIST' || code === 'ENOTEMPTY'
                || (process.platform === 'win32' && (code === 'EPERM' || code === 'EACCES'))
            if (!contention) throw error
        }
    } catch (error) {
        releaseClaimAfterFailure(release, error)
    }
    if (published) return release
    release()
    return null
}

function removeOwnedLockFile(lockPath: string, token: string): void {
    const current = readLockObservation(lockPath)
    if (!current) return

    let metadata: unknown
    try {
        metadata = JSON.parse(current.raw)
    } catch {
        return
    }
    if (typeof metadata === 'object' && metadata !== null && 'token' in metadata && metadata.token === token) {
        unlinkIfExists(lockPath)
    }
}

function createLock(
    options: NormalizedLockOptions,
    lockPath: string,
    token: string,
    releaseClaim: () => void,
): FileLockResult | null {
    const lockPayload = JSON.stringify(
        {
            token,
            package: options.packageName,
            pid: process.pid,
            createdAt: new Date().toISOString(),
        },
        null,
        2,
    )

    let fd: number
    try {
        fd = fs.openSync(lockPath, 'wx')
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') return null
        throw error
    }

    try {
        fs.writeFileSync(fd, lockPayload, 'utf-8')
    } catch (error) {
        try {
            fs.unlinkSync(lockPath)
        } catch {
            // 保留锁写入错误；清理失败不能覆盖主诊断。
        }
        throw error
    } finally {
        fs.closeSync(fd)
    }

    let fileReleased = false
    const release: FileLockResult['release'] = ({ reportFailure = false } = {}) => {
        try {
            if (!fileReleased) {
                removeOwnedLockFile(lockPath, token)
                fileReleased = true
            }
            releaseClaim()
        } catch (error) {
            // 释放不能覆盖生成任务的原始结果。
            if (reportFailure) throw error
        }
    }

    return { lockPath, token, release }
}

function createOrReplaceLock(options: NormalizedLockOptions, lockPath: string, token: string, releaseClaim: () => void): FileLockResult | null {
    const lock = createLock(options, lockPath, token, releaseClaim)
    if (lock) return lock

    const observation = readLockObservation(lockPath)
    if (observation) {
        if (!isStaleObservation(observation, options.staleLockAgeMs)) return null
        // 锁文件也可能由未使用占用目录的进程写入。
        const current = readLockObservation(lockPath)
        if (current && (current.raw !== observation.raw || current.modifiedAtMs !== observation.modifiedAtMs)) return null
        if (current) unlinkIfExists(lockPath)
    }
    return createLock(options, lockPath, token, releaseClaim)
}

function tryAcquireLock(options: NormalizedLockOptions, lockPath: string): FileLockResult | null {
    pendingNativeClaimReleases.get(lockPath)?.()
    const token = crypto.randomUUID()
    const releaseClaim = tryAcquireClaim(lockPath, `${process.pid}-${token}`)
    if (!releaseClaim) return null

    let lock: FileLockResult | null
    try {
        lock = createOrReplaceLock(options, lockPath, token, releaseClaim)
    } catch (error) {
        releaseClaimAfterFailure(releaseClaim, error)
    }
    if (!lock) {
        releaseClaim()
        return null
    }
    try {
        releaseClaim()
    } catch {
        // 锁句柄和后续本进程获取均可重试释放占用。
    }
    return lock
}

function conflictError(
    options: NormalizedLockOptions,
    observation: LockObservation | null,
    label: string,
): Error {
    const lockPath = path.join(options.cacheDir, options.lockFileName)
    const holder = observation?.raw ? `\n锁持有信息: ${observation.raw}\n` : '\n'
    return new Error(
        `[BrutxUI] ${label}等待超时: 包 ${options.packageName} 的${label}仍被占用。\n` +
        `锁文件路径: ${lockPath}\n` +
        `占用目录: ${claimPathFor(lockPath)}\n` +
        holder +
        '确认前次任务已退出后，可清理该锁文件及其占用目录再重试。',
    )
}

async function waitForLock(normalized: NormalizedLockOptions, label: string, signal?: AbortSignal): Promise<FileLockResult> {
    const lockPath = path.join(normalized.cacheDir, normalized.lockFileName)
    const startedAtMs = Date.now()

    while (true) {
        signal?.throwIfAborted()
        const lock = tryAcquireLock(normalized, lockPath)
        if (lock) return lock

        const elapsedMs = Date.now() - startedAtMs
        if (elapsedMs >= normalized.waitTimeoutMs) {
            throw conflictError(normalized, readLockObservation(lockPath), label)
        }
        const remainingMs = normalized.waitTimeoutMs - elapsedMs
        try {
            await delay(Math.min(normalized.pollIntervalMs, remainingMs), undefined, { signal })
        } catch (error) {
            signal?.throwIfAborted()
            throw error
        }
    }
}

/** 在现有目录中对指定文件加锁，目录的生命周期由调用方负责。 */
export function acquireFileLock(lockPath: string, packageName: string, signal?: AbortSignal): Promise<FileLockResult> {
    const options = normalizeOptions({
        packageName,
        cacheDir: path.dirname(lockPath),
        lockFileName: path.basename(lockPath),
    })
    return waitForLock(options, '文件锁', signal)
}

function fileErrorIs(error: unknown, ...codes: string[]): boolean {
    return error instanceof Error && codes.some(code => 'code' in error ? error.code === code : error.message.startsWith(`${code}:`))
}

async function isClaimParentRace(adapter: FileSystemAdapter, directory: string, error: unknown): Promise<boolean> {
    if (fileErrorIs(error, 'ENOENT')) return true
    // 递归 mkdir 在检查已存在的父目录前遇到并发释放，也会以该父目录为路径报告 ENOTDIR。
    if (!fileErrorIs(error, 'ENOTDIR') || !(error instanceof Error && 'path' in error && error.path === directory)) return false
    try {
        return (await adapter.lstat(directory)).isDirectory()
    } catch (statError) {
        return fileErrorIs(statError, 'ENOENT')
    }
}

async function removeEmptyAdapterDirectory(adapter: FileSystemAdapter, directory: string): Promise<void> {
    try {
        await adapter.remove(directory, { recursive: false, force: true })
    } catch (error) {
        if (!fileErrorIs(error, 'ENOENT', 'ENOTEMPTY', 'EEXIST', 'EISDIR', 'ERR_FS_EISDIR')) throw error
    }
}

async function readAdapterLock(adapter: FileSystemAdapter, lockPath: string): Promise<LockObservation | null> {
    try {
        const raw = await adapter.readFile(lockPath, 'utf8')
        return describeLock(raw, (await adapter.stat(lockPath)).mtimeMs)
    } catch (error) {
        if (fileErrorIs(error, 'ENOENT')) return null
        throw error
    }
}

/** 适配器通过同一占用目录与磁盘锁协调，互斥范围由实际存储决定。 */
export async function acquireAdapterFileLock(
    adapter: FileSystemAdapter,
    lockPath: string,
    packageName: string,
    signal?: AbortSignal,
    retainFailedRelease?: (release: () => Promise<void>) => void,
): Promise<() => Promise<void>> {
    const options = normalizeOptions({ packageName, cacheDir: path.dirname(lockPath), lockFileName: path.basename(lockPath) })
    const claim = claimPathFor(lockPath)
    const directory = path.dirname(claim)
    const owner = `${process.pid}-${crypto.randomUUID()}`
    const prepared = path.join(directory, `${PREPARATION_PREFIX}${owner}`)
    const deadline = Date.now() + options.waitTimeoutMs
    let acquired = false
    let retriedMissingClaim = false
    const release = async () => {
        const ownedDirectory = acquired ? claim : prepared
        for (let retries = ADAPTER_RELEASE_RETRIES; ; retries--) {
            try {
                await adapter.remove(path.join(ownedDirectory, owner), { recursive: false, force: true })
                await removeEmptyAdapterDirectory(adapter, ownedDirectory)
                await removeEmptyAdapterDirectory(adapter, directory)
                return
            } catch (error) {
                if (retries === 0 || !fileErrorIs(error, 'EBUSY')) throw error
                await delay(options.pollIntervalMs)
            }
        }
    }
    while (true) {
        signal?.throwIfAborted()
        try {
            await adapter.ensureDir(prepared)
            break
        } catch (error) {
            const remaining = deadline - Date.now()
            if (remaining <= 0 || !await isClaimParentRace(adapter, directory, error) || !await adapter.pathExists(options.cacheDir)) throw error
            await delay(Math.min(options.pollIntervalMs, remaining), undefined, { signal })
        }
    }
    try {
        await adapter.writeFile(path.join(prepared, owner), '')
        while (true) {
            signal?.throwIfAborted()
            if (!acquired) {
                const owners = await adapter.readdir(claim).catch(error => {
                    if (fileErrorIs(error, 'ENOENT')) return []
                    throw error
                })
                let occupied = false
                for (const entry of owners) {
                    const pid = claimOwnerPid(entry)
                    if (pid === null || processIsAlive(pid)) occupied = true
                    else await adapter.remove(path.join(claim, entry), { recursive: false })
                }
                try {
                    await adapter.rename(prepared, claim)
                    acquired = true
                } catch (error) {
                    if (fileErrorIs(error, 'EACCES', 'EPERM')) {
                        const stillClaimed = await adapter.pathExists(claim)
                        // Windows 上持有者可能在重命名失败后、检查目标前释放占用。
                        if (!stillClaimed && retriedMissingClaim) throw error
                        retriedMissingClaim = !stillClaimed
                    } else if (fileErrorIs(error, 'EEXIST', 'ENOTEMPTY')) {
                        retriedMissingClaim = false
                    } else {
                        throw error
                    }
                    if (!occupied) await removeEmptyAdapterDirectory(adapter, claim)
                }
            }
            if (acquired) {
                const current = await readAdapterLock(adapter, lockPath)
                if (!current || isStaleObservation(current, options.staleLockAgeMs)) {
                    if (current) await adapter.remove(lockPath, { recursive: false })
                    signal?.throwIfAborted()
                    return release
                }
            }
            const remaining = deadline - Date.now()
            if (remaining <= 0) throw conflictError(options, await readAdapterLock(adapter, lockPath), '文件锁')
            await delay(Math.min(options.pollIntervalMs, remaining), undefined, { signal })
        }
    } catch (error) {
        try {
            await release()
        } catch (cleanupError) {
            if (!retainFailedRelease) {
                throw new AggregateError([error, cleanupError], '文件锁获取失败，且无法释放占用。', { cause: cleanupError })
            }
            retainFailedRelease(release)
        }
        throw error
    }
}

export async function hasFileLock(adapter: FileSystemAdapter, lockPath: string): Promise<boolean> {
    return await adapter.pathExists(lockPath) || await adapter.pathExists(claimPathFor(lockPath));
}

export async function acquireGenerateLock(options: GenerateLockOptions): Promise<FileLockResult> {
    const normalized = normalizeOptions(options)
    fs.mkdirSync(normalized.cacheDir, { recursive: true })
    return waitForLock(normalized, '生成锁')
}

export async function withGenerateLock<T>(
    options: GenerateLockOptions,
    fn: () => Promise<T> | T,
): Promise<T> {
    const lock = await acquireGenerateLock(options)
    try {
        return await fn()
    } finally {
        lock.release()
    }
}
