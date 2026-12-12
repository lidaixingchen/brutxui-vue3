import { execFile } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';
import { CliError } from '../error.js';

const execFileAsync = promisify(execFile);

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
