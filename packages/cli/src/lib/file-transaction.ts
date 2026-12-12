import { constants as fsConstants, promises as nativeFs, type BigIntStats } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { acquireAdapterFileLock, acquireFileLock, hasFileLock } from 'brutx-shared-vue/fs';
import type { FileSystemAdapter, FsRemoveOptions } from './fs/file-system-adapter.js';
import { DiskFileSystemAdapter } from './fs/disk-fs.js';
import { diskFileEntry, findMissingDirectories, inodeKey, lstatIfPresent, matchesFileError, removeEmptyDirectory } from './fs/file-entry.js';
import { FileTransactionJournal, type CopyFile } from './file-transaction-journal.js';
import { assertSafePath, resolveRealPath, verifyWrittenPath } from './security.js';
import { hasOverlappingProjectWrite, pathsOverlap, ProjectWriteScope, ProjectWriteScopeConflict } from './project-write-scope.js';
import { CliError } from './error.js';

type Release = () => void | Promise<void>;
type TransactionState = 'active' | 'committing' | 'rolling-back' | 'committed' | 'rolled-back';

const PROJECT_WRITE_LOCK_FILE = '.brutx-write.lock';
const PROJECT_LOCK_RETRY_MS = 100;
const PROJECT_LOCK_TIMEOUT_MS = 30_000;
const ROOT_LOCK_RELEASE_RETRIES = 2;

export class FileTransaction {
    private readonly journal: FileTransactionJournal;
    private readonly createdProjectDirectories: string[] = [];
    private state: TransactionState = 'active';
    private readonly pathOperations = new Map<Promise<void>, { key: string; inode?: string }>();
    private pendingMutations = 0;
    private activeRollback?: Promise<string[]>;
    private activeCommit?: Promise<void>;
    private activeBatch?: symbol;
    private projectLocked = false;
    private acquiringProjectLocks?: { promise: Promise<void>; signal?: AbortSignal; createProjectDirectory: boolean };
    private rootRelease?: Release;
    private writeScope?: ProjectWriteScope;

    constructor(
        private readonly fs: FileSystemAdapter = new DiskFileSystemAdapter(),
        private readonly projectCwd: string = process.cwd()
    ) {
        this.journal = new FileTransactionJournal(fs, projectCwd);
    }

    async assertProject(cwd: string, fs: FileSystemAdapter): Promise<void> {
        const sameFs = fs === this.fs || (fs instanceof DiskFileSystemAdapter && this.fs instanceof DiskFileSystemAdapter);
        if (sameFs) {
            if (path.resolve(cwd) === path.resolve(this.projectCwd)) return;
            const [expected, actual] = await Promise.all([fs.realpath(cwd), this.fs.realpath(this.projectCwd)]);
            if (path.relative(expected, actual) === '') return;
        }
        throw new Error('Pass a transaction created by the project context that owns these files.');
    }

    beginWriteBatch(): () => void {
        this.assertActive();
        if (this.activeBatch) throw new Error('Complete the current write batch before reusing its transaction.');
        const batch = Symbol();
        this.activeBatch = batch;
        return () => {
            if (this.activeBatch === batch) this.activeBatch = undefined;
        };
    }

    async lockProjectWrites(signal?: AbortSignal): Promise<void> {
        await this.runMutation(() => this.acquireProjectLocks(false, signal));
    }

    async hasProjectWriteLock(): Promise<boolean> {
        const cwd = await resolveRealPath(this.projectCwd, this.fs);
        return await hasFileLock(this.fs, path.join(cwd, PROJECT_WRITE_LOCK_FILE))
            || await hasOverlappingProjectWrite(this.fs, cwd);
    }

    async prepareProjectWrites(): Promise<void> {
        await this.runMutation(() => this.acquireProjectLocks(true));
    }

    private async acquireProjectLocks(createProjectDirectory: boolean, signal?: AbortSignal): Promise<void> {
        while (true) {
            signal?.throwIfAborted();
            if (this.projectLocked) return;
            const current = this.acquiringProjectLocks;
            if (!current) {
                const promise = this.lockProjectScope(createProjectDirectory, signal).finally(() => {
                    this.acquiringProjectLocks = undefined;
                });
                this.acquiringProjectLocks = { promise, signal, createProjectDirectory };
                await promise;
                return;
            }

            try {
                await this.waitForProjectLock(current.promise, signal);
            } catch (error) {
                signal?.throwIfAborted();
                const previousCancelled = current.signal?.aborted && (
                    error === current.signal.reason || (error instanceof Error && error.cause === current.signal.reason)
                );
                const needsInitialization = createProjectDirectory && !current.createProjectDirectory && matchesFileError(error, 'ENOENT');
                if (!previousCancelled && !needsInitialization) throw error;
            }
        }
    }

    private waitForProjectLock(work: Promise<void>, signal?: AbortSignal): Promise<void> {
        if (!signal) return work;
        return new Promise((resolve, reject) => {
            const abort = () => reject(signal.reason);
            signal.addEventListener('abort', abort, { once: true });
            void work.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
        });
    }

    private async lockProjectScope(createProjectDirectory: boolean, signal?: AbortSignal): Promise<void> {
        await this.releaseRootLock();
        await this.removeProjectDirectories();
        await this.releaseWriteScope();
        const deadline = Date.now() + PROJECT_LOCK_TIMEOUT_MS;
        while (true) {
            signal?.throwIfAborted();
            const cwd = await resolveRealPath(this.projectCwd, this.fs);
            try {
                this.writeScope = new ProjectWriteScope(this.fs);
                const project = await this.writeScope.acquire(cwd, signal, async () => {
                    if (createProjectDirectory && !await this.fs.pathExists(cwd)) {
                        const missing = await findMissingDirectories(this.fs, cwd);
                        await assertSafePath(cwd, this.projectCwd, this.fs);
                        this.createdProjectDirectories.push(...missing);
                        await this.fs.ensureDir(cwd);
                    }
                    return this.fs.realpath(this.projectCwd);
                });
                this.rootRelease = await this.lockProjectRoot(project, signal);
                await this.journal.prepare(project);
                signal?.throwIfAborted();
                this.projectLocked = true;
                return;
            } catch (error) {
                try {
                    await this.releaseRootLock();
                    await this.removeProjectDirectories();
                    await this.releaseWriteScope();
                } catch (cleanupError) {
                    // 释放句柄仍由事务持有，后续加锁或回滚会重试。
                    signal?.throwIfAborted();
                    throw new AggregateError([error, cleanupError], 'Project write lock acquisition and cleanup failed.', { cause: cleanupError });
                }
                signal?.throwIfAborted();
                const remaining = deadline - Date.now();
                // 首次初始化在项目目录出现前登记范围。同目录的第二个写入方等待初始化完成。
                const sameProject = error instanceof ProjectWriteScopeConflict && error.sameProject;
                const missingProject = createProjectDirectory && matchesFileError(error, 'ENOENT') && !await this.fs.pathExists(cwd);
                if (remaining <= 0 || (!sameProject && !missingProject)) throw error;
                await delay(Math.min(PROJECT_LOCK_RETRY_MS, remaining), undefined, { signal });
            }
        }
    }

    private async lockProjectRoot(cwd: string, signal?: AbortSignal): Promise<Release> {
        const lockPath = path.join(cwd, PROJECT_WRITE_LOCK_FILE);
        if (this.fs instanceof DiskFileSystemAdapter) {
            const { release } = await acquireFileLock(lockPath, 'brutx-vue', signal);
            return async () => {
                for (let retries = ROOT_LOCK_RELEASE_RETRIES; ; retries--) {
                    try {
                        release({ reportFailure: true });
                        return;
                    } catch (error) {
                        if (retries === 0 || !matchesFileError(error, 'EBUSY')) throw error;
                        await delay(PROJECT_LOCK_RETRY_MS);
                    }
                }
            };
        }
        return acquireAdapterFileLock(this.fs, lockPath, 'brutx-vue', signal, release => {
            this.rootRelease = release;
        });
    }

    private async releaseProjectLocks(): Promise<void> {
        await this.releaseRootLock();
        await this.releaseWriteScope();
        this.projectLocked = false;
    }

    private async releaseWriteScope(): Promise<void> {
        await this.writeScope?.release();
        this.writeScope = undefined;
    }

    private async releaseRootLock(): Promise<void> {
        await this.rootRelease?.();
        this.rootRelease = undefined;
    }

    async ensureDir(dirPath: string): Promise<void> {
        await this.mutatePath(dirPath, () => resolveRealPath(dirPath, this.fs), target => this.journal.ensureDirectories(target));
    }

    async writeFile(filePath: string, content: string): Promise<void> {
        await this.writeInPlace(filePath, target => this.fs.writeFile(target, content, 'utf-8'));
    }

    async writeJson(filePath: string, data: unknown, options: { spaces?: number } = {}): Promise<void> {
        await this.writeInPlace(filePath, target => this.fs.writeJson(target, data, options));
    }

    private async writeInPlace(filePath: string, write: (target: string) => Promise<void>): Promise<void> {
        await this.mutatePath(filePath, () => this.resolveWriteTarget(filePath), async (target, file) => {
            if (this.fs instanceof DiskFileSystemAdapter) {
                await nativeFs.access(target, fsConstants.W_OK).catch((error: unknown) => {
                    if (!matchesFileError(error, 'ENOENT')) throw error;
                });
            }
            await this.journal.ensureDirectories(path.dirname(target));
            await this.journal.snapshot(target, 'in-place', undefined, file);
            await write(target);
            await this.journal.recordDirectoryReplacement(target);
            if (target !== filePath) await verifyWrittenPath(target, this.projectCwd, this.fs);
            await verifyWrittenPath(filePath, this.projectCwd, this.fs);
        });
    }

    async writeJsonAtomically(filePath: string, data: unknown, options: { spaces?: number } = {}): Promise<void> {
        await this.replaceJson(filePath, data, options.spaces);
    }

    async writeJsonWithMetadata(filePath: string, data: unknown, spaces: number, copyFile: CopyFile): Promise<void> {
        await this.replaceJson(filePath, data, spaces, copyFile);
    }

    private async replaceJson(filePath: string, data: unknown, spaces?: number, copyFile?: CopyFile): Promise<void> {
        await this.mutatePath(filePath, () => this.resolveWriteTarget(filePath), async (target, file) => {
            this.journal.assertReplaceableFile(target, file);
            await this.journal.ensureDirectories(path.dirname(target));
            const stagingDir = await this.fs.mkdtemp(path.join(path.dirname(target), '.brutx-json-'));
            const staged = path.join(stagingDir, path.basename(target));
            try {
                const stat = await lstatIfPresent(this.fs, target);
                const copy = copyFile ?? this.journal.fileCopier(stat);
                if (stat) await this.journal.copyEntry(target, staged, copy);
                await this.fs.writeJson(staged, data, { spaces });
                const discard = await this.journal.snapshot(target, 'replace-file', copy);
                try {
                    await this.fs.rename(staged, target);
                } catch (error) {
                    discard?.();
                    throw error;
                }
                await this.journal.recordDirectoryReplacement(target);
                if (target !== filePath) await verifyWrittenPath(target, this.projectCwd, this.fs);
                await verifyWrittenPath(filePath, this.projectCwd, this.fs);
            } finally {
                await this.fs.remove(stagingDir).catch(() => {});
            }
        });
    }

    async remove(targetPath: string, options: FsRemoveOptions = {}): Promise<void> {
        const resolveTarget = async () => {
            const stat = await lstatIfPresent(this.fs, targetPath);
            if (stat && !stat.isSymbolicLink()) return this.fs.realpath(targetPath);
            return path.join(await resolveRealPath(path.dirname(targetPath), this.fs), path.basename(targetPath));
        };
        await this.mutatePath(targetPath, resolveTarget, async (target, file) => {
            if (path.relative(await this.fs.realpath(this.projectCwd), target) === '') {
                throw new Error('A file transaction cannot remove its project root.');
            }
            const stat = await lstatIfPresent(this.fs, target);
            this.journal.assertReplaceableFile(target, file);
            if (stat?.isDirectory()) {
                await this.journal.removeDirectory(target, options);
                return;
            }
            if (stat) await this.journal.snapshot(target, 'replace-file');
            await this.fs.remove(target, options);
        });
    }

    get filesCommitted(): boolean {
        return this.state === 'committing' || this.state === 'committed';
    }

    async commit(): Promise<void> {
        if (this.activeCommit) return this.activeCommit;
        if (this.state === 'committed') return;
        if (this.state !== 'committing') {
            this.assertActive();
            this.assertReadyToClose();
            this.state = 'committing';
        }
        this.activeCommit = (async () => {
            await this.journal.cleanup();
            await this.releaseProjectLocks();
            this.state = 'committed';
        })();
        try {
            await this.activeCommit;
        } finally {
            this.activeCommit = undefined;
        }
    }

    async rollback(): Promise<string[]> {
        if (this.activeRollback) return this.activeRollback;
        if (this.state === 'rolled-back') return [];
        if (this.state === 'committing' || this.state === 'committed') {
            await this.commit();
            return [];
        }
        this.assertReadyToClose();
        this.state = 'rolling-back';
        this.activeRollback = this.restoreSnapshots();
        try {
            return await this.activeRollback;
        } finally {
            this.activeRollback = undefined;
        }
    }

    private async runMutation(action: () => Promise<void>): Promise<void> {
        this.assertActive();
        this.pendingMutations++;
        try {
            await action();
        } finally {
            this.pendingMutations--;
        }
    }

    private async mutatePath(
        input: string,
        resolveTarget: () => Promise<string>,
        action: (target: string, file?: BigIntStats) => Promise<void>,
    ): Promise<void> {
        await this.runMutation(async () => {
            await assertSafePath(input, this.projectCwd, this.fs);
            await this.acquireProjectLocks(true);
            while (true) {
                const target = await resolveTarget();
                await assertSafePath(target, this.projectCwd, this.fs);
                const stat = await diskFileEntry(this.fs, target);
                const inode = stat && inodeKey(stat);
                // 同名文件尚未创建时也要协调可能的别名。实际读写和快照始终沿用文件系统返回的名称。
                const key = this.journal.pathKey(target);
                const predecessors = [...this.pathOperations].filter(([, entry]) =>
                    pathsOverlap(entry.key, key) || (inode !== undefined && entry.inode === inode),
                ).map(([work]) => work);
                if (predecessors.length) {
                    await Promise.allSettled(predecessors);
                    continue;
                }
                const work = action(target, stat);
                this.pathOperations.set(work, { key, inode });
                try {
                    return await work;
                } finally {
                    this.pathOperations.delete(work);
                }
            }
        });
    }

    private async resolveWriteTarget(filePath: string): Promise<string> {
        const stat = await lstatIfPresent(this.fs, filePath);
        // 对符号链接使用真实目标做快照。悬空链接由 realpath 报错。
        const target = stat
            ? await this.fs.realpath(filePath)
            : path.join(await resolveRealPath(path.dirname(filePath), this.fs), path.basename(filePath));
        await assertSafePath(target, this.projectCwd, this.fs);
        if (stat && !(await this.fs.stat(target)).isFile()) {
            throw new CliError(`Project write target "${filePath}" must be a regular file.`, { code: 'WRITE_FAILED' });
        }
        return target;
    }

    private async restoreSnapshots(): Promise<string[]> {
        const failures = await this.journal.restore();
        if (failures.length === 0) {
            await this.journal.cleanup();
            await this.releaseRootLock();
            await this.removeProjectDirectories();
            await this.releaseWriteScope();
            this.projectLocked = false;
            this.state = 'rolled-back';
        }
        return failures;
    }

    private async removeProjectDirectories(): Promise<void> {
        while (this.createdProjectDirectories.length > 0) {
            await removeEmptyDirectory(this.fs, this.createdProjectDirectories.at(-1)!);
            this.createdProjectDirectories.pop();
        }
    }

    private assertReadyToClose(): void {
        if (this.activeBatch || this.pendingMutations > 0) {
            throw new Error('Complete the current write batch and pending mutations before closing its transaction.');
        }
    }

    private assertActive(): void {
        if (this.state !== 'active') {
            throw new Error('FileTransaction is not active (committing or rolling back); further mutations are not allowed.');
        }
    }
}
