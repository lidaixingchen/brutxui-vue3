import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { pathToFileURL } from 'node:url'
import { acquireAdapterFileLock, acquireFileLock, acquireGenerateLock, withGenerateLock } from '../src/lock.js'
import { DiskFileSystemAdapter } from '../src/fs/disk-fs.js'
import { MemoryFileSystemAdapter } from '../src/fs/memory-fs.js'

const REPOSITORY_ROOT = path.resolve(__dirname, '../../..')
const PROCESS_LOCK_PACKAGE_NAME = 'cross-process-pkg'
const PROCESS_LOCK_HOLD_MS = 250
const PROCESS_LOCK_WAIT_TIMEOUT_MS = 2_000
const PROCESS_LOCK_POLL_INTERVAL_MS = 5
const PROCESS_LOCK_TEST_TIMEOUT_MS = 15_000
const ADAPTER_LOCK_TIMEOUT_MS = 500

describe('adapter lock claims', () => {
    it.each(['EPERM', 'EACCES'])('retries a rename when a holder disappears during %s contention', async code => {
        const adapter = new MemoryFileSystemAdapter()
        const lockPath = path.resolve('workspace.lock')
        const release = await acquireAdapterFileLock(adapter, lockPath, 'first')
        const rename = adapter.rename.bind(adapter)
        const contention = vi.spyOn(adapter, 'rename').mockImplementationOnce(async (_from, to) => {
            expect(await adapter.pathExists(to)).toBe(true)
            await release()
            expect(await adapter.pathExists(to)).toBe(false)
            throw Object.assign(new Error('existing directory rejected rename'), { code })
        }).mockImplementation(rename)
        try {
            const next = await acquireAdapterFileLock(adapter, lockPath, 'second', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
            await next()
        } finally {
            contention.mockRestore()
            await release()
        }
    })

    it('reports persistent access errors when the claim directory is absent', async () => {
        const adapter = new MemoryFileSystemAdapter()
        const lockPath = path.resolve('workspace.lock')
        const denied = Object.assign(new Error('rename access denied'), { code: 'EACCES' })
        const rename = vi.spyOn(adapter, 'rename').mockRejectedValue(denied)
        try {
            await expect(acquireAdapterFileLock(adapter, lockPath, 'workspace', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))).rejects.toBe(denied)
        } finally {
            rename.mockRestore()
        }
    })

    it.each([
        { code: 'ENOENT', recreated: false },
        { code: 'ENOTDIR', recreated: false },
        { code: 'ENOTDIR', recreated: true },
    ])('retries claim preparation after parent removal ($code, recreated: $recreated)', async ({ code, recreated }) => {
        const adapter = new MemoryFileSystemAdapter()
        const lockPath = path.resolve('workspace.lock')
        const directory = path.join(path.dirname(lockPath), '.brutx-lock-claims')
        const release = await acquireAdapterFileLock(adapter, lockPath, 'first')
        const ensureDir = adapter.ensureDir.bind(adapter)
        const contention = vi.spyOn(adapter, 'ensureDir').mockImplementationOnce(async prepared => {
            expect(path.dirname(prepared)).toBe(directory)
            await release()
            expect(await adapter.pathExists(directory)).toBe(false)
            if (recreated) await ensureDir(directory)
            throw Object.assign(new Error('claim parent released'), { code, path: code === 'ENOENT' ? prepared : directory })
        }).mockImplementation(ensureDir)
        try {
            const next = await acquireAdapterFileLock(adapter, lockPath, 'second', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
            await next()
            expect(await adapter.pathExists(directory)).toBe(false)
        } finally {
            contention.mockRestore()
        }
    })

    it.each(['project', 'file'])('propagates directory errors without cleanup for an invalid %s path', async target => {
        const adapter = new MemoryFileSystemAdapter()
        const lockPath = path.resolve('workspace.lock')
        const root = path.dirname(lockPath)
        const directory = path.join(root, '.brutx-lock-claims')
        if (target === 'file') await adapter.writeFile(directory, 'project data')
        else await adapter.ensureDir(root)
        const error = Object.assign(new Error('invalid path'), { code: 'ENOTDIR', path: target === 'file' ? directory : root })
        const prepare = vi.spyOn(adapter, 'ensureDir').mockRejectedValue(error)
        const remove = vi.spyOn(adapter, 'remove')
        await expect(acquireAdapterFileLock(adapter, lockPath, 'workspace', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))).rejects.toBe(error)
        expect(prepare).toHaveBeenCalledOnce()
        expect(remove).not.toHaveBeenCalled()
    })

    it('cancels preparation when the shared claim parent disappears', async () => {
        const adapter = new MemoryFileSystemAdapter()
        const lockPath = path.resolve('workspace.lock')
        await adapter.ensureDir(path.dirname(lockPath))
        const controller = new AbortController()
        const prepare = vi.spyOn(adapter, 'ensureDir').mockImplementation(async prepared => {
            controller.abort()
            throw Object.assign(new Error('claim parent released'), { code: 'ENOTDIR', path: path.dirname(prepared) })
        })
        await expect(acquireAdapterFileLock(adapter, lockPath, 'workspace', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
        expect(prepare).toHaveBeenCalledOnce()
    })

    it('recovers an empty claim on an adapter that rejects replacement directories', async () => {
        const adapter = new MemoryFileSystemAdapter()
        const lockPath = path.resolve('workspace.lock')
        const claim = path.join(path.dirname(lockPath), '.brutx-lock-claims', path.basename(lockPath))
        await adapter.ensureDir(claim)
        const rename = adapter.rename.bind(adapter)
        const renameWithContention = async (from: string, to: string) => {
            if (to === claim && await adapter.pathExists(to)) {
                throw Object.assign(new Error('directory exists'), { code: 'EPERM' })
            }
            await rename(from, to)
        }
        const fault = vi.spyOn(adapter, 'rename').mockImplementation(renameWithContention)
        try {
            const release = await acquireAdapterFileLock(adapter, lockPath, 'workspace', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
            try {
                const owner = await adapter.readdir(claim)
                expect(owner).toHaveLength(1)
                const controller = new AbortController()
                fault.mockImplementation(async (from, to) => {
                    try {
                        await renameWithContention(from, to)
                    } finally {
                        if (to === claim) controller.abort()
                    }
                })
                await expect(acquireAdapterFileLock(adapter, lockPath, 'other', controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
                expect(await adapter.readdir(claim)).toEqual(owner)
            } finally {
                await release()
            }
            expect(await adapter.pathExists(claim)).toBe(false)
        } finally {
            fault.mockRestore()
        }
    })
})

function runLockChild(scriptPath: string, args: string[], terminateOnReady = false): Promise<void> {
    return new Promise((resolve, reject) => {
        const child = spawn(
            process.execPath,
            ['--import', 'tsx', scriptPath, ...args],
            { cwd: REPOSITORY_ROOT, stdio: ['ignore', terminateOnReady ? 'pipe' : 'ignore', 'pipe'] },
        )
        let stderr = ''
        let settled = false
        const timeout = setTimeout(() => {
            if (settled) return
            settled = true
            child.kill('SIGTERM')
            reject(new Error(`独立进程锁测试超时: ${stderr}`))
        }, PROCESS_LOCK_TEST_TIMEOUT_MS)

        child.stdout?.once('data', () => child.kill('SIGKILL'))
        child.stderr?.on('data', chunk => {
            stderr += String(chunk)
        })
        child.once('error', error => {
            if (settled) return
            settled = true
            clearTimeout(timeout)
            reject(error)
        })
        child.once('close', (code, signal) => {
            if (settled) return
            settled = true
            clearTimeout(timeout)
            if (terminateOnReady ? signal === 'SIGKILL' : code === 0) {
                resolve()
                return
            }
            reject(new Error(`独立进程锁测试失败 (${signal ?? code}): ${stderr}`))
        })
    })
}

async function waitForFile(filePath: string): Promise<void> {
    const startedAt = Date.now()
    while (Date.now() - startedAt < PROCESS_LOCK_TEST_TIMEOUT_MS) {
        if (fs.existsSync(filePath)) return
        await new Promise(resolve => setTimeout(resolve, PROCESS_LOCK_POLL_INTERVAL_MS))
    }
    throw new Error(`独立进程锁测试未收到事件: ${filePath}`)
}

describe('Generation Lock Contract', () => {
    let tempDir: string

    beforeEach(() => {
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'brutx-lock-test-'))
    })

    afterEach(() => {
        try {
            fs.rmSync(tempDir, { recursive: true, force: true })
        } catch {
            // ignore cleanup errors
        }
    })

    it('preserves a file occupying the adapter claim parent and reports the original mkdir error', async () => {
        const adapter = new DiskFileSystemAdapter()
        const lockPath = path.join(tempDir, 'project.lock')
        const directory = path.join(tempDir, '.brutx-lock-claims')
        fs.writeFileSync(directory, 'project data')
        const prepare = vi.spyOn(adapter, 'ensureDir')
        await expect(acquireAdapterFileLock(adapter, lockPath, 'project', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS)))
            .rejects.toMatchObject({ code: expect.stringMatching(/^(?:ENOTDIR|EEXIST)$/), syscall: 'mkdir' })
        expect(prepare).toHaveBeenCalledOnce()
        expect(fs.readFileSync(directory, 'utf8')).toBe('project data')
    })

    it('keeps the parent directory lifecycle with the file lock caller', async () => {
        const project = path.join(tempDir, 'consumer')
        const lockPath = path.join(project, 'project.lock')
        await expect(acquireFileLock(lockPath, 'consumer')).rejects.toMatchObject({ code: 'ENOENT' })
        expect(fs.existsSync(project)).toBe(false)

        fs.mkdirSync(project)
        const lock = await acquireFileLock(lockPath, 'consumer')
        expect(fs.existsSync(lockPath)).toBe(true)
        lock.release()
        expect(fs.readdirSync(project)).toEqual([])
    })

    it('retries a busy native claim cleanup before releasing the lock file', async () => {
        const lockPath = path.join(tempDir, 'project.lock')
        const claim = path.join(tempDir, '.brutx-lock-claims', path.basename(lockPath))
        const busy = Object.assign(new Error('claim owner is busy'), { code: 'EBUSY' })
        const unlink = fs.unlinkSync.bind(fs)
        let failed = false
        const fault = vi.spyOn(fs, 'unlinkSync').mockImplementation(file => {
            if (path.dirname(String(file)) === claim && !failed) {
                failed = true
                throw busy
            }
            unlink(file)
        })
        try {
            const lock = await acquireFileLock(lockPath, 'first')
            lock.release({ reportFailure: true })
            expect(failed).toBe(true)
            expect(fs.readdirSync(tempDir)).toEqual([])
            const next = await acquireFileLock(lockPath, 'second', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
            next.release({ reportFailure: true })
        } finally {
            fault.mockRestore()
        }
    })

    it('keeps the native release handle when its claim is still busy', async () => {
        const lockPath = path.join(tempDir, 'project.lock')
        const claim = path.join(tempDir, '.brutx-lock-claims', path.basename(lockPath))
        const busy = Object.assign(new Error('claim owner is busy'), { code: 'EBUSY' })
        const unlink = fs.unlinkSync.bind(fs)
        const fault = vi.spyOn(fs, 'unlinkSync').mockImplementation(file => {
            if (path.dirname(String(file)) === claim) throw busy
            unlink(file)
        })
        try {
            const lock = await acquireFileLock(lockPath, 'first')
            expect(() => lock.release({ reportFailure: true })).toThrow(busy)
            expect(fs.existsSync(claim)).toBe(true)
            fault.mockRestore()
            const next = await acquireFileLock(lockPath, 'second', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
            lock.release({ reportFailure: true })
            expect(fs.readFileSync(lockPath, 'utf8')).toContain(next.token)
            next.release({ reportFailure: true })
            expect(fs.readdirSync(tempDir)).toEqual([])
        } finally {
            fault.mockRestore()
        }
    })

    it('recovers a native claim from an acquisition whose cleanup also failed', async () => {
        const lockPath = path.join(tempDir, 'project.lock')
        const claim = path.join(tempDir, '.brutx-lock-claims', path.basename(lockPath))
        const busy = Object.assign(new Error('claim owner is busy'), { code: 'EBUSY' })
        const denied = Object.assign(new Error('lock file access denied'), { code: 'EACCES' })
        const unlink = fs.unlinkSync.bind(fs)
        const open = fs.openSync.bind(fs)
        const cleanupFault = vi.spyOn(fs, 'unlinkSync').mockImplementation(file => {
            if (path.dirname(String(file)) === claim) throw busy
            unlink(file)
        })
        const acquireFault = vi.spyOn(fs, 'openSync').mockImplementation((file, flags, mode) => {
            if (file === lockPath && flags === 'wx') throw denied
            return open(file, flags, mode)
        })
        try {
            await expect(acquireFileLock(lockPath, 'first')).rejects.toMatchObject({ errors: [denied, busy] })
            await expect(acquireFileLock(lockPath, 'second', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))).rejects.toBe(busy)
        } finally {
            acquireFault.mockRestore()
            cleanupFault.mockRestore()
        }

        const recovered = await acquireFileLock(lockPath, 'retry', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
        recovered.release({ reportFailure: true })
        expect(fs.readdirSync(tempDir)).toEqual([])
    })

    it('recovers its prepared native claim after contention and a busy cleanup', async () => {
        const lockPath = path.join(tempDir, 'project.lock')
        const busy = Object.assign(new Error('prepared claim owner is busy'), { code: 'EBUSY' })
        const exists = Object.assign(new Error('another process published the claim'), { code: 'EEXIST' })
        const unlink = fs.unlinkSync.bind(fs)
        const renameFault = vi.spyOn(fs, 'renameSync').mockImplementationOnce(() => { throw exists })
        const cleanupFault = vi.spyOn(fs, 'unlinkSync').mockImplementation(file => {
            if (path.basename(path.dirname(String(file))).startsWith('prepare-')) throw busy
            unlink(file)
        })
        try {
            await expect(acquireFileLock(lockPath, 'contender', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))).rejects.toBe(busy)
        } finally {
            renameFault.mockRestore()
            cleanupFault.mockRestore()
        }

        const recovered = await acquireFileLock(lockPath, 'retry', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
        recovered.release({ reportFailure: true })
        expect(fs.readdirSync(tempDir)).toEqual([])
    })

    it('releases and reacquires the native lock while an abandoned preparation is busy', async () => {
        const lockPath = path.join(tempDir, 'project.lock')
        const claimDirectory = path.join(tempDir, '.brutx-lock-claims')
        const departedPid = process.pid + 1
        const abandoned = `${departedPid}-dead`
        const prepared = path.join(claimDirectory, `prepare-${abandoned}`)
        const abandonedOwner = path.join(prepared, abandoned)
        fs.mkdirSync(prepared, { recursive: true })
        fs.writeFileSync(abandonedOwner, '')
        const kill = process.kill.bind(process)
        const exited = Object.assign(new Error('process exited'), { code: 'ESRCH' })
        const probe = vi.spyOn(process, 'kill').mockImplementation((pid, signal) => {
            if (pid === departedPid) throw exited
            return kill(pid, signal)
        })
        const busy = Object.assign(new Error('abandoned owner is busy'), { code: 'EBUSY' })
        const unlink = fs.unlinkSync.bind(fs)
        const fault = vi.spyOn(fs, 'unlinkSync').mockImplementation(file => {
            if (file === abandonedOwner) throw busy
            unlink(file)
        })

        try {
            const first = await acquireFileLock(lockPath, 'first')
            expect(() => first.release({ reportFailure: true })).not.toThrow()
            const second = await acquireFileLock(lockPath, 'second', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
            second.release({ reportFailure: true })
            expect(fs.existsSync(abandonedOwner)).toBe(true)
            expect(fs.existsSync(lockPath)).toBe(false)
            expect(fs.existsSync(path.join(claimDirectory, path.basename(lockPath)))).toBe(false)

            fault.mockRestore()
            const next = await acquireFileLock(lockPath, 'retry', AbortSignal.timeout(ADAPTER_LOCK_TIMEOUT_MS))
            next.release({ reportFailure: true })
            expect(fs.readdirSync(tempDir)).toEqual([])
        } finally {
            fault.mockRestore()
            probe.mockRestore()
        }
    })

    it('successfully acquires and releases a generation lock', async () => {
        const lock = await acquireGenerateLock({
            packageName: 'test-pkg',
            cacheDir: tempDir,
        })

        expect(fs.existsSync(lock.lockPath)).toBe(true)
        const content = JSON.parse(fs.readFileSync(lock.lockPath, 'utf-8')) as {
            token: string
            package: string
            pid: number
        }
        expect(content.token).toBe(lock.token)
        expect(content.package).toBe('test-pkg')
        expect(content.pid).toBe(process.pid)

        lock.release()
        expect(fs.existsSync(lock.lockPath)).toBe(false)
    })

    it('cancels a file lock wait without changing the active holder', async () => {
        const lockPath = path.join(tempDir, 'project.lock')
        const holder = await acquireFileLock(lockPath, 'holder')
        const lockContent = fs.readFileSync(lockPath, 'utf-8')
        const controller = new AbortController()
        const reason = new Error('operation interrupted')
        try {
            const waiting = acquireFileLock(lockPath, 'waiter', controller.signal)
            controller.abort(reason)
            await expect(waiting).rejects.toBe(reason)
            expect(fs.readFileSync(lockPath, 'utf-8')).toBe(lockContent)
        } finally {
            holder.release()
        }

        await expect(acquireFileLock(lockPath, 'waiter', controller.signal)).rejects.toBe(reason)
        expect(fs.existsSync(lockPath)).toBe(false)
        const next = await acquireFileLock(lockPath, 'next')
        next.release()
        expect(fs.existsSync(lockPath)).toBe(false)
    })

    it('waits for an active lock and does not take it over', async () => {
        const lock1 = await acquireGenerateLock({
            packageName: 'conflict-pkg',
            cacheDir: tempDir,
        })

        const waiting = acquireGenerateLock({
            packageName: 'conflict-pkg',
            cacheDir: tempDir,
            waitTimeoutMs: 250,
            pollIntervalMs: 5,
        })
        await new Promise(resolve => setTimeout(resolve, 20))
        expect(fs.existsSync(lock1.lockPath)).toBe(true)
        lock1.release()
        const lock2 = await waiting
        expect(lock2.token).not.toBe(lock1.token)
        lock2.release()
        expect(fs.existsSync(lock1.lockPath)).toBe(false)
    })

    it('serializes independent generator processes with the package lock', async () => {
        const eventsPath = path.join(tempDir, 'events.log')
        const readyPath = path.join(tempDir, 'contender-ready')
        const childScriptPath = path.join(tempDir, 'lock-child.mjs')
        const lockModuleUrl = pathToFileURL(path.resolve(__dirname, '../src/lock.ts')).href
        fs.writeFileSync(
            childScriptPath,
            [
                "import fs from 'node:fs'",
                "import { setTimeout as delay } from 'node:timers/promises'",
                `import { withGenerateLock } from ${JSON.stringify(lockModuleUrl)}`,
                'const [cacheDir, eventsPath, readyPath, label] = process.argv.slice(2)',
                "if (label === 'second') fs.writeFileSync(readyPath, '')",
                `await withGenerateLock({ packageName: ${JSON.stringify(PROCESS_LOCK_PACKAGE_NAME)}, cacheDir, waitTimeoutMs: ${PROCESS_LOCK_WAIT_TIMEOUT_MS}, pollIntervalMs: ${PROCESS_LOCK_POLL_INTERVAL_MS} }, async () => {`,
                "    fs.appendFileSync(eventsPath, label + ':enter\\n')",
                `    while (!fs.existsSync(readyPath)) await delay(${PROCESS_LOCK_POLL_INTERVAL_MS})`,
                `    await delay(${PROCESS_LOCK_HOLD_MS})`,
                "    fs.appendFileSync(eventsPath, label + ':leave\\n')",
                '})',
            ].join('\n'),
            'utf-8',
        )

        const first = runLockChild(childScriptPath, [tempDir, eventsPath, readyPath, 'first'])
        await waitForFile(eventsPath)
        const second = runLockChild(childScriptPath, [tempDir, eventsPath, readyPath, 'second'])

        await Promise.all([first, second])
        expect(fs.readFileSync(eventsPath, 'utf-8').trim().split('\n')).toEqual([
            'first:enter',
            'first:leave',
            'second:enter',
            'second:leave',
        ])
    }, PROCESS_LOCK_TEST_TIMEOUT_MS)

    it('keeps stale lock replacement exclusive across processes', async () => {
        const lockFileName = 'takeover.lock'
        const lockPath = path.join(tempDir, lockFileName)
        const resultPath = path.join(tempDir, 'contender-result')
        const donePath = path.join(tempDir, 'takeover-done')
        const childScriptPath = path.join(tempDir, 'takeover-child.mjs')
        const lockModuleUrl = pathToFileURL(path.resolve(__dirname, '../src/lock.ts')).href
        const options = {
            packageName: PROCESS_LOCK_PACKAGE_NAME,
            cacheDir: tempDir,
            lockFileName,
            waitTimeoutMs: PROCESS_LOCK_HOLD_MS,
            pollIntervalMs: PROCESS_LOCK_POLL_INTERVAL_MS,
            staleLockAgeMs: 0,
        }
        fs.writeFileSync(lockPath, '{}')
        fs.writeFileSync(childScriptPath, [
            "import fs from 'node:fs'",
            "import { setTimeout as delay } from 'node:timers/promises'",
            `import { acquireGenerateLock } from ${JSON.stringify(lockModuleUrl)}`,
            `const options = ${JSON.stringify(options)}`,
            'const [resultPath, donePath] = process.argv.slice(2)',
            'const lock = await acquireGenerateLock(options).catch(error => {',
            "    if (!error.message.includes('生成锁等待超时')) throw error",
            '})',
            "fs.writeFileSync(resultPath + '.pending', lock ? 'entered' : 'timed out')",
            "fs.renameSync(resultPath + '.pending', resultPath)",
            'try {',
            `    while (lock && !fs.existsSync(donePath)) await delay(${PROCESS_LOCK_POLL_INTERVAL_MS})`,
            '} finally {',
            '    lock?.release()',
            '}',
        ].join('\n'))

        let child: Promise<void> | undefined
        const waiter = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT))
        const unlink = fs.unlinkSync
        const spy = vi.spyOn(fs, 'unlinkSync').mockImplementation(file => {
            if (file === lockPath && !child) {
                child = runLockChild(childScriptPath, [resultPath, donePath])
                const deadline = Date.now() + PROCESS_LOCK_TEST_TIMEOUT_MS / 2
                while (!fs.existsSync(resultPath) && Date.now() < deadline) {
                    Atomics.wait(waiter, 0, 0, PROCESS_LOCK_POLL_INTERVAL_MS)
                }
            }
            unlink(file)
        })

        try {
            const lock = await acquireGenerateLock(options)
            try {
                expect(fs.readFileSync(resultPath, 'utf-8')).toBe('timed out')
                expect(JSON.parse(fs.readFileSync(lockPath, 'utf-8'))).toHaveProperty('token', lock.token)
            } finally {
                lock.release()
            }
        } finally {
            spy.mockRestore()
            fs.writeFileSync(donePath, '')
            await child
        }
    }, PROCESS_LOCK_TEST_TIMEOUT_MS)

    it('times out on an active lock without removing it', async () => {
        const lock1 = await acquireGenerateLock({
            packageName: 'timeout-pkg',
            cacheDir: tempDir,
        })

        await expect(acquireGenerateLock({
            packageName: 'timeout-pkg',
            cacheDir: tempDir,
            waitTimeoutMs: 20,
            pollIntervalMs: 5,
        })).rejects.toThrow(expect.objectContaining({
            message: expect.stringMatching(/生成锁等待超时: 包 timeout-pkg/),
        }))
        expect(fs.existsSync(lock1.lockPath)).toBe(true)
        lock1.release()
    })

    it('honors an active legacy lock file without a claim directory', async () => {
        const lockFileName = 'legacy.lock'
        const lockPath = path.join(tempDir, lockFileName)
        const payload = JSON.stringify({ token: 'legacy-token', pid: process.pid })
        fs.writeFileSync(lockPath, payload)
        await expect(acquireGenerateLock({
            packageName: PROCESS_LOCK_PACKAGE_NAME,
            cacheDir: tempDir,
            lockFileName,
            waitTimeoutMs: 0,
            staleLockAgeMs: 0,
        })).rejects.toThrow(/生成锁等待超时/u)
        expect(fs.readFileSync(lockPath, 'utf-8')).toBe(payload)
        expect(fs.readdirSync(tempDir)).toEqual([lockFileName])
    })

    it('recovers a lock whose owner process is no longer alive', async () => {
        const lockPath = path.join(tempDir, 'brutx-stale-pkg-generate.lock')
        fs.writeFileSync(lockPath, JSON.stringify({
            token: 'stale-token',
            package: 'stale-pkg',
            pid: -1,
            createdAt: new Date(0).toISOString(),
        }), 'utf-8')

        const lock = await acquireGenerateLock({
            packageName: 'stale-pkg',
            cacheDir: tempDir,
            waitTimeoutMs: 250,
            pollIntervalMs: 5,
            staleLockAgeMs: 0,
        })
        expect(lock.token).not.toBe('stale-token')
        lock.release()
        expect(fs.existsSync(lockPath)).toBe(false)
    })

    it.each([
        { stage: 'before publishing ownership', stopAt: 'preparation' },
        { stage: 'before writing lock metadata', stopAt: 'metadata' },
        { stage: 'after entering the critical section', stopAt: 'held' },
    ])('recovers after the owner is killed $stage', async ({ stopAt }) => {
        const cacheDir = path.join(tempDir, 'cache')
        const childScriptPath = path.join(tempDir, 'crash-child.mjs')
        const lockModuleUrl = pathToFileURL(path.resolve(__dirname, '../src/lock.ts')).href
        const options = {
            packageName: PROCESS_LOCK_PACKAGE_NAME,
            cacheDir,
            waitTimeoutMs: PROCESS_LOCK_WAIT_TIMEOUT_MS,
            pollIntervalMs: PROCESS_LOCK_POLL_INTERVAL_MS,
            staleLockAgeMs: 0,
        }
        fs.writeFileSync(childScriptPath, [
            "import fs from 'node:fs'",
            `import { acquireGenerateLock } from ${JSON.stringify(lockModuleUrl)}`,
            `const stopAt = ${JSON.stringify(stopAt)}`,
            'const waitForTermination = () => {',
            "    fs.writeSync(process.stdout.fd, 'ready')",
            '    const waiter = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT))',
            '    Atomics.wait(waiter, 0, 0)',
            '}',
            'const writeFile = fs.writeFileSync',
            'fs.writeFileSync = (file, ...args) => {',
            "    const operation = typeof file === 'number' ? 'metadata' : 'preparation'",
            '    if (operation === stopAt) waitForTermination()',
            '    return writeFile(file, ...args)',
            '}',
            `await acquireGenerateLock(${JSON.stringify(options)})`,
            'waitForTermination()',
        ].join('\n'))

        await runLockChild(childScriptPath, [], true)
        expect(fs.readdirSync(cacheDir)).not.toEqual([])
        const lock = await acquireGenerateLock(options)
        lock.release()
        expect(fs.readdirSync(cacheDir)).toEqual([])
    }, PROCESS_LOCK_TEST_TIMEOUT_MS)

    it('rejects invalid duration options', async () => {
        await expect(acquireGenerateLock({
            packageName: 'invalid-pkg',
            cacheDir: tempDir,
            waitTimeoutMs: Number.NaN,
        })).rejects.toThrow(/waitTimeoutMs/)
    })

    it('withGenerateLock automatically releases lock on completion and error', async () => {
        let executed = false
        await withGenerateLock(
            {
                packageName: 'auto-pkg',
                cacheDir: tempDir,
            },
            () => {
                executed = true
            }
        )
        expect(executed).toBe(true)
        const expectedLockPath = path.join(tempDir, 'brutx-auto-pkg-generate.lock')
        expect(fs.existsSync(expectedLockPath)).toBe(false)

        await expect(
            withGenerateLock(
                {
                    packageName: 'auto-pkg-err',
                    cacheDir: tempDir,
                },
                () => {
                    throw new Error('boom')
                }
            )
        ).rejects.toThrow('boom')

        const errLockPath = path.join(tempDir, 'brutx-auto-pkg-err-generate.lock')
        expect(fs.existsSync(errLockPath)).toBe(false)
    })
})
