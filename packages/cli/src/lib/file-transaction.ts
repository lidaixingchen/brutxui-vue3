import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { acquireAdapterFileLock, acquireFileLock, hasFileLock } from 'brutx-shared-vue/fs';
import type { FileStat, FileSystemAdapter, FsRemoveOptions } from './fs/file-system-adapter.js';
import { DiskFileSystemAdapter } from './fs/disk-fs.js';
import { assertSafePath, resolveRealPath, verifyWrittenPath } from './security.js';
import { hasOverlappingProjectWrite, ProjectWriteScope, ProjectWriteScopeConflict } from './project-write-scope.js';

type Release = () => void | Promise<void>;

interface Snapshot {
    existed: boolean;
    backupPath?: string;
    copyFile?: (source: string, destination: string) => Promise<void>;
}

const PROJECT_WRITE_LOCK_FILE = '.brutx-write.lock';
const PROJECT_LOCK_RETRY_MS = 100;
const PROJECT_LOCK_TIMEOUT_MS = 30_000;

export class FileTransaction {
    private snapshots = new Map<string, Snapshot>();
    private inFlightSnapshots = new Map<string, Promise<void>>();
    private tempDir: string | null = null;
    private tempDirPromise: Promise<string> | null = null;
    private snapshotCounter = 0;
    private committed = false;
    /** commit/rollback 完成后置真，之后的一切写操作抛错，避免产生"半提交"变更 */
    private finished = false;
    /** rollback 存在失败项时置真，禁止 commit/写操作固化未回滚完成的变更 */
    private rollbackFailed = false;
    private activeRollback?: Promise<string[]>;
    private activeCommit?: Promise<void>;
    private activeBatch?: symbol;
    private readonly createdProjectDirectories: string[] = [];
    private projectLocked = false;
    private acquiringProjectLocks?: Promise<void>;
    private rootRelease?: Release;
    private writeScope?: ProjectWriteScope;

    constructor(
        private readonly fs: FileSystemAdapter = new DiskFileSystemAdapter(),
        private readonly projectCwd: string = process.cwd()
    ) {}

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
        this.assertActive();
        await this.acquireProjectLocks(false, signal);
    }

    async hasProjectWriteLock(): Promise<boolean> {
        const cwd = await resolveRealPath(this.projectCwd, this.fs);
        return await hasFileLock(this.fs, path.join(cwd, PROJECT_WRITE_LOCK_FILE))
            || await hasOverlappingProjectWrite(this.fs, cwd);
    }

    async prepareProjectWrites(): Promise<void> {
        this.assertActive();
        await this.acquireProjectLocks(true);
    }

    private async acquireProjectLocks(createProjectDirectory: boolean, signal?: AbortSignal): Promise<void> {
        signal?.throwIfAborted();
        if (this.projectLocked) return;
        this.acquiringProjectLocks ??= this.lockProjectScope(createProjectDirectory, signal).finally(() => {
            this.acquiringProjectLocks = undefined;
        });
        await this.acquiringProjectLocks;
    }

    private async lockProjectScope(createProjectDirectory: boolean, signal?: AbortSignal): Promise<void> {
        const deadline = Date.now() + PROJECT_LOCK_TIMEOUT_MS;
        while (true) {
            signal?.throwIfAborted();
            const cwd = await resolveRealPath(this.projectCwd, this.fs);
            try {
                await this.releaseProjectLocks();
                if (createProjectDirectory && !await this.fs.pathExists(cwd)) {
                    await this.claimProjectScope(cwd, signal, async () => {
                        const missing = await this.findMissingDirectories(cwd);
                        await assertSafePath(cwd, this.projectCwd, this.fs);
                        this.createdProjectDirectories.push(...missing);
                        await this.fs.ensureDir(cwd);
                        return this.fs.realpath(cwd);
                    });
                    this.rootRelease = await this.lockProjectRoot(await this.fs.realpath(cwd), signal);
                } else {
                    this.rootRelease = await this.lockProjectRoot(await this.fs.realpath(this.projectCwd), signal);
                    await this.claimProjectScope(cwd, signal);
                }
                this.projectLocked = true;
                return;
            } catch (error) {
                // 初始化失败时仍持有范围登记或登记表锁，先清理本次创建的空目录。
                await this.removeProjectDirectories();
                await this.releaseProjectLocks();
                const remaining = deadline - Date.now();
                // 首次初始化在项目目录出现前登记范围。同目录的第二个写入方等待初始化完成。
                const sameProject = error instanceof ProjectWriteScopeConflict && error.sameProject;
                const missingProject = createProjectDirectory && matchesFileError(error, 'ENOENT') && !await this.fs.pathExists(cwd);
                if (remaining <= 0 || (!sameProject && !missingProject)) throw error;
                await delay(Math.min(PROJECT_LOCK_RETRY_MS, remaining), undefined, { signal });
            }
        }
    }

    private async claimProjectScope(cwd: string, signal?: AbortSignal, prepare?: () => Promise<string>): Promise<void> {
        this.writeScope = new ProjectWriteScope(this.fs);
        await this.writeScope.acquire(cwd, signal, prepare);
    }

    private async lockProjectRoot(cwd: string, signal?: AbortSignal): Promise<Release> {
        const lockPath = path.join(cwd, PROJECT_WRITE_LOCK_FILE);
        if (this.fs instanceof DiskFileSystemAdapter) {
            const { release } = await acquireFileLock(lockPath, 'brutx-vue', signal);
            return release;
        }
        return acquireAdapterFileLock(this.fs, lockPath, 'brutx-vue', signal);
    }

    private async releaseProjectLocks(): Promise<void> {
        await this.releaseWriteScope();
        await this.releaseRootLock();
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
        this.assertActive();
        await assertSafePath(dirPath, this.projectCwd, this.fs);
        await this.snapshotMissingAncestors(dirPath);
        await this.fs.ensureDir(dirPath);
    }

    async writeFile(filePath: string, content: string): Promise<void> {
        this.assertActive();
        await assertSafePath(filePath, this.projectCwd, this.fs);

        const parentDir = path.dirname(filePath);
        await this.snapshotMissingAncestors(parentDir);
        await this.snapshot(filePath);
        await this.fs.ensureDir(parentDir);
        await this.fs.writeFile(filePath, content, 'utf-8');
        await verifyWrittenPath(filePath, this.projectCwd, this.fs);
    }

    async writeJson(filePath: string, data: unknown, options: { spaces?: number } = {}): Promise<void> {
        this.assertActive();
        await assertSafePath(filePath, this.projectCwd, this.fs);

        const parentDir = path.dirname(filePath);
        await this.snapshotMissingAncestors(parentDir);
        await this.snapshot(filePath);
        await this.fs.ensureDir(parentDir);
        await this.fs.writeJson(filePath, data, options);
        await verifyWrittenPath(filePath, this.projectCwd, this.fs);
    }

    async writeJsonAtomically(filePath: string, data: unknown, options: { spaces?: number } = {}): Promise<void> {
        await this.replaceJson(filePath, data, options.spaces);
    }

    async writeJsonWithMetadata(filePath: string, data: unknown, spaces: number, copyFile: NonNullable<Snapshot['copyFile']>): Promise<void> {
        await this.replaceJson(filePath, data, spaces, copyFile);
    }

    private async replaceJson(
        filePath: string,
        data: unknown,
        spaces?: number,
        copyFile?: Snapshot['copyFile'],
    ): Promise<void> {
        this.assertActive();
        await assertSafePath(filePath, this.projectCwd, this.fs);

        const target = await this.fs.pathExists(filePath) ? await this.fs.realpath(filePath) : path.resolve(filePath);
        await assertSafePath(target, this.projectCwd, this.fs);
        const parentDir = path.dirname(target);
        await this.snapshotMissingAncestors(parentDir);
        await this.fs.ensureDir(parentDir);

        const stagingDir = await this.fs.mkdtemp(path.join(parentDir, '.brutx-json-'));
        const staged = path.join(stagingDir, path.basename(target));
        const alreadyTracked = this.snapshots.has(target);
        try {
            // 写完同目录树中的临时文件再发布，使读者在任何时点都能打开完整清单。
            if (await this.fs.pathExists(target)) {
                if (copyFile) await copyFile(target, staged);
                else await this.fs.copy(target, staged);
            }
            await this.fs.writeJson(staged, data, { spaces });
            await this.snapshot(target, copyFile);
            try {
                await this.fs.rename(staged, target);
            } catch (error) {
                if (!alreadyTracked) this.snapshots.delete(target);
                throw error;
            }
            await verifyWrittenPath(filePath, this.projectCwd, this.fs);
        } finally {
            await this.fs.remove(stagingDir).catch(() => {});
        }
    }

    async remove(targetPath: string, options: FsRemoveOptions = {}): Promise<void> {
        this.assertActive();
        await assertSafePath(targetPath, this.projectCwd, this.fs);
        await this.snapshot(targetPath);
        await this.fs.remove(targetPath, options);
    }

    async commit(): Promise<void> {
        if (this.activeCommit) return this.activeCommit;
        if (!this.committed) this.assertActive();
        if (this.activeBatch) throw new Error('Complete the current write batch before closing its transaction.');
        this.committed = true;
        this.activeCommit = Promise.resolve().then(async () => {
            await this.cleanup();
            await this.releaseProjectLocks();
            this.finished = true;
        });
        try {
            await this.activeCommit;
        } finally {
            this.activeCommit = undefined;
        }
    }

    async rollback(): Promise<string[]> {
        if (this.activeRollback) return this.activeRollback;
        if (this.finished) return [];
        if (this.committed) {
            await this.commit();
            return [];
        }
        if (this.activeBatch) throw new Error('Complete the current write batch before closing its transaction.');

        this.activeRollback = Promise.resolve().then(() => this.restoreSnapshots());
        try {
            return await this.activeRollback;
        } finally {
            this.activeRollback = undefined;
        }
    }

    private async restoreSnapshots(): Promise<string[]> {
        const failures: string[] = [];
        const entries = Array.from(this.snapshots.entries()).reverse();

        for (const [targetPath, snapshot] of entries) {
            try {
                if (snapshot.existed && snapshot.backupPath) {
                    // 先移除目标再复制备份：fs.copy 是合并语义，直接复制会残留事务期间新增的文件
                    await this.fs.remove(targetPath);
                    if (snapshot.copyFile) await snapshot.copyFile(snapshot.backupPath, targetPath);
                    else await this.fs.copy(snapshot.backupPath, targetPath);
                } else {
                    await this.fs.remove(targetPath);
                }
            } catch {
                failures.push(targetPath);
            }
        }

        // 全部回滚成功才清理备份并标记完成；存在失败时保留临时备份便于重试
        if (failures.length === 0) {
            await this.cleanup();
            this.rollbackFailed = false;
            await this.releaseRootLock();
            await this.removeProjectDirectories();
            await this.releaseWriteScope();
            this.projectLocked = false;
            this.finished = true;
        } else {
            this.rollbackFailed = true;
        }
        return failures;
    }

    private async snapshot(targetPath: string, copyFile?: Snapshot['copyFile']): Promise<void> {
        const resolvedPath = path.resolve(targetPath);
        if (this.snapshots.has(resolvedPath)) {
            return;
        }

        const inFlight = this.inFlightSnapshots.get(resolvedPath);
        if (inFlight) {
            return inFlight;
        }

        const task = (async () => {
            const existed = await this.fs.pathExists(resolvedPath);
            if (!existed) {
                this.snapshots.set(resolvedPath, { existed: false });
                return;
            }

            const tempDir = await this.getTempDir();
            const counter = ++this.snapshotCounter;
            const backupEntry = path.join(tempDir, String(counter));
            const backupPath = copyFile ? path.join(backupEntry, path.basename(resolvedPath)) : backupEntry;
            try {
                if (copyFile) {
                    await this.fs.ensureDir(backupEntry);
                    await copyFile(resolvedPath, backupPath);
                } else {
                    await this.fs.copy(resolvedPath, backupPath);
                }
            } catch (error) {
                if (Array.from(this.snapshots.values()).every((snap) => !snap.backupPath)) {
                    try {
                        await this.fs.remove(tempDir);
                        this.tempDir = null;
                        this.tempDirPromise = null;
                    } catch {
                        // 移除失败时保留 tempDir 引用
                    }
                }
                throw error;
            }
            this.snapshots.set(resolvedPath, { existed: true, backupPath, copyFile });
        })();

        this.inFlightSnapshots.set(resolvedPath, task);
        try {
            await task;
        } finally {
            this.inFlightSnapshots.delete(resolvedPath);
        }
    }

    /**
     * 对 dirPath 及其缺失的祖先目录逐一快照，保证回滚时整条新建目录链可清理。
     */
    private async snapshotMissingAncestors(dirPath: string): Promise<void> {
        for (const dir of await this.findMissingDirectories(dirPath)) await this.snapshot(dir);
    }

    private async lstat(target: string): Promise<FileStat | undefined> {
        return this.fs.lstat(target).catch((error: unknown) => {
            if (!matchesFileError(error, 'ENOENT')) throw error;
            return undefined;
        });
    }

    private async findMissingDirectories(dirPath: string): Promise<string[]> {
        const missing: string[] = [];
        let current = path.resolve(dirPath);
        const root = path.parse(current).root;
        while (current !== root && !(await this.fs.pathExists(current))) {
            missing.unshift(current);
            current = path.dirname(current);
        }
        return missing;
    }

    private async removeEmptyDirectory(dir: string): Promise<void> {
        if (!(await this.lstat(dir))?.isDirectory()) return;
        await this.fs.remove(dir, { recursive: false }).catch((error: unknown) => {
            if (!matchesFileError(error, 'ENOENT') && !matchesFileError(error, 'ENOTEMPTY') && !matchesFileError(error, 'EEXIST')) throw error;
        });
    }

    private async removeProjectDirectories(): Promise<void> {
        while (this.createdProjectDirectories.length > 0) {
            await this.removeEmptyDirectory(this.createdProjectDirectories.at(-1)!);
            this.createdProjectDirectories.pop();
        }
    }

    private assertActive(): void {
        if (this.finished || this.committed || this.rollbackFailed || this.activeRollback) {
            throw new Error('FileTransaction is not active (committed, rolled back, or failed to roll back); further mutations are not allowed');
        }
    }

    private async getTempDir(): Promise<string> {
        if (this.tempDir) {
            return this.tempDir;
        }
        if (!this.tempDirPromise) {
            this.tempDirPromise = (async () => {
                const dir = await this.fs.mkdtemp(path.join(os.tmpdir(), 'brutx-tx-'));
                this.tempDir = dir;
                return dir;
            })();
        }
        return this.tempDirPromise;
    }

    private async cleanup(): Promise<void> {
        if (this.tempDir) {
            await this.fs.remove(this.tempDir).catch(() => {});
            this.tempDir = null;
            this.tempDirPromise = null;
        }
        this.snapshots.clear();
        this.inFlightSnapshots.clear();
    }
}

function matchesFileError(error: unknown, code: string): boolean {
    return error instanceof Error && ('code' in error ? error.code === code : error.message.startsWith(code + ':'));
}
