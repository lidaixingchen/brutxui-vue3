import { promises as nativeFs, type BigIntStats } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FileSystemAdapter as SharedFileSystemAdapter } from 'brutx-shared-vue/fs';
import { isInsideDir } from 'brutx-shared-vue/path';
import { DiskFileSystemAdapter } from './fs/disk-fs.js';
import { diskFileEntry, findMissingDirectories, inodeKey, lstatIfPresent, matchesFileError, removeEmptyDirectory } from './fs/file-entry.js';
import { copyFileWithMetadata, restoreFileInPlace, type FileTimes } from './fs/file-metadata.js';
import type { FileStat, FileSystemAdapter, FsRemoveOptions } from './fs/file-system-adapter.js';
import { pathsOverlap } from './project-write-scope.js';
import { assertSafePath } from './security.js';
import { CliError } from './error.js';
import { filePathKeyForDirectory, type FilePathKey } from './fs/write-target.js';

export type CopyFile = (source: string, destination: string) => Promise<void>;

interface Backup {
    kind: 'backup';
    path: string;
    restore: 'in-place' | 'replace-file' | 'replace-directory';
    copyFile?: CopyFile;
    replacementBytes?: string;
    times?: FileTimes;
    linked?: { inode: string; aliases: Set<string> };
}

type Snapshot = Backup | { kind: 'new-file' | 'new-directory' };

interface JournalEntry {
    target: string;
    key: string;
    snapshot: Snapshot;
}

export class FileTransactionJournal {
    private readonly pending = new Set<JournalEntry>();
    private readonly current = new Map<string, JournalEntry>();
    private readonly linkedFiles = new Map<string, JournalEntry>();
    private readonly createdDirectories = new Set<string>();
    private readonly detachedDirectories = new Set<string>();
    private tempDir?: string;
    private tempDirCreation?: Promise<string>;
    private snapshotCounter = 0;
    private fileKey: FilePathKey = target => target;

    constructor(private readonly fs: FileSystemAdapter, private readonly projectCwd: string) {}

    async prepare(project: string): Promise<void> {
        this.fileKey = await filePathKeyForDirectory(project, this.fs);
    }

    pathKey(target: string): string {
        return this.fileKey(target);
    }

    private append(target: string, snapshot: Snapshot): JournalEntry {
        const entry = { target, snapshot, key: this.fileKey(target) };
        this.pending.add(entry);
        this.current.set(entry.key, entry);
        return entry;
    }

    private recordDirectoryMove(target: string, backup: Backup): void {
        // 移走的整棵树仍要按原顺序撤销。该路径重建后的子项有各自的初始状态。
        const key = this.fileKey(target);
        for (const file of this.current.keys()) {
            if (isInsideDir(key, file)) this.current.delete(file);
        }
        this.append(target, backup);
    }

    async ensureDirectories(dirPath: string): Promise<void> {
        for (const dir of await findMissingDirectories(this.fs, dirPath)) {
            const key = this.fileKey(dir);
            this.createdDirectories.add(key);
            if (!this.current.has(key)) this.append(dir, { kind: 'new-directory' });
        }
        await this.fs.ensureDir(dirPath);
    }

    async removeDirectory(target: string, options: FsRemoveOptions): Promise<void> {
        if (options.recursive === false && (await this.fs.readdir(target)).length > 0) {
            throw Object.assign(new Error(`Directory is not empty: "${target}".`), { code: 'ENOTEMPTY' });
        }
        if (!(this.fs instanceof DiskFileSystemAdapter)) {
            const backup = await this.createBackup(target, 'replace-directory');
            try {
                await this.fs.remove(target, options);
            } catch (error) {
                if (!matchesFileError(error, 'ENOTEMPTY')) this.recordDirectoryMove(target, backup);
                throw error;
            }
            this.recordDirectoryMove(target, backup);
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
        this.recordDirectoryMove(target, { kind: 'backup', path: backup, restore: 'replace-directory' });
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

    assertReplaceableFile(target: string, file?: BigIntStats): void {
        if (!file) return;
        const snapshot = this.linkedFiles.get(inodeKey(file))?.snapshot;
        // 另一个名字可能已被移除，回滚仍需通过存活的名字写回原 inode。
        if (snapshot?.kind === 'backup') snapshot.linked?.aliases.add(target);
        if (file.nlink > 1n || snapshot) {
            throw new CliError(`Cannot replace or remove hard-linked file "${target}" in a transaction.`, { code: 'WRITE_FAILED' });
        }
    }

    async snapshot(target: string, restore: 'in-place' | 'replace-file', copyFile?: CopyFile, file?: BigIntStats): Promise<(() => void) | undefined> {
        const key = this.fileKey(target);
        const previous = this.current.get(key);
        const identity = previous?.snapshot.kind === 'backup' ? previous.snapshot.linked : undefined;
        if (identity) {
            const current = file ?? await diskFileEntry(this.fs, target);
            if (!current || inodeKey(current) !== identity.inode) {
                throw new CliError(`The hard-linked file at "${target}" changed during the transaction.`, { code: 'ACTION_CONFLICT' });
            }
        }
        const inode = file && inodeKey(file);
        const linked = inode && this.linkedFiles.get(inode);
        if (linked && linked.snapshot.kind === 'backup') {
            linked.snapshot.linked?.aliases.add(target);
            this.current.set(key, linked);
            return;
        }
        // 原地写入只需备份字节。替换目录项之前还需保存当时的权限和扩展属性。
        if (previous && !(restore === 'replace-file' && previous.snapshot.kind === 'backup' && previous.snapshot.restore === 'in-place')) return;
        const stat = await lstatIfPresent(this.fs, target);
        const copy = restore === 'replace-file' ? copyFile ?? this.fileCopier(stat) : undefined;
        const snapshot = stat ? await this.createBackup(target, restore, copy) : { kind: 'new-file' } as const;
        const entry = this.append(target, snapshot);
        if (file && snapshot.kind === 'backup') {
            snapshot.times = { atime: file.atime, mtime: file.mtime };
        }
        if (file && file.nlink > 1n && inode && snapshot.kind === 'backup') {
            snapshot.linked = { inode, aliases: new Set([target]) };
            this.linkedFiles.set(inode, entry);
        }
        return () => {
            if (previous) this.current.set(key, previous);
            else this.current.delete(key);
            this.pending.delete(entry);
            if (inode) this.linkedFiles.delete(inode);
        };
    }

    private async createBackup(target: string, restore: Backup['restore'], copyFile?: CopyFile): Promise<Backup> {
        const tempDir = await this.getTempDir();
        const entry = path.join(tempDir, String(++this.snapshotCounter));
        const backup = path.join(entry, path.basename(target));
        await this.fs.ensureDir(entry);
        await this.copyEntry(target, backup, copyFile);
        return { kind: 'backup', path: backup, restore, copyFile };
    }

    async recordDirectoryReplacement(target: string): Promise<void> {
        const previous = this.current.get(this.fileKey(target))?.snapshot;
        if (previous?.kind === 'backup' && previous.restore === 'replace-directory') {
            previous.replacementBytes = await this.fs.readFile(target, 'latin1');
        }
    }

    fileCopier(stat?: FileStat): CopyFile | undefined {
        return stat?.isFile() && this.fs instanceof DiskFileSystemAdapter ? copyFileWithMetadata : undefined;
    }

    async copyEntry(source: string, destination: string, copyFile?: CopyFile): Promise<void> {
        if (copyFile) await copyFile(source, destination);
        else await (this.fs as SharedFileSystemAdapter).copy(source, destination, { verbatimSymlinks: true });
    }

    async restore(): Promise<string[]> {
        const failures: string[] = [];
        const unresolved = new Set<string>();
        for (const entry of [...this.pending].reverse()) {
            const { target, snapshot, key } = entry;
            // 目录和其后代的快照有顺序依赖，独立路径可以继续恢复。
            if ([...unresolved].some(pendingPath => pathsOverlap(pendingPath, key))) {
                unresolved.add(key);
                continue;
            }
            try {
                const destination = snapshot.kind === 'backup' && snapshot.linked
                    ? await this.resolveLinkedFile(snapshot.linked)
                    : target;
                await assertSafePath(destination, this.projectCwd, this.fs);
                await this.restoreSnapshot(destination, snapshot);
                this.pending.delete(entry);
            } catch {
                failures.push(target);
                unresolved.add(key);
            }
        }
        return failures;
    }

    private async resolveLinkedFile(linked: NonNullable<Backup['linked']>): Promise<string> {
        for (const alias of linked.aliases) {
            const stat = await diskFileEntry(this.fs, alias);
            if (stat && inodeKey(stat) === linked.inode) return alias;
        }
        throw new Error('The original hard-linked file is unavailable.');
    }

    private async restoreSnapshot(target: string, snapshot: Snapshot): Promise<void> {
        if (snapshot.kind !== 'backup') {
            if (snapshot.kind === 'new-directory') await removeEmptyDirectory(this.fs, target);
            else await this.fs.remove(target, { recursive: false });
            return;
        }
        if (snapshot.restore === 'replace-directory') {
            await this.restoreDirectory(snapshot.path, target, snapshot.replacementBytes);
            return;
        }
        if (snapshot.restore === 'in-place' && (snapshot.linked || (await lstatIfPresent(this.fs, target))?.isFile())) {
            if (this.fs instanceof DiskFileSystemAdapter) {
                await restoreFileInPlace(snapshot.path, target, snapshot.times, snapshot.linked?.inode);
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
            if (this.createdDirectories.has(this.fileKey(target)) && (await lstatIfPresent(this.fs, target))?.isDirectory()) {
                await this.fs.remove(target, { recursive: false });
            }
            await this.fs.rename(staged, target);
        } finally {
            await this.fs.remove(stagingDir).catch(() => {});
        }
    }

    private async restoreDirectory(backup: string, target: string, replacementBytes?: string): Promise<void> {
        const current = await lstatIfPresent(this.fs, target);
        if (current?.isFile() && replacementBytes !== undefined
            && replacementBytes === await this.fs.readFile(target, 'latin1')) {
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
        if (this.createdDirectories.has(this.fileKey(target)) && (await this.fs.readdir(target)).length === 0) {
            await this.fs.remove(target, { recursive: false });
            await this.fs.rename(backup, target);
            return;
        }
        for (const entry of await this.fs.readdir(backup, { withFileTypes: true })) {
            const source = path.join(backup, entry.name);
            const destination = path.join(target, entry.name);
            const local = await lstatIfPresent(this.fs, destination);
            if (!local) {
                await this.fs.rename(source, destination);
            } else if (entry.isDirectory() && local.isDirectory()) {
                await this.restoreDirectory(source, destination);
            } else if (this.fs instanceof DiskFileSystemAdapter || !entry.isFile() || !local.isFile()
                || await this.fs.readFile(source, 'latin1') !== await this.fs.readFile(destination, 'latin1')) {
                throw new Error(`Directory restore conflicts with "${destination}".`);
            }
        }
        if (this.createdDirectories.has(this.fileKey(target)) && this.fs instanceof DiskFileSystemAdapter) {
            await nativeFs.chmod(target, (await nativeFs.stat(backup)).mode);
        }
    }

    async cleanup(): Promise<void> {
        if (this.tempDir) {
            await this.fs.remove(this.tempDir);
            this.tempDir = undefined;
        }
        for (const stagingDir of this.detachedDirectories) {
            await this.fs.remove(stagingDir);
            this.detachedDirectories.delete(stagingDir);
        }
        this.pending.clear();
        this.current.clear();
        this.linkedFiles.clear();
        this.createdDirectories.clear();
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
