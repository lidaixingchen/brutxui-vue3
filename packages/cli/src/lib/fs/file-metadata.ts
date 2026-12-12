import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getDefaultHighWaterMark } from 'node:stream';
import { promisify } from 'node:util';
import { CliError } from '../error.js';
import { inodeKey, matchesFileError } from './file-entry.js';

const execFileAsync = promisify(execFile);
const emptyChunk = Buffer.alloc(getDefaultHighWaterMark(false));

export interface FileTimes {
    atime: Date;
    mtime: Date;
}

export async function restoreFileInPlace(source: string, destination: string, times?: FileTimes, inode?: string): Promise<void> {
    const backup = await fs.open(source, 'r');
    try {
        const file = await fs.open(destination, 'r+');
        try {
            // 在同一文件句柄上核对身份和写入，保留原文件的硬链接及访问控制信息。
            if (inode && inodeKey(await file.stat({ bigint: true })) !== inode) {
                throw new Error(`File identity changed while restoring "${destination}".`);
            }
            await file.truncate();
            let position = 0;
            const chunks = backup.createReadStream({ autoClose: false, highWaterMark: emptyChunk.length });
            for await (const chunk of chunks) {
                // 稀疏文件的空区间由写入偏移和最终文件长度还原。
                if (!chunk.equals(emptyChunk.subarray(0, chunk.length))) {
                    let offset = 0;
                    while (offset < chunk.length) {
                        const { bytesWritten } = await file.write(chunk, offset, chunk.length - offset, position + offset);
                        if (!bytesWritten) throw new Error(`Incomplete file restore: "${destination}".`);
                        offset += bytesWritten;
                    }
                }
                position += chunk.length;
            }
            await file.truncate(position);
            if (times) {
                // 共享文件的写入者可能只有内容写权限，显式设置时间需要所有者权限。
                await file.utimes(times.atime, times.mtime).catch((error: unknown) => {
                    if (!matchesFileError(error, 'EPERM') && !matchesFileError(error, 'EACCES')) throw error;
                });
            }
        } finally {
            await file.close();
        }
    } finally {
        await backup.close();
    }
}

const linuxMetadataCopy = `
import os
import shutil
import stat
import sys

source, destination = sys.argv[1:]
original = os.stat(source)
shutil.copyfile(source, destination)
copied = os.stat(destination)
if (original.st_uid, original.st_gid) != (copied.st_uid, copied.st_gid):
    os.chown(destination, original.st_uid, original.st_gid)
os.chmod(destination, stat.S_IMODE(original.st_mode))
attributes = set(os.listxattr(source))
for name in set(os.listxattr(destination)) - attributes:
    os.removexattr(destination, name)
for name in attributes:
    os.setxattr(destination, name, os.getxattr(source, name))
os.utime(destination, ns=(original.st_atime_ns, original.st_mtime_ns))
`;

export async function copyFileWithMetadata(source: string, destination: string): Promise<void> {
    if (process.platform === 'win32') {
        const robocopyFailureCode = 8;
        try {
            await execFileAsync('robocopy.exe', [path.dirname(source), path.dirname(destination), path.basename(source), '/COPY:DATSO', '/R:0', '/W:0'], { windowsHide: true });
        } catch (error) {
            const code = (error as { code?: number | string }).code;
            if (typeof code !== 'number' || code >= robocopyFailureCode) throw error;
        }
        return;
    }
    const flags = process.platform === 'linux' ? ['--preserve=mode,ownership,xattr', '--'] : ['-p'];
    try {
        await execFileAsync('cp', [...flags, source, destination], { env: { ...process.env, LC_ALL: 'C' } });
    } catch (error) {
        const { code, stderr } = error as { code?: number | string; stderr?: string };
        if (process.platform !== 'linux' || (code !== 'ENOENT' && !/unrecognized option|unknown option|invalid option/u.test(stderr ?? ''))) throw error;
        await execFileAsync('python3', ['-I', '-c', linuxMetadataCopy, source, destination]).catch(error => {
            if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
            throw new CliError('Install GNU coreutils or Python 3 to preserve file metadata during project writes.', { code: 'WRITE_FAILED', cause: error });
        });
    }
}
