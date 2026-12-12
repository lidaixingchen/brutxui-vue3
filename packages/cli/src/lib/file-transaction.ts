import { constants as fsConstants, promises as nativeFs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { acquireAdapterFileLock, acquireFileLock, hasFileLock, type FileSystemAdapter as SharedFileSystemAdapter } from 'brutx-shared-vue/fs';
import type { FileStat, FileSystemAdapter, FsRemoveOptions } from './fs/file-system-adapter.js';
import { DiskFileSystemAdapter } from './fs/disk-fs.js';
import { copyFileWithMetadata } from './fs/file-metadata.js';
import { assertSafePath, resolveRealPath, verifyWrittenPath } from './security.js';
import { hasOverlappingProjectWrite, pathsOverlap, ProjectWriteScope, ProjectWriteScopeConflict } from './project-write-scope.js';
import { CliError } from './error.js';

type CopyFile = (source: string, destination: string) => Promise<void>;
type Release = () => void | Promise<void>;
type TransactionState = 'active' | 'committing' | 'rolling-back' | 'committed' | 'rolled-back';

interface Backup {
    kind: 'backup';
    path: string;
    restore: 'in-place' | 'replace-file' | 'replace-directory';
    copyFile?: CopyFile;
}

type Snapshot = Backup | { kind: 'new-file' | 'new-directory' };

const PROJECT_WRITE_LOCK_FILE = '.brutx-write.lock';
const PROJECT_LOCK_RETRY_MS = 100;
const PROJECT_LOCK_TIMEOUT_MS = 30_000;
const ROOT_LOCK_RELEASE_RETRIES = 2;

export class FileTransaction {
    private readonly snapshots = new Map<string, Snapshot>();
    private readonly snapshottedInodes = new Set<string>();
    private readonly createdDirectories = new Set<string>();
    private readonly detachedDirectories = new Set<string>();
    private readonly directoryReplacementFiles = new Map<string, string>();
    private readonly createdProjectDirectories: string[] = [];
    private tempDir?: string;
    private tempDirCreation?: Promise<string>;
    private snapshotCounter = 0;
    private state: TransactionState = 'active';
    private readonly pathOperations = new Map<Promise<void>, { target: string; inode?: string }>();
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
                        const missing = await this.findMissingDirectories(cwd);
                        await assertSafePath(cwd, this.projectCwd, this.fs);
                        this.createdProjectDirectories.push(...missing);
                        await this.fs.ensureDir(cwd);
                    }
                    return this.fs.realpath(this.projectCwd);
                });
                this.rootRelease = await this.lockProjectRoot(project, signal);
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
        await this.mutatePath(dirPath, () => resolveRealPath(dirPath, this.fs), target => this.ensureDirectories(target));
    }

    async writeFile(filePath: string, content: string): Promise<void> {
        await this.writeInPlace(filePath, target => this.fs.writeFile(target, content, 'utf-8'));
    }

    async writeJson(filePath: string, data: unknown, options: { spaces?: number } = {}): Promise<void> {
        await this.writeInPlace(filePath, target => this.fs.writeJson(target, data, options));
    }

    private async writeInPlace(filePath: string, write: (target: string) => Promise<void>): Promise<void> {
        await this.mutatePath(filePath, () => this.resolveWriteTarget(filePath), async (target, inode) => {
            if (this.fs instanceof DiskFileSystemAdapter) {
                await nativeFs.access(target, fsConstants.W_OK).catch((error: unknown) => {
                    if (!matchesFileError(error, 'ENOENT')) throw error;
                });
            }
            await this.ensureDirectories(path.dirname(target));
            await this.snapshot(target, 'in-place', undefined, inode);
            await write(target);
            await this.recordDirectoryReplacement(target);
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
        await this.mutatePath(filePath, () => this.resolveWriteTarget(filePath), async target => {
            await this.ensureDirectories(path.dirname(target));
            const stagingDir = await this.fs.mkdtemp(path.join(path.dirname(target), '.brutx-json-'));
            const staged = path.join(stagingDir, path.basename(target));
            try {
                const stat = await this.lstat(target);
                await this.assertReplaceableFile(target, stat);
                const copy = copyFile ?? this.fileCopier(stat);
                if (stat) await this.copyEntry(target, staged, copy);
                await this.fs.writeJson(staged, data, { spaces });
                const alreadyTracked = this.snapshots.has(target);
                await this.snapshot(target, 'replace-file', copy);
                try {
                    await this.fs.rename(staged, target);
                } catch (error) {
                    if (!alreadyTracked) this.snapshots.delete(target);
                    throw error;
                }
                this.markReplaced(target);
                await this.recordDirectoryReplacement(target);
                if (target !== filePath) await verifyWrittenPath(target, this.projectCwd, this.fs);
                await verifyWrittenPath(filePath, this.projectCwd, this.fs);
            } finally {
                await this.fs.remove(stagingDir).catch(() => {});
            }
        });
    }

    async remove(targetPath: string, options: FsRemoveOptions = {}): Promise<void> {
        const resolveTarget = async () => path.join(
            await resolveRealPath(path.dirname(targetPath), this.fs),
            path.basename(targetPath),
        );
        await this.mutatePath(targetPath, resolveTarget, async target => {
            if (path.relative(await this.fs.realpath(this.projectCwd), target) === '') {
                throw new Error('A file transaction cannot remove its project root.');
            }
            const stat = await this.lstat(target);
            await this.assertReplaceableFile(target, stat);
            if (stat?.isDirectory()) {
                await this.removeDirectory(target, options);
                return;
            }
            if (stat) await this.snapshot(target, 'replace-file');
            await this.fs.remove(target, options);
            this.markReplaced(target);
        });
    }

    private async removeDirectory(target: string, options: FsRemoveOptions): Promise<void> {
        if (options.recursive === false && (await this.fs.readdir(target)).length > 0) {
            throw Object.assign(new Error(`Directory is not empty: "${target}".`), { code: 'ENOTEMPTY' });
        }
        if (!(this.fs instanceof DiskFileSystemAdapter) || this.snapshots.has(target)) {
            const tracked = this.snapshots.has(target);
            await this.snapshot(target, 'replace-directory');
            try {
                await this.fs.remove(target, options);
            } catch (error) {
                if (!tracked && matchesFileError(error, 'ENOTEMPTY')) this.snapshots.delete(target);
                throw error;
            }
            return;
        }

        // 同文件系统内转移目录，保留目录项、ACL 和已有硬链接。
        const stagingParent = await this.directoryStagingParent(target);
        const stagingDir = await this.fs.mkdtemp(path.join(stagingParent, '.brutx-removed-'));
        const backup = path.join(stagingDir, path.basename(target));
        this.detachedDirectories.add(stagingDir);
        try {
            await this.fs.rename(target, backup);
        } catch (error) {
            if (options.force !== false && matchesFileError(error, 'ENOENT')) return;
            throw error;
        }
        this.snapshots.set(target, { kind: 'backup', path: backup, restore: 'replace-directory' });
        if (options.recursive === false && (await this.fs.readdir(backup)).length > 0) {
            throw Object.assign(new Error(`Directory is not empty: "${target}".`), { code: 'ENOTEMPTY' });
        }
    }

    private async directoryStagingParent(target: string): Promise<string> {
        const root = await this.fs.realpath(this.projectCwd);
        let parent = path.dirname(target);
        const { dev } = await nativeFs.stat(parent);
        while (path.relative(parent, root) !== '') {
            const ancestor = path.dirname(parent);
            if ((await nativeFs.stat(ancestor)).dev !== dev) break;
            parent = ancestor;
        }
        return parent;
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
            await this.cleanup();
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
        action: (target: string, inode?: string) => Promise<void>,
    ): Promise<void> {
        await this.runMutation(async () => {
            await assertSafePath(input, this.projectCwd, this.fs);
            await this.acquireProjectLocks(true);
            const target = await resolveTarget();
            await assertSafePath(target, this.projectCwd, this.fs);
            const inode = await this.linkedFileIdentity(target);
            const predecessors = [...this.pathOperations].filter(([, entry]) =>
                pathsOverlap(entry.target, target) || (inode !== undefined && entry.inode === inode),
            ).map(([work]) => work);
            const work = Promise.allSettled(predecessors).then(() => action(target, inode));
            this.pathOperations.set(work, { target, inode });
            try {
                await work;
            } finally {
                this.pathOperations.delete(work);
            }
        });
    }

    private async resolveWriteTarget(filePath: string): Promise<string> {
        const stat = await this.lstat(filePath);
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

    private async assertReplaceableFile(target: string, stat?: FileStat): Promise<void> {
        if (stat?.isFile() && this.fs instanceof DiskFileSystemAdapter && (await nativeFs.lstat(target)).nlink > 1) {
            throw new CliError(`Cannot replace or remove hard-linked file "${target}" in a transaction.`, { code: 'WRITE_FAILED' });
        }
    }

    private async lstat(target: string): Promise<FileStat | undefined> {
        return this.fs.lstat(target).catch((error: unknown) => {
            if (!matchesFileError(error, 'ENOENT')) throw error;
            return undefined;
        });
    }

    private async linkedFileIdentity(target: string): Promise<string | undefined> {
        if (!(this.fs instanceof DiskFileSystemAdapter)) return undefined;
        const stat = await nativeFs.lstat(target, { bigint: true }).catch((error: unknown) => {
            if (!matchesFileError(error, 'ENOENT')) throw error;
            return undefined;
        });
        if (stat?.isFile() && stat.nlink > 1n) return `${stat.dev}:${stat.ino}`;
    }

    private async snapshot(target: string, restore: Backup['restore'], copyFile?: CopyFile, inode?: string): Promise<void> {
        if (this.snapshots.has(target)) return;
        if (inode && this.snapshottedInodes.has(inode)) return;
        const stat = await this.lstat(target);
        if (!stat) {
            this.snapshots.set(target, { kind: 'new-file' });
            return;
        }
        const tempDir = await this.getTempDir();
        const entry = path.join(tempDir, String(++this.snapshotCounter));
        const backupPath = path.join(entry, path.basename(target));
        const copy = copyFile ?? this.fileCopier(stat);
        await this.fs.ensureDir(entry);
        await this.copyEntry(target, backupPath, copy);
        this.snapshots.set(target, { kind: 'backup', path: backupPath, restore, copyFile: copy });
        if (inode) this.snapshottedInodes.add(inode);
    }

    private markReplaced(target: string): void {
        const snapshot = this.snapshots.get(target);
        if (snapshot?.kind === 'backup' && snapshot.restore === 'in-place') snapshot.restore = 'replace-file';
    }

    private async recordDirectoryReplacement(target: string): Promise<void> {
        const previous = this.snapshots.get(target);
        if (previous?.kind === 'backup' && previous.restore === 'replace-directory') {
            this.directoryReplacementFiles.set(target, await this.fs.readFile(target, 'utf-8'));
        }
    }

    private fileCopier(stat?: FileStat): CopyFile | undefined {
        return stat?.isFile() && this.fs instanceof DiskFileSystemAdapter ? copyFileWithMetadata : undefined;
    }

    private async copyEntry(source: string, destination: string, copyFile?: CopyFile): Promise<void> {
        if (copyFile) await copyFile(source, destination);
        else await (this.fs as SharedFileSystemAdapter).copy(source, destination, { verbatimSymlinks: true });
    }

    private async restoreSnapshots(): Promise<string[]> {
        const failures: string[] = [];
        const unresolved = new Set<string>();
        for (const [target, snapshot] of [...this.snapshots].reverse()) {
            // 目录和其后代的快照有顺序依赖，独立路径可以继续恢复。
            if ([...unresolved].some(pendingPath => pathsOverlap(pendingPath, target))) {
                unresolved.add(target);
                continue;
            }
            try {
                await assertSafePath(target, this.projectCwd, this.fs);
                await this.restoreSnapshot(target, snapshot);
                this.snapshots.delete(target);
            } catch {
                failures.push(target);
                unresolved.add(target);
            }
        }
        if (failures.length === 0) {
            await this.cleanup();
            await this.releaseRootLock();
            await this.removeProjectDirectories();
            await this.releaseWriteScope();
            this.projectLocked = false;
            this.state = 'rolled-back';
        }
        return failures;
    }

    private async restoreSnapshot(target: string, snapshot: Snapshot): Promise<void> {
        if (snapshot.kind !== 'backup') {
            if (snapshot.kind === 'new-directory') await this.removeEmptyDirectory(target);
            else await this.fs.remove(target, { recursive: false });
            return;
        }
        if (snapshot.restore === 'replace-directory') {
            await this.restoreDirectory(snapshot.path, target);
            return;
        }
        if (snapshot.restore === 'in-place' && (await this.lstat(target))?.isFile()) {
            // 恢复原文件的字节，保留 ACL、扩展属性和硬链接共享的 inode。
            if (this.fs instanceof DiskFileSystemAdapter) {
                await this.fs.writeFile(target, await nativeFs.readFile(snapshot.path));
            } else {
                await this.copyEntry(snapshot.path, target);
            }
            return;
        }

        await this.fs.ensureDir(path.dirname(target));
        const stagingDir = await this.fs.mkdtemp(path.join(path.dirname(target), '.brutx-restore-'));
        const staged = path.join(stagingDir, path.basename(target));
        try {
            await this.copyEntry(snapshot.path, staged, snapshot.copyFile);
            if (this.createdDirectories.has(target) && (await this.lstat(target))?.isDirectory()) {
                await this.fs.remove(target, { recursive: false });
            }
            await this.fs.rename(staged, target);
        } finally {
            await this.fs.remove(stagingDir).catch(() => {});
        }
    }

    private async restoreDirectory(backup: string, target: string): Promise<void> {
        const current = await this.lstat(target);
        if (current?.isFile() && this.directoryReplacementFiles.has(target)
            && this.directoryReplacementFiles.get(target) === await this.fs.readFile(target, 'utf-8')) {
            await this.fs.remove(target, { recursive: false });
            await this.fs.rename(backup, target);
            return;
        }
        if (!current) {
            await this.fs.ensureDir(path.dirname(target));
            await this.fs.rename(backup, target);
            return;
        }
        if (!current.isDirectory()) throw new Error(`Directory restore conflicts with "${target}".`);
        if (this.createdDirectories.has(target) && (await this.fs.readdir(target)).length === 0) {
            await this.fs.remove(target, { recursive: false });
            await this.fs.rename(backup, target);
            return;
        }
        for (const entry of await this.fs.readdir(backup, { withFileTypes: true })) {
            const source = path.join(backup, entry.name);
            const destination = path.join(target, entry.name);
            const local = await this.lstat(destination);
            if (!local) {
                await this.fs.rename(source, destination);
            } else if (entry.isDirectory() && local.isDirectory()) {
                await this.restoreDirectory(source, destination);
            } else if (this.fs instanceof DiskFileSystemAdapter || !entry.isFile() || !local.isFile()
                || await this.fs.readFile(source, 'latin1') !== await this.fs.readFile(destination, 'latin1')) {
                throw new Error(`Directory restore conflicts with "${destination}".`);
            }
        }
        if (this.createdDirectories.has(target) && this.fs instanceof DiskFileSystemAdapter) {
            await nativeFs.chmod(target, (await nativeFs.stat(backup)).mode);
        }
    }

    private async ensureDirectories(dirPath: string): Promise<void> {
        for (const dir of await this.findMissingDirectories(dirPath)) {
            this.createdDirectories.add(dir);
            if (!this.snapshots.has(dir)) this.snapshots.set(dir, { kind: 'new-directory' });
        }
        await this.fs.ensureDir(dirPath);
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

    private async cleanup(): Promise<void> {
        if (this.tempDir) {
            await this.fs.remove(this.tempDir);
            this.tempDir = undefined;
        }
        for (const stagingDir of this.detachedDirectories) {
            await this.fs.remove(stagingDir);
            this.detachedDirectories.delete(stagingDir);
        }
        this.snapshots.clear();
        this.snapshottedInodes.clear();
        this.createdDirectories.clear();
        this.directoryReplacementFiles.clear();
    }

    private async getTempDir(): Promise<string> {
        if (this.tempDir) return this.tempDir;
        this.tempDirCreation ??= this.fs.mkdtemp(path.join(os.tmpdir(), 'brutx-tx-')).then(dir => {
            this.tempDir = dir;
            return dir;
        }).finally(() => {
            this.tempDirCreation = undefined;
        });
        return this.tempDirCreation;
    }
}

function matchesFileError(error: unknown, code: string): boolean {
    return error instanceof Error && ('code' in error ? error.code === code : error.message.startsWith(code + ':'));
}
