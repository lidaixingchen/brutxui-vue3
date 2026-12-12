import { promises as nativeFs, type BigIntStats } from 'node:fs';
import path from 'node:path';
import { DiskFileSystemAdapter } from './disk-fs.js';
import type { FileStat, FileSystemAdapter } from './file-system-adapter.js';

export function matchesFileError(error: unknown, code: string): boolean {
    return error instanceof Error && ('code' in error ? error.code === code : error.message.startsWith(code + ':'));
}

export async function lstatIfPresent(fs: FileSystemAdapter, target: string): Promise<FileStat | undefined> {
    return fs.lstat(target).catch((error: unknown) => {
        if (!matchesFileError(error, 'ENOENT')) throw error;
        return undefined;
    });
}

export function inodeKey(stat: BigIntStats): string {
    return `${stat.dev}:${stat.ino}`;
}

export async function diskFileEntry(fs: FileSystemAdapter, target: string): Promise<BigIntStats | undefined> {
    if (!(fs instanceof DiskFileSystemAdapter)) return undefined;
    const stat = await nativeFs.lstat(target, { bigint: true }).catch((error: unknown) => {
        if (!matchesFileError(error, 'ENOENT') && !matchesFileError(error, 'ENOTDIR')) throw error;
    });
    return stat?.isFile() ? stat : undefined;
}

export async function findMissingDirectories(fs: FileSystemAdapter, dirPath: string): Promise<string[]> {
    const missing: string[] = [];
    let current = path.resolve(dirPath);
    const root = path.parse(current).root;
    while (current !== root && !(await fs.pathExists(current))) {
        missing.unshift(current);
        current = path.dirname(current);
    }
    return missing;
}

export async function removeEmptyDirectory(fs: FileSystemAdapter, dir: string): Promise<void> {
    if (!(await lstatIfPresent(fs, dir))?.isDirectory()) return;
    await fs.remove(dir, { recursive: false }).catch((error: unknown) => {
        if (!matchesFileError(error, 'ENOENT') && !matchesFileError(error, 'ENOTEMPTY') && !matchesFileError(error, 'EEXIST')) throw error;
    });
}
