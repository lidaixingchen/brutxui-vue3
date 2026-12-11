import { constants, promises as fs } from 'node:fs';
import path from 'node:path';
import {
    FileEntry,
    FileStat,
    FileSystemAdapter,
    FsCopyOptions,
    FsRemoveOptions,
} from './types.js';

const UNSUPPORTED_LINK = new Set(['ENOTSUP', 'EOPNOTSUPP', 'ENOSYS', 'EPERM', 'EXDEV']);

export class DiskFileSystemAdapter implements FileSystemAdapter {
    async readFile(filePath: string, encoding: BufferEncoding = 'utf-8'): Promise<string> {
        return fs.readFile(filePath, encoding);
    }

    async writeFile(filePath: string, content: string | Uint8Array, encoding: BufferEncoding = 'utf-8'): Promise<void> {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, content, encoding);
    }

    async appendFile(filePath: string, content: string): Promise<void> {
        const record = Buffer.from(content);
        const file = await fs.open(filePath, 'a');
        try {
            // 每条记录使用一次 O_APPEND 写入，避免跨进程追加时交错。
            const { bytesWritten } = await file.write(record);
            if (bytesWritten !== record.length) {
                throw new Error(`Incomplete file append: ${filePath}`);
            }
        } finally {
            await file.close();
        }
    }

    async createFileIfMissing(filePath: string, content: string): Promise<boolean> {
        // 在目标目录所在的文件系统写完整内容，再通过硬链接竞争目标名。
        const stagingDir = await fs.mkdtemp(path.join(path.dirname(filePath), '.brutx-create-'));
        try {
            const stagedFile = path.join(stagingDir, 'file');
            await fs.writeFile(stagedFile, content, 'utf-8');
            try {
                await fs.link(stagedFile, filePath);
            } catch (error) {
                const code = (error as NodeJS.ErrnoException).code;
                if (!code || !UNSUPPORTED_LINK.has(code)) throw error;
                await fs.copyFile(stagedFile, filePath, constants.COPYFILE_EXCL);
            }
            return true;
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false;
            throw error;
        } finally {
            await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
        }
    }

    async readJson<T = unknown>(filePath: string): Promise<T> {
        const raw = await fs.readFile(filePath, 'utf-8');
        return JSON.parse(raw) as T;
    }

    async writeJson(filePath: string, data: unknown, options: { spaces?: number } = {}): Promise<void> {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        const spaces = options.spaces ?? 2;
        const serialized = JSON.stringify(data, null, spaces);
        await fs.writeFile(filePath, serialized, 'utf-8');
    }

    async pathExists(filePath: string): Promise<boolean> {
        try {
            await fs.access(filePath);
            return true;
        } catch {
            return false;
        }
    }

    async ensureDir(dirPath: string): Promise<void> {
        await fs.mkdir(dirPath, { recursive: true });
    }

    async remove(targetPath: string, options: FsRemoveOptions = {}): Promise<void> {
        const { recursive = true, force = true } = options;
        try {
            await fs.rm(targetPath, { recursive, force });
        } catch (error) {
            if (recursive || (error as NodeJS.ErrnoException).code !== 'ERR_FS_EISDIR') throw error;
            await fs.rmdir(targetPath).catch(error => {
                if (!force || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
            });
        }
    }

    async copy(src: string, dest: string, options: FsCopyOptions = {}): Promise<void> {
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.cp(src, dest, { recursive: true, verbatimSymlinks: options.verbatimSymlinks ?? false });
    }

    async stat(filePath: string): Promise<FileStat> {
        const s = await fs.stat(filePath);
        return {
            isDirectory: () => s.isDirectory(),
            isFile: () => s.isFile(),
            isSymbolicLink: () => s.isSymbolicLink(),
            mtimeMs: s.mtimeMs,
            size: s.size,
        };
    }

    async lstat(filePath: string): Promise<FileStat> {
        const s = await fs.lstat(filePath);
        return {
            isDirectory: () => s.isDirectory(),
            isFile: () => s.isFile(),
            isSymbolicLink: () => s.isSymbolicLink(),
            mtimeMs: s.mtimeMs,
            size: s.size,
        };
    }

    readdir(dirPath: string, options: { withFileTypes: true }): Promise<FileEntry[]>;
    readdir(dirPath: string, options?: { withFileTypes?: false }): Promise<string[]>;
    readdir(dirPath: string, options?: { withFileTypes?: boolean }): Promise<FileEntry[] | string[]>;
    async readdir(dirPath: string, options?: { withFileTypes?: boolean }): Promise<FileEntry[] | string[]> {
        if (options?.withFileTypes) {
            const dirents = await fs.readdir(dirPath, { withFileTypes: true });
            return dirents.map(d => ({
                name: d.name,
                isDirectory: () => d.isDirectory(),
                isFile: () => d.isFile(),
                isSymbolicLink: () => d.isSymbolicLink(),
            }));
        }
        return fs.readdir(dirPath);
    }

    async realpath(filePath: string): Promise<string> {
        return fs.realpath(filePath);
    }

    async mkdtemp(prefix: string): Promise<string> {
        await fs.mkdir(path.dirname(prefix), { recursive: true });
        return fs.mkdtemp(prefix);
    }

    async rename(oldPath: string, newPath: string): Promise<void> {
        await fs.mkdir(path.dirname(newPath), { recursive: true });
        await fs.rename(oldPath, newPath);
    }
}
