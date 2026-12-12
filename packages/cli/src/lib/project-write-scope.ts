import { randomUUID } from 'node:crypto';
import { promises as nativeFs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { acquireAdapterFileLock } from 'brutx-shared-vue/fs';
import { isInsideDir } from 'brutx-shared-vue/path';
import { DiskFileSystemAdapter, type FileSystemAdapter } from './fs/index.js';
import { CliError } from './error.js';
import { matchesFileError } from './fs/file-entry.js';

const SCOPE_LOCK = 'scopes.lock';
const SCOPE_DIRECTORY_NAME = 'brutx-vue-write-scopes';
const POSIX_SYSTEM_TEMP = '/tmp';
const OWNER_DIRECTORY_MODE = 0o700;
const HOLDER_NAME = /^([1-9][0-9]*)-[0-9a-f-]+\.project(\.pending)?$/u;
const CLAIM_RELEASE_RETRIES = 2;
const CLAIM_RELEASE_RETRY_MS = 100;

export function pathsOverlap(first: string, second: string): boolean {
    return isInsideDir(first, second) || isInsideDir(second, first);
}

function scopeDirectory(): string {
    // 登记位置独立于各进程给项目备份设置的临时目录。
    if (process.platform === 'win32') {
        const local = path.join(os.userInfo().homedir, 'AppData', 'Local');
        return path.join(local, SCOPE_DIRECTORY_NAME);
    }
    return path.join(POSIX_SYSTEM_TEMP, `${SCOPE_DIRECTORY_NAME}-${process.getuid?.()}`);
}

async function ensureScopeDirectory(fs: FileSystemAdapter, directory: string): Promise<void> {
    if (process.platform === 'win32' || !(fs instanceof DiskFileSystemAdapter)) {
        await fs.ensureDir(directory);
        return;
    }
    await nativeFs.mkdir(directory, { recursive: true, mode: OWNER_DIRECTORY_MODE });
    const entry = await nativeFs.lstat(directory);
    if (!entry.isDirectory() || entry.uid !== process.getuid?.()) {
        throw new CliError(`Project write scope directory "${directory}" must be owned by the current user.`, { code: 'WRITE_FAILED' });
    }
}

function hasLiveOwner(pid: number): boolean {
    try {
        process.kill(pid, 0);
        return true;
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
        if ((error as NodeJS.ErrnoException).code === 'EPERM') return true;
        throw error;
    }
}

function isMissing(error: unknown): boolean {
    return error instanceof Error && ('code' in error ? error.code === 'ENOENT' : error.message.startsWith('ENOENT:'));
}

async function findOverlap(fs: FileSystemAdapter, directory: string, cwd: string, cleanStale: boolean): Promise<string | undefined> {
    for (const entry of await fs.readdir(directory)) {
        const owner = HOLDER_NAME.exec(entry);
        if (!owner) continue;
        const claim = path.join(directory, entry);
        if (!hasLiveOwner(Number(owner[1]))) {
            if (cleanStale) await fs.remove(claim, { recursive: false });
            continue;
        }
        if (owner[2]) continue;
        const heldProject = await fs.readFile(claim).catch((error: unknown) => {
            if (!isMissing(error)) throw error;
            return undefined;
        });
        if (heldProject && pathsOverlap(cwd, heldProject)) return heldProject;
    }
}

export class ProjectWriteScopeConflict extends CliError {
    readonly sameProject: boolean;

    constructor(cwd: string, heldProject: string) {
        super(`Project "${heldProject}" is writing within the scope of "${cwd}". Retry after that transaction finishes.`, {
            code: 'WRITE_FAILED',
        });
        this.sameProject = path.relative(cwd, heldProject) === '';
    }
}

export class ProjectWriteScope {
    private guardRelease?: () => Promise<void>;
    private claim?: string;
    private pendingClaim?: string;

    constructor(private readonly fs: FileSystemAdapter) {}

    async acquire(cwd: string, signal?: AbortSignal, prepare?: () => Promise<string>): Promise<string> {
        const directory = scopeDirectory();
        await ensureScopeDirectory(this.fs, directory);
        this.guardRelease = await acquireAdapterFileLock(this.fs, path.join(directory, SCOPE_LOCK), 'brutx-vue', signal, release => {
            this.guardRelease = release;
        });
        await this.assertAvailable(directory, cwd, signal);
        const project = prepare ? await prepare() : cwd;
        if (project !== cwd) await this.assertAvailable(directory, project, signal);
        signal?.throwIfAborted();

        this.claim = path.join(directory, `${process.pid}-${randomUUID()}.project`);
        this.pendingClaim = `${this.claim}.pending`;
        await this.fs.writeFile(this.pendingClaim, project);
        signal?.throwIfAborted();
        await this.fs.rename(this.pendingClaim, this.claim);
        this.pendingClaim = undefined;
        await this.releaseGuard();
        signal?.throwIfAborted();
        return project;
    }

    private async assertAvailable(directory: string, project: string, signal?: AbortSignal): Promise<void> {
        const heldProject = await findOverlap(this.fs, directory, project, true);
        signal?.throwIfAborted();
        if (heldProject) throw new ProjectWriteScopeConflict(project, heldProject);
    }

    private async releaseGuard(): Promise<void> {
        await this.guardRelease?.();
        this.guardRelease = undefined;
    }

    private async removeClaim(file: string): Promise<void> {
        for (let retries = CLAIM_RELEASE_RETRIES; ; retries--) {
            try {
                await this.fs.remove(file, { recursive: false, force: true });
                return;
            } catch (error) {
                if (retries === 0 || !matchesFileError(error, 'EBUSY')) throw error;
                await delay(CLAIM_RELEASE_RETRY_MS);
            }
        }
    }

    async release(): Promise<void> {
        if (this.pendingClaim) {
            await this.removeClaim(this.pendingClaim);
            this.pendingClaim = undefined;
        }
        if (this.claim) {
            await this.removeClaim(this.claim);
            this.claim = undefined;
        }
        await this.releaseGuard();
    }
}

export async function hasOverlappingProjectWrite(fs: FileSystemAdapter, cwd: string): Promise<boolean> {
    const directory = scopeDirectory();
    if (!await fs.pathExists(directory)) return false;
    return Boolean(await findOverlap(fs, directory, cwd, false));
}
