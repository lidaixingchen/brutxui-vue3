import os from 'os';
import path from 'path';
import { acquireFileLock } from 'brutx-shared-vue/fs';
import type { FileSystemAdapter, FsRemoveOptions } from './fs/file-system-adapter.js';
import { DiskFileSystemAdapter } from './fs/disk-fs.js';
import { assertSafePath, verifyWrittenPath } from './security.js';

interface Snapshot {
    existed: boolean;
    backupPath?: string;
}

const PROJECT_WRITE_LOCK_FILE = '.brutx-write.lock';
const adapterProjectWrites = new WeakMap<FileSystemAdapter, Map<string, Promise<void>>>();

function getProjectWrites(fs: FileSystemAdapter): Map<string, Promise<void>> {
    const existing = adapterProjectWrites.get(fs);
    if (existing) return existing;
    const writes = new Map<string, Promise<void>>();
    adapterProjectWrites.set(fs, writes);
    return writes;
}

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
    private projectWriteLock?: Promise<() => void>;

    constructor(
        private readonly fs: FileSystemAdapter = new DiskFileSystemAdapter(),
        private readonly projectCwd: string = process.cwd()
    ) {}

    async lockProjectWrites(signal?: AbortSignal): Promise<void> {
        this.assertActive();
        signal?.throwIfAborted();
        this.projectWriteLock ??= this.acquireProjectWriteLock(signal);
        await this.projectWriteLock;
    }

    private async acquireProjectWriteLock(signal?: AbortSignal): Promise<() => void> {
        if (this.fs instanceof DiskFileSystemAdapter) {
            const cwd = await this.fs.realpath(this.projectCwd);
            const { release } = await acquireFileLock(path.join(cwd, PROJECT_WRITE_LOCK_FILE), 'brutx-vue', signal);
            return release;
        }

        const cwd = await this.fs.realpath(this.projectCwd).catch(() => path.resolve(this.projectCwd));
        const writes = getProjectWrites(this.fs);
        const previous = writes.get(cwd);
        let release!: () => void;
        const current = new Promise<void>(resolve => { release = resolve; });
        writes.set(cwd, current);
        await previous;
        return () => {
            if (writes.get(cwd) === current) writes.delete(cwd);
            release();
        };
    }

    private async releaseProjectWriteLock(): Promise<void> {
        const lock = this.projectWriteLock;
        this.projectWriteLock = undefined;
        const release = await lock?.catch(() => undefined);
        release?.();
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
            if (await this.fs.pathExists(target)) await this.fs.copy(target, staged);
            await this.fs.writeJson(staged, data, options);
            await this.snapshot(target);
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
        this.assertActive();
        this.committed = true;
        this.finished = true;
        try {
            await this.cleanup();
        } finally {
            await this.releaseProjectWriteLock();
        }
    }

    async rollback(): Promise<string[]> {
        if (this.committed || this.finished) {
            return [];
        }

        const failures: string[] = [];
        const entries = Array.from(this.snapshots.entries()).reverse();

        for (const [targetPath, snapshot] of entries) {
            try {
                if (snapshot.existed && snapshot.backupPath) {
                    // 先移除目标再复制备份：fs.copy 是合并语义，直接复制会残留事务期间新增的文件
                    await this.fs.remove(targetPath);
                    await this.fs.copy(snapshot.backupPath, targetPath);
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
            this.finished = true;
            this.rollbackFailed = false;
            await this.releaseProjectWriteLock();
        } else {
            this.rollbackFailed = true;
        }
        return failures;
    }

    private async snapshot(targetPath: string): Promise<void> {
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
            const backupPath = path.join(tempDir, String(counter));
            try {
                await this.fs.copy(resolvedPath, backupPath);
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
            this.snapshots.set(resolvedPath, { existed: true, backupPath });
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
        const resolvedDir = path.resolve(dirPath);
        const missingAncestors: string[] = [];
        let current = resolvedDir;
        const root = path.parse(current).root;

        while (current !== root && !(await this.fs.pathExists(current))) {
            missingAncestors.unshift(current);
            current = path.dirname(current);
        }
        for (const dir of missingAncestors) {
            await this.snapshot(dir);
        }
    }

    private assertActive(): void {
        if (this.finished || this.rollbackFailed) {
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
