import path from 'node:path';
import { resolveRealPath } from '../security.js';
import { DiskFileSystemAdapter } from './disk-fs.js';
import { diskFileEntry, inodeKey, lstatIfPresent } from './file-entry.js';
import type { FileSystemAdapter } from './file-system-adapter.js';

export interface WriteTarget {
    path: string;
    key: string;
    inode?: string;
}

export type FilePathKey = (target: string) => string;
const exactName: FilePathKey = target => target;
const lowerName: FilePathKey = target => target.toLowerCase();
const changesWhenFolded = /\p{Changes_When_Casefolded}/u;

// APFS 的名称比较包含多字符展开和无上下文的大小写折叠，例如 ß/ss 和 ς/σ。
function foldedName(target: string): string {
    return target.normalize('NFD').replace(/\p{Changes_When_Casefolded}/gu, letter => {
        const upper = letter.toLowerCase().toUpperCase();
        return changesWhenFolded.test(upper) ? upper.toLowerCase() : upper;
    }).normalize('NFC');
}

/** 对尚未创建的文件，按所在卷已有目录的名称解析规则比较路径。 */
export async function filePathKeyForDirectory(directory: string, fs: FileSystemAdapter): Promise<FilePathKey> {
    if ('caseSensitive' in fs && typeof fs.caseSensitive === 'boolean') return fs.caseSensitive ? exactName : lowerName;
    let current = directory;
    while (current !== path.dirname(current)) {
        const name = path.basename(current);
        const alternate = name.replace(/[a-z]/iu, letter => letter === letter.toUpperCase() ? letter.toLowerCase() : letter.toUpperCase());
        if (alternate !== name && await fs.pathExists(current)) {
            const alias = path.join(path.dirname(current), alternate);
            // 同级符号链接也能解析回当前目录，但它是独立的目录项。
            if (!(await lstatIfPresent(fs, alias))?.isDirectory() || await fs.realpath(alias) !== current) return exactName;
            return process.platform === 'darwin' && fs instanceof DiskFileSystemAdapter ? foldedName : lowerName;
        }
        current = path.dirname(current);
    }
    return process.platform === 'win32' ? lowerName : exactName;
}

export async function resolveWriteTarget(target: string, fs: FileSystemAdapter): Promise<WriteTarget> {
    const resolved = await resolveRealPath(target, fs);
    const key = await filePathKeyForDirectory(path.dirname(resolved), fs);
    const entry = await diskFileEntry(fs, resolved);
    return { path: resolved, key: key(resolved), inode: entry && inodeKey(entry) };
}

export function isSameWriteTarget(left: WriteTarget, right: WriteTarget): boolean {
    return left.key === right.key
        || (left.inode !== undefined && left.inode === right.inode);
}
