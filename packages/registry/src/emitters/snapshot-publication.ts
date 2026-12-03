import { lstat, readlink } from 'node:fs/promises';
import path from 'node:path';
import { acquireFileLock } from 'brutx-shared-vue/fs';
import { DiskFileSystemAdapter } from '../fs/disk-fs.js';
import type { FileSystemAdapter } from '../fs/file-system-adapter.js';
import { MemoryFileSystemAdapter } from '../fs/memory-fs.js';

const pendingPublications = new WeakMap<FileSystemAdapter, Map<string, Promise<void>>>();
export const REGISTRY_PREVIOUS_DIRECTORY = 'previous';

export function registryPublicationDirectory(outputDir: string): string {
    const absolute = path.resolve(outputDir);
    return path.join(path.dirname(absolute), '.cache', 'brutx-registry', path.basename(absolute));
}

export function isMissingPath(error: unknown): boolean {
    return error instanceof Error && (
        (error as NodeJS.ErrnoException).code === 'ENOENT' || error.message.startsWith('ENOENT:')
    );
}

async function resolveRegistryOutputDirectory(fs: FileSystemAdapter, directory: string): Promise<string> {
    try {
        return await fs.realpath(directory);
    } catch (error) {
        if (!isMissingPath(error)) throw error;
        const parent = path.dirname(directory);
        if (parent === directory) {
            if (!(fs instanceof DiskFileSystemAdapter)) return directory;
            throw error;
        }

        if (fs instanceof DiskFileSystemAdapter) {
            const entry = await lstat(directory).catch((statError: unknown) => {
                if (isMissingPath(statError)) return undefined;
                throw statError;
            });
            if (entry?.isSymbolicLink()) {
                const target = await readlink(directory);
                return resolveRegistryOutputDirectory(fs, path.resolve(parent, target));
            }
        }
        return path.join(await resolveRegistryOutputDirectory(fs, parent), path.basename(directory));
    }
}

async function withAdapterLock<T>(
    fs: FileSystemAdapter,
    outputDir: string,
    publish: () => Promise<T>,
): Promise<T> {
    let queue = pendingPublications.get(fs);
    if (!queue) {
        queue = new Map();
        pendingPublications.set(fs, queue);
    }
    const key = fs instanceof MemoryFileSystemAdapter && !fs.caseSensitive ? outputDir.toLowerCase() : outputDir;
    const previous = queue.get(key);
    let release!: () => void;
    const next = new Promise<void>(resolve => { release = resolve; });
    queue.set(key, next);
    await previous;
    try {
        return await publish();
    } finally {
        release();
        if (queue.get(key) === next) queue.delete(key);
    }
}

export async function withRegistrySnapshot<T>(
    fs: FileSystemAdapter,
    outputDir: string,
    useSnapshot: (transactionDir: string, outputDir: string) => Promise<T>,
): Promise<T> {
    const output = await resolveRegistryOutputDirectory(fs, path.resolve(outputDir));
    const transactionDir = registryPublicationDirectory(output);
    const publish = async () => {
        const previousDir = path.join(transactionDir, REGISTRY_PREVIOUS_DIRECTORY);
        if (await fs.pathExists(previousDir) && !(await fs.pathExists(output))) {
            await fs.rename(previousDir, output);
        }
        return useSnapshot(transactionDir, output);
    };

    if (!(fs instanceof DiskFileSystemAdapter)) return withAdapterLock(fs, output, publish);

    await fs.ensureDir(transactionDir);
    const lock = await acquireFileLock(path.join(transactionDir, 'publish.lock'), 'brutx-registry-vue');
    try {
        return await publish();
    } finally {
        lock.release();
    }
}

export async function readPublishedRegistry<T>(
    fs: FileSystemAdapter,
    outputDir: string,
    read: (directory: string) => Promise<T>,
): Promise<T> {
    const output = await resolveRegistryOutputDirectory(fs, path.resolve(outputDir));
    const previousDir = path.join(registryPublicationDirectory(output), REGISTRY_PREVIOUS_DIRECTORY);
    if (!(await fs.pathExists(output)) && await fs.pathExists(previousDir)) {
        return withRegistrySnapshot(fs, output, (_, restoredOutput) => read(restoredOutput));
    }
    return read(output);
}
